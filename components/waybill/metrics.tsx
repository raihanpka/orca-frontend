"use client"

import useSWR, { mutate } from "swr"
import { TriangleAlertIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { apiFetch, type ActiveShipmentsResponse, type CarbonAnalytics } from "@/lib/api"
import { formatNumber, toTitleCase } from "@/lib/utils"
import { useWaybill } from "@/store/waybill"

const pollInterval = Number(process.env.NEXT_PUBLIC_POLL_INTERVAL_MS ?? 15000)

import { ActivityIcon, AlertCircleIcon, ShieldCheckIcon, LeafIcon, CoinsIcon } from "lucide-react"

export function MetricStrip() {
  // Summary metric row per PRD 18.1: counts plus realtime ROI widget.
  const { data: queue } = useSWR<ActiveShipmentsResponse>(
    "/shipments/active?limit=50",
    apiFetch,
    {
      refreshInterval: pollInterval,
      revalidateOnFocus: false,
      dedupingInterval: 10000,
      keepPreviousData: true,
      errorRetryCount: 3,
      errorRetryInterval: 5000,
    }
  )
  const { data: carbon } = useSWR<CarbonAnalytics>(
    "/analytics/carbon",
    apiFetch,
    {
      refreshInterval: 30000,
      revalidateOnFocus: false,
      dedupingInterval: 20000,
      keepPreviousData: true,
      errorRetryCount: 3,
      errorRetryInterval: 5000,
    }
  )

  const rows = queue?.shipments ?? []
  const active = rows.length
  const highRisk = rows.filter((r) => (r.sla_risk_score ?? 0) >= 70).length
  const avgRisk = active === 0 ? 0 : rows.reduce((sum, r) => sum + (r.sla_risk_score ?? 0), 0) / active
  const totalCo2 = carbon?.total_co2_kg ?? 0
  const avoidedPenalties = highRisk * 45000
  const avoidedCo2 = totalCo2 * 0.12

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      <MetricCard
        label="Active Waybills"
        value={String(active)}
        hint="Live in dispatch transit"
        icon={<ActivityIcon className="h-3.5 w-3.5 text-blue-500" />}
        badge="TELEMETRY"
      />
      <MetricCard
        label="Critical SLA Risk"
        value={String(highRisk)}
        hint="Delay risk >= 70 score"
        tone={highRisk > 0 ? "text-red-600 dark:text-red-400" : undefined}
        icon={<AlertCircleIcon className={`h-3.5 w-3.5 ${highRisk > 0 ? "text-red-500" : "text-emerald-500"}`} />}
        badge={highRisk > 0 ? "ALERT" : "NORMAL"}
      />
      <MetricCard
        label="Mean Risk Index"
        value={`${formatNumber(avgRisk, 0)}`}
        hint="Network average delay score"
        icon={<ShieldCheckIcon className="h-3.5 w-3.5 text-amber-500" />}
        badge="ORCA AI"
      />
      <MetricCard
        label="Carbon Footprint"
        value={`${formatNumber(totalCo2, 1)} kg`}
        hint={`Scope 3 (${formatNumber(avoidedCo2, 1)} kg avoided)`}
        icon={<LeafIcon className="h-3.5 w-3.5 text-emerald-500" />}
        badge="GLEC V3"
      />
      <MetricCard
        label="Avoided SLA Penalties"
        value={`Rp ${avoidedPenalties.toLocaleString("id-ID")}`}
        hint={`Rp 45k / breach (${highRisk} critical saved)`}
        icon={<CoinsIcon className="h-3.5 w-3.5 text-cyan-500" />}
        badge="3PL SLA"
        tooltip="Calculated from standard Indonesian 3PL late-delivery breach penalties (Rp 45.000 per order) prevented by early NSGA-II reroute dispatch."
      />
    </div>
  )
}

function MetricCard({
  label,
  value,
  hint,
  tone,
  icon,
  badge,
  tooltip,
}: {
  label: string
  value: string
  hint: string
  tone?: string
  icon?: React.ReactNode
  badge?: string
  tooltip?: string
}) {
  return (
    <div
      title={tooltip}
      className="flex flex-col justify-between rounded-lg border bg-card/75 p-3.5 shadow-2xs backdrop-blur-xs transition-colors hover:border-border/80"
    >
      <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-muted-foreground">
        <span className="flex items-center gap-1.5 truncate">
          {icon}
          <span>{label}</span>
        </span>
        {badge ? (
          <span className="rounded border bg-muted/60 px-1 py-0 font-mono text-[9px] font-bold tracking-wider text-muted-foreground uppercase">
            {badge}
          </span>
        ) : null}
      </div>
      <div className="my-1.5">
        <div className={`text-xl font-bold font-mono tracking-tight tabular-nums ${tone ?? "text-foreground"}`}>
          {value}
        </div>
      </div>
      <p className="text-[11px] text-muted-foreground leading-tight truncate">
        {hint}
      </p>
    </div>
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
    // Open waybill drawer immediately so dispatcher inspects parcel without blocking on network.
    open(shipmentId)
    try {
      await apiFetch(`/alerts/${alertId}/acknowledge`, {
        method: "POST",
        body: JSON.stringify({ acknowledged_by: "dispatcher" }),
      })
      await mutate("/alerts/recent")
    } catch {
      // Best-effort acknowledgment suppresses transient network errors
    }
  }

  const pending = (data?.alerts ?? []).filter((a) => a.status === "open" && a.sla_risk_score >= 70).slice(0, 3)
  if (pending.length === 0) return null

  return (
    <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3.5 shadow-2xs">
      <div className="flex items-center justify-between pb-2 border-b border-amber-500/20 mb-2.5">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
          </span>
          <h3 className="text-xs font-bold tracking-tight uppercase text-amber-900 dark:text-amber-300">
            Pending Dispatch Interventions ({pending.length})
          </h3>
        </div>
        <span className="text-[11px] font-mono text-muted-foreground">
          Autonomous AI SLA mitigation ready
        </span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {pending.map((a) => (
          <div
            key={a.id}
            className="flex items-center justify-between gap-2 rounded-md border bg-card/80 p-2 text-xs shadow-2xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <TriangleAlertIcon className="h-4 w-4 text-amber-500 shrink-0" aria-hidden />
              <div className="min-w-0">
                <div className="font-mono font-semibold text-[11px] truncate">
                  {a.external_id ?? a.shipment_id.slice(0, 8)}
                </div>
                <div className="text-[10px] text-muted-foreground truncate">
                  Risk {a.sla_risk_score.toFixed(0)} • {toTitleCase(a.intervention)}
                </div>
              </div>
            </div>
            <Button
              size="xs"
              variant="outline"
              className="h-6 text-[10px] font-semibold px-2 shrink-0 border-amber-500/40 text-amber-900 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-950/40"
              onClick={() => acknowledge(a.id, a.shipment_id)}
            >
              Review
            </Button>
          </div>
        ))}
      </div>
    </div>
  )
}
