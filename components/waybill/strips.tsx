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
    <div className="flex flex-wrap gap-2" role="group" aria-label="Hub filter">
      <Button
        variant={hubFilter === null ? "default" : "outline"}
        size="sm"
        onClick={() => onSelect(null)}
      >
        All hubs
      </Button>
      {hubs.map((hub) => (
        <Button
          key={hub.hub_id}
          variant={hubFilter === hub.hub_id ? "default" : "outline"}
          size="sm"
          onClick={() => onSelect(hub.hub_id === hubFilter ? null : hub.hub_id)}
        >
          {hub.hub_name} ({hub.congestion_level})
        </Button>
      ))}
    </div>
  )
}
