"use client"

import useSWR from "swr"
import { TriangleAlertIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { apiFetch, type HubMetric, type RecentAlert } from "@/lib/api"

export function AlertStrip({ dismissedId, onDismissed }: { dismissedId: string | null; onDismissed: (id: string) => void }) {
  // One row alert strip, red only at risk 70 plus, dismissible.
  const { data } = useSWR<{ alerts: RecentAlert[] }>(
    "/alerts/recent",
    apiFetch,
    { refreshInterval: 15000, revalidateOnFocus: false, dedupingInterval: 10000, fallbackData: { alerts: [] } }
  )

  const latest = (data?.alerts ?? []).find((a) => a.id !== dismissedId) ?? null
  if (!latest) return null
  const critical = latest.sla_risk_score >= 70

  return (
    <div role="alert" className={`flex items-center justify-between border rounded-md p-3 ${critical ? "border-red-300 bg-red-50" : ""}`}>
      <span className={`inline-flex items-center gap-2 text-sm font-medium ${critical ? "text-red-700" : ""}`}>
        <TriangleAlertIcon className="h-4 w-4" aria-hidden />
        {latest.external_id ?? latest.shipment_id.slice(0, 8)} risk {latest.sla_risk_score.toFixed(0)}
      </span>
      <Button variant="ghost" size="sm" aria-label="Dismiss alert" onClick={() => onDismissed(latest.id)}>
        <XIcon className="h-4 w-4" aria-hidden />
      </Button>
    </div>
  )
}

import { formatHubName, toTitleCase } from "@/lib/utils"

export function HubStrip({
  hubFilter,
  onSelect,
}: {
  hubFilter: string | null
  onSelect: (id: string | null) => void
}) {
  // Nine hubs, click filters queue locally, full table lives on network page.
  const { data } = useSWR<{ hubs: HubMetric[] }>(
    "/analytics/hubs",
    apiFetch,
    { refreshInterval: 15000, revalidateOnFocus: false, dedupingInterval: 10000 }
  )

  const hubs = data?.hubs ?? []
  if (hubs.length === 0) return null

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Hub filter">
      <Button
        variant={hubFilter === null ? "default" : "outline"}
        size="xs"
        className="h-7 text-xs font-semibold px-2.5 rounded-md"
        onClick={() => onSelect(null)}
      >
        All Hubs
      </Button>
      {hubs.map((hub) => {
        const isSelected = hubFilter === hub.hub_id
        const congestionTitle = toTitleCase(hub.congestion_level)
        const isHigh = hub.congestion_level === "high"
        const isMedium = hub.congestion_level === "medium"

        return (
          <button
            key={hub.hub_id}
            type="button"
            onClick={() => onSelect(isSelected ? null : hub.hub_id)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border transition-all select-none ${
              isSelected
                ? "bg-primary text-primary-foreground font-semibold border-primary shadow-xs ring-1 ring-primary/40"
                : "bg-card text-foreground/80 hover:bg-muted/70 hover:text-foreground border-border/80"
            }`}
          >
            <span>{formatHubName(hub.hub_name)}</span>
            <span
              className={`inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold tracking-wide ${
                isSelected
                  ? "bg-primary-foreground/20 text-primary-foreground"
                  : isHigh
                  ? "bg-red-500/15 text-red-700 dark:text-red-400"
                  : isMedium
                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                  : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
              }`}
            >
              {congestionTitle}
            </span>
          </button>
        )
      })}
    </div>
  )
}
