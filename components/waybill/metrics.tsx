"use client"

import { useMemo } from "react"
import useSWR, { mutate } from "swr"
import { TriangleAlertIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { apiFetch, type ActiveShipmentsResponse, type CarbonAnalytics } from "@/lib/api"
import { formatNumber } from "@/lib/utils"
import { useWaybill } from "@/store/waybill"

const pollInterval = Number(process.env.NEXT_PUBLIC_POLL_INTERVAL_MS ?? 15000)

export function MetricStrip() {
  // Summary metric row per PRD 18.1: counts plus realtime ROI widget.
  const { data: queue } = useSWR<ActiveShipmentsResponse>(
    "/shipments/active?limit=50",
    apiFetch,
    { refreshInterval: pollInterval, revalidateOnFocus: false, dedupingInterval: 10000 }
  )
  const dateFrom = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() - 7)
    return d.toISOString().split("T")[0]
  }, [])
  const { data: carbon } = useSWR<CarbonAnalytics>(
    `/analytics/carbon?date_from=${dateFrom}`,
    apiFetch,
    { refreshInterval: 30000, revalidateOnFocus: false, dedupingInterval: 20000 }
  )

  const rows = queue?.shipments ?? []
  const active = rows.length
  const highRisk = rows.filter((r) => (r.sla_risk_score ?? 0) >= 70).length
  const avgRisk = active === 0 ? 0 : rows.reduce((sum, r) => sum + (r.sla_risk_score ?? 0), 0) / active
  const totalCo2 = carbon?.total_co2_kg ?? 0
  const avoidedPenalties = highRisk * 45000
  const avoidedCo2 = totalCo2 * 0.12

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
      <MetricCard label="Active waybills" value={String(active)} hint="Tracked in this poll window" />
      <MetricCard label="High risk" value={String(highRisk)} hint="Risk at or above 70" tone={highRisk > 0 ? "text-red-700" : undefined} />
      <MetricCard label="Average risk" value={`${formatNumber(avgRisk, 0)}`} hint="Mean SLA risk score" />
      <MetricCard label="Total CO2" value={`${formatNumber(totalCo2, 1)} kg`} hint={`GLEC ${carbon?.glec_version ?? "3.0"}`} />
      <MetricCard
        label="Avoided penalties"
        value={`Rp${avoidedPenalties.toLocaleString("id-ID")}`}
        hint={`${formatNumber(avoidedCo2, 1)} kg CO2 avoided`}
      />
    </div>
  )
}

function MetricCard({ label, value, hint, tone }: { label: string; value: string; hint: string; tone?: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
        <CardTitle className={`text-2xl font-semibold tabular-nums ${tone ?? ""}`}>{value}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  )
}

export function PendingDecisions() {
  // High risk alerts awaiting acknowledgment stay visible until resolved.
  const open = useWaybill((s) => s.open)
  const { data } = useSWR<{ alerts: Array<{ id: string; shipment_id: string; external_id?: string | null; sla_risk_score: number; intervention: string; status: string }> }>(
    "/alerts/recent",
    apiFetch,
    { refreshInterval: 15000, revalidateOnFocus: false, dedupingInterval: 10000, fallbackData: { alerts: [] } }
  )

  async function acknowledge(alertId: string, shipmentId: string) {
    await apiFetch(`/alerts/${alertId}/acknowledge`, {
      method: "POST",
      body: JSON.stringify({ acknowledged_by: "dispatcher" }),
    })
    open(shipmentId)
    await mutate("/alerts/recent")
  }

  const pending = (data?.alerts ?? []).filter((a) => a.status === "open" && a.sla_risk_score >= 70).slice(0, 3)
  if (pending.length === 0) return null

  return (
    <Card className="border-amber-300">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Pending decisions ({pending.length})</CardTitle>
        <CardDescription>High risk alerts awaiting review. Open the drawer to remediate.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {pending.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center gap-2 border rounded-md p-2">
            <TriangleAlertIcon className="h-4 w-4 text-amber-600" aria-hidden />
            <span className="text-sm font-medium">{a.external_id ?? a.shipment_id.slice(0, 12)}</span>
            <span className="text-xs text-muted-foreground">risk {a.sla_risk_score.toFixed(0)}, {a.intervention}</span>
            <span className="ml-auto flex gap-2">
              <Button size="sm" onClick={() => acknowledge(a.id, a.shipment_id)}>Review</Button>
            </span>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
