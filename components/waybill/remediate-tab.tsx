"use client"

import { useState } from "react"
import useSWR, { mutate } from "swr"

import { Button } from "@/components/ui/button"
import { apiFetch } from "@/lib/api"

type JobResult = {
  job_id: string
  status: string
  pareto_solutions?: Array<{
    label: string
    travel_time_min: number
    fuel_cost_idr: number
    co2_kg: number
    sla_risk_score: number
  }> | null
  error?: string | null
}

export function RemediateTab({ id }: { id: string }) {
  // Pareto approve flow: submit job, poll inline to done, mutate queue.
  const [jobId, setJobId] = useState<string | null>(null)
  const [approving, setApproving] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const { data: job } = useSWR<JobResult>(
    jobId ? `/optimize/jobs/${jobId}` : null,
    apiFetch,
    { refreshInterval: jobId ? 3000 : 0, revalidateOnFocus: false, dedupingInterval: 2000 }
  )

  async function approve(label: string) {
    setApproving(true)
    setSubmitError(null)
    try {
      const created = await apiFetch<{ job_id: string }>("/optimize/jobs", {
        method: "POST",
        body: JSON.stringify({ shipment_id: id, profile: label }),
      })
      setJobId(created.job_id)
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
    mutate("/shipments/active?limit=50")
    return (
      <div role="status" className="text-center py-8">
        <p className="text-sm font-medium">Remediation complete</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {(job.pareto_solutions ?? []).length} profiles ready on job {job.job_id}.
        </p>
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
          disabled={approving || jobId !== null}
          onClick={() => approve(profile)}
        >
          Approve {profile}
        </Button>
      ))}
      {jobId !== null ? (
        <p className="text-sm text-muted-foreground">Job {jobId} running. Polling every 3s.</p>
      ) : null}
    </div>
  )
}
