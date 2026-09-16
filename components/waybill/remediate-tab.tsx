"use client"

import { useState } from "react"
import useSWR, { mutate } from "swr"

import { Button } from "@/components/ui/button"
import { apiFetch, type ShipmentDetail } from "@/lib/api"

type ParetoSolution = {
  index: number
  label: string
  stops_order: string[]
  distance_km: number
  travel_time_min: number
  co2_kg: number
  fuel_cost_idr: number
  sla_risk_score: number
}

type JobResult = {
  job_id: string
  status: string
  pareto_solutions?: ParetoSolution[] | null
  optimization_time_ms?: number | null
  sla_compliance_guaranteed?: boolean | null
  error?: string | null
}

export function RemediateTab({ id }: { id: string }) {
  // Pareto approve flow: submit job, poll inline to done, mutate queue.
  const [jobId, setJobId] = useState<string | null>(null)
  const [approving, setApproving] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const { data: shipment } = useSWR<ShipmentDetail>(
    `/shipments/${id}`,
    apiFetch,
    { revalidateOnFocus: false, dedupingInterval: 10000 }
  )

  const { data: job } = useSWR<JobResult>(
    jobId ? `/optimize/jobs/${jobId}` : null,
    apiFetch,
    { refreshInterval: jobId ? 3000 : 0, revalidateOnFocus: false, dedupingInterval: 2000 }
  )

  async function approve(profile: string) {
    if (!shipment) return
    setApproving(true)
    setSubmitError(null)
    try {
      const created = await apiFetch<{ job_id: string }>("/optimize/jobs", {
        method: "POST",
        body: JSON.stringify({
          vehicle_id: `B-ORCA-${shipment.origin_hub_id.slice(-2).toUpperCase()}`,
          vehicle_type: shipment.vehicle_type,
          load_weight_kg: shipment.load_weight_kg,
          origin_hub_id: shipment.origin_hub_id,
          current_traffic_level: "normal",
          routing_engine: "osrm",
          delivery_stops: [
            {
              shipment_id: id,
              destination_lat: -6.2,
              destination_lng: 106.83,
              sla_deadline: shipment.sla_deadline,
              weight_kg: shipment.load_weight_kg,
            },
          ],
        }),
      })
      setJobId(created.job_id)
      try {
        await apiFetch("/agent/interrupts", {
          method: "POST",
          body: JSON.stringify({
            tool: "reroute_waybill",
            waybill_id: id,
            args: { job_id: created.job_id, profile },
          }),
        })
      } catch {
        // Audit trail is best effort, job polling is the source of truth.
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Submit failed")
    } finally {
      setApproving(false)
    }
  }

  if (submitError) {
    return (
      <div role="status" className="text-center py-8">
        <p className="text-sm font-medium">Submit failed</p>
        <p className="mt-1 text-sm text-muted-foreground">{submitError}</p>
        <Button className="mt-4" onClick={() => setSubmitError(null)}>Retry</Button>
      </div>
    )
  }

  if (job && job.status === "done") {
    void mutate("/shipments/active?limit=50")
    const solutions = job.pareto_solutions ?? []
    return (
      <div className="space-y-3">
        <div role="status" className="text-center py-4">
          <p className="text-sm font-medium">Remediation complete</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Job {job.job_id} in {job.optimization_time_ms ?? 0} ms.
          </p>
        </div>
        {solutions.map((s) => (
          <div key={s.label} className="border rounded-md p-3">
            <p className="text-sm font-medium">{s.label}</p>
            <p className="mt-1 font-mono tabular-nums text-xs">
              {s.travel_time_min} min, Rp{s.fuel_cost_idr.toLocaleString("id-ID")}, {s.co2_kg.toFixed(2)} kg CO2, risk {s.sla_risk_score.toFixed(0)}
            </p>
          </div>
        ))}
      </div>
    )
  }

  if (job && job.status === "failed") {
    return (
      <div role="status" className="text-center py-8">
        <p className="text-sm font-medium">Job failed</p>
        <p className="mt-1 text-sm text-muted-foreground">{job.error ?? "Retry approval."}</p>
        <Button className="mt-4" onClick={() => setJobId(null)}>Retry</Button>
      </div>
    )
  }

  const profiles = ["fastest", "balanced", "eco_saver"]

  return (
    <div className="space-y-2">
      {profiles.map((profile) => (
        <Button
          key={profile}
          variant="outline"
          className="w-full justify-start"
          disabled={approving || jobId !== null || !shipment}
          onClick={() => approve(profile)}
        >
          Approve {profile}
        </Button>
      ))}
      {jobId !== null ? (
        <p className="text-sm text-muted-foreground">Job {jobId} ({job?.status ?? "queued"}) running. Polling every 3s.</p>
      ) : null}
    </div>
  )
}
