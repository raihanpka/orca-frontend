"use client"

import { memo, useMemo, useState } from "react"
import useSWR from "swr"
import { TriangleAlertIcon, SearchIcon } from "lucide-react"

import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { apiFetch, type ActiveShipmentsResponse, type Shipment } from "@/lib/api"
import { formatNumber } from "@/lib/utils"
import { useWaybill } from "@/store/waybill"

const pollInterval = Number(process.env.NEXT_PUBLIC_POLL_INTERVAL_MS ?? 15000)

function RiskBadge({ score }: { score: number | null | undefined }) {
  // Text plus icon badge, never color alone.
  if (score === null || score === undefined) {
    return <span className="text-sm text-muted-foreground">Scoring</span>
  }
  const high = score >= 70
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium">
      {high ? <TriangleAlertIcon className="h-3 w-3" aria-hidden /> : null}
      {high ? "High" : "Low"} {formatNumber(score, 0)}
    </span>
  )
}

const ShipmentRow = memo(function ShipmentRow({ shipment }: { shipment: Shipment }) {
  // One row reconciles per poll tick, stable key from shipment.id.
  const open = useWaybill((s) => s.open)
  const high = (shipment.sla_risk_score ?? 0) >= 70
  return (
    <TableRow>
      <TableCell className="font-mono text-xs">{shipment.external_id ?? shipment.id.slice(0, 8)}</TableCell>
      <TableCell className="text-xs">{shipment.origin_hub_id}</TableCell>
      <TableCell>
        <button
          type="button"
          className="text-left text-sm font-medium underline-offset-4 hover:underline"
          onClick={() => open(shipment.id)}
        >
          {shipment.destination_zone}
        </button>
      </TableCell>
      <TableCell><RiskBadge score={shipment.sla_risk_score} /></TableCell>
      <TableCell className="font-mono tabular-nums text-xs">
        {shipment.sla_risk_score !== null && shipment.sla_risk_score !== undefined && high ? "Gap check" : "Linked"}
      </TableCell>
    </TableRow>
  )
})

function QueueSkeleton() {
  // Skeleton rows matching layout shape, no spinner discs.
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading shipments">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="h-12 bg-muted animate-pulse rounded" />
      ))}
    </div>
  )
}

export function RiskQueue({ hubFilter }: { hubFilter: string | null }) {
  // Risk queue reads active shipments, filters locally, opens drawer on click.
  const [searchQuery, setSearchQuery] = useState("")

  const { data, error, isLoading } = useSWR<ActiveShipmentsResponse>(
    "/shipments/active?limit=50",
    apiFetch,
    {
      refreshInterval: pollInterval,
      revalidateOnFocus: false,
      dedupingInterval: 10000,
      keepPreviousData: true,
    }
  )

  const rows = useMemo(() => {
    const all = data?.shipments ?? []
    const byHub = hubFilter ? all.filter((r) => r.origin_hub_id === hubFilter) : all
    const q = searchQuery.trim().toLowerCase()
    const searched = q
      ? byHub.filter((r) =>
          (r.external_id ?? r.id).toLowerCase().includes(q) ||
          r.destination_zone.toLowerCase().includes(q)
        )
      : byHub
    return [...searched].sort((a, b) => (b.sla_risk_score ?? 0) - (a.sla_risk_score ?? 0))
  }, [data, hubFilter, searchQuery])

  if (isLoading && !data) return <QueueSkeleton />

  if (error) {
    return (
      <div role="status" className="text-center py-8">
        <p className="text-sm font-medium">Queue unavailable</p>
        <p className="mt-1 text-sm text-muted-foreground">Check the API token, then retry.</p>
      </div>
    )
  }

  if (rows.length === 0) {
    return (
      <div role="status" className="text-center py-8">
        <p className="text-sm font-medium">No active shipments found</p>
        <p className="mt-1 text-sm text-muted-foreground">New orders appear here on the next poll.</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <SearchIcon className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden />
        <Input
          aria-label="Search shipments"
          placeholder="Search AWB or destination"
          className="pl-9"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>AWB</TableHead>
            <TableHead>Origin</TableHead>
            <TableHead>Destination</TableHead>
            <TableHead>Risk</TableHead>
            <TableHead>Custody</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((shipment) => (
            <ShipmentRow key={shipment.id} shipment={shipment} />
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
