"use client"

import { memo, useMemo, useState } from "react"
import useSWR from "swr"
import { TriangleAlertIcon, SearchIcon, RotateCcwIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { apiFetch, type ActiveShipmentsResponse, type Shipment } from "@/lib/api"
import { formatDateTime, formatHubName, formatNumber, formatStatus, formatVehicleType, resolveCarrierAndDriver, toTitleCase } from "@/lib/utils"
import { useWaybill } from "@/store/waybill"
import { ChevronRightIcon } from "lucide-react"

const pollInterval = Number(process.env.NEXT_PUBLIC_POLL_INTERVAL_MS ?? 15000)

function RiskBadge({ score }: { score: number | null | undefined }) {
  // Text plus icon badge, never color alone.
  if (score === null || score === undefined) {
    return <span className="text-sm text-muted-foreground">Scoring</span>
  }
  const high = score >= 70
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium">
      {high ? <TriangleAlertIcon className="h-3 w-3 text-destructive" aria-hidden /> : null}
      <span className={high ? "font-semibold text-destructive" : "text-muted-foreground"}>
        {high ? "High" : "Low"} {formatNumber(score, 0)}
      </span>
    </span>
  )
}

const ShipmentRow = memo(function ShipmentRow({ shipment }: { shipment: Shipment }) {
  // One row reconciles per poll tick, stable key from shipment.id.
  const open = useWaybill((s) => s.open)
  const batchCount = shipment.courier_batch_size ?? 1
  const { partnerName, driverName } = resolveCarrierAndDriver(shipment)
  const partnerAndDriver = [partnerName, driverName].filter(Boolean).join(" • ")
  const vehicleTypeFormatted = formatVehicleType(shipment.vehicle_type)
  const vehicleDesc = [shipment.vehicle_plate, vehicleTypeFormatted].filter(Boolean).join(" / ")

  const roleBadge = shipment.courier_role === "FIRST_MILE"
    ? "Pick-Up"
    : shipment.courier_role === "LINEHAUL"
    ? "Linehaul"
    : "Last-Mile"

  const originName = formatHubName(shipment.origin_hub_id) || "Origin DC"
  const destName = shipment.destination_zone ? toTitleCase(shipment.destination_zone) : "Destination"
  const routeFormatted = (shipment.route_summary && shipment.route_summary !== "N/A ➔ N/A")
    ? toTitleCase(shipment.route_summary)
    : `${originName} ➔ ${destName}`

  return (
    <TableRow
      className="hover:bg-muted/40 transition-colors cursor-pointer"
      onClick={() => open(shipment.id)}
    >
      <TableCell className="space-y-0.5">
        <div className="font-mono text-xs font-semibold">{shipment.external_id ?? shipment.id.slice(0, 8)}</div>
        <div className="text-[11px] text-muted-foreground">{shipment.package_weight_display ?? "1.2 kg"}</div>
      </TableCell>
      <TableCell className="space-y-0.5 hidden md:table-cell">
        <div className="flex items-center gap-1.5 text-xs font-medium">
          <span>{partnerAndDriver}</span>
          <span className="inline-flex items-center rounded border border-primary/20 bg-primary/5 px-1 py-0 text-[9px] font-semibold uppercase tracking-wider text-primary">
            {roleBadge}
          </span>
          {batchCount > 1 ? (
            <span className="inline-flex items-center justify-center rounded-full bg-primary px-1.5 py-0.2 text-[10px] font-bold text-primary-foreground">
              {batchCount}
            </span>
          ) : null}
        </div>
        <div className="text-[11px] text-muted-foreground">{vehicleDesc}</div>
      </TableCell>
      <TableCell className="space-y-0.5 hidden lg:table-cell">
        <div className="text-xs font-medium">
          {routeFormatted}
        </div>
        <div className="text-[11px] text-muted-foreground">
          {formatDateTime(shipment.dispatched_at)} to {formatDateTime(shipment.sla_deadline)}
        </div>
      </TableCell>
      <TableCell><RiskBadge score={shipment.sla_risk_score} /></TableCell>
      <TableCell className="font-medium text-xs text-muted-foreground hidden sm:table-cell">{formatStatus(shipment.status)}</TableCell>
      <TableCell className="text-right pr-4">
        <Button
          size="xs"
          variant="outline"
          className="h-7 text-xs gap-1 border-primary/30 text-primary hover:bg-primary/10 hover:text-primary font-semibold transition-all active:scale-95"
          onClick={(e) => {
            e.stopPropagation()
            open(shipment.id)
          }}
        >
          <span>Detail</span>
          <ChevronRightIcon className="h-3.5 w-3.5" />
        </Button>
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

export function RiskQueue({
  hubFilter,
  onClearHubFilter,
}: {
  hubFilter: string | null
  onClearHubFilter?: () => void
}) {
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
      errorRetryCount: 3,
      errorRetryInterval: 5000,
    }
  )

  const [roleFilter, setRoleFilter] = useState<string | null>(null)
  const [sortBy, setSortBy] = useState<"risk_desc" | "deadline_asc" | "weight_desc" | "distance_desc" | "carrier_asc">("risk_desc")

  const rows = useMemo(() => {
    const all = data?.shipments ?? []
    const byHub = hubFilter ? all.filter((r) => r.origin_hub_id === hubFilter) : all
    const byRole = roleFilter ? byHub.filter((r) => r.courier_role === roleFilter) : byHub
    const q = searchQuery.trim().toLowerCase()
    const searched = q
      ? byRole.filter((r) => {
          const idMatch = r.id.toLowerCase().includes(q)
          const extMatch = (r.external_id ?? "").toLowerCase().includes(q)
          const driverMatch = (r.driver_name ?? "").toLowerCase().includes(q)
          const plateMatch = (r.vehicle_plate ?? "").toLowerCase().includes(q)
          const partnerMatch = (r.partner_name ?? "").toLowerCase().includes(q)
          return idMatch || extMatch || driverMatch || plateMatch || partnerMatch
        })
      : byRole

    const sorted = [...searched]
    sorted.sort((a, b) => {
      switch (sortBy) {
        case "deadline_asc": {
          const timeA = a.sla_deadline ? new Date(a.sla_deadline).getTime() : Number.POSITIVE_INFINITY
          const timeB = b.sla_deadline ? new Date(b.sla_deadline).getTime() : Number.POSITIVE_INFINITY
          return timeA - timeB
        }
        case "weight_desc":
          return (b.load_weight_kg ?? 0) - (a.load_weight_kg ?? 0)
        case "distance_desc":
          return (b.distance_km ?? 0) - (a.distance_km ?? 0)
        case "carrier_asc": {
          const carrierA = a.partner_name ?? ""
          const carrierB = b.partner_name ?? ""
          return carrierA.localeCompare(carrierB)
        }
        case "risk_desc":
        default:
          return (b.sla_risk_score ?? 0) - (a.sla_risk_score ?? 0)
      }
    })
    return sorted
  }, [data, hubFilter, roleFilter, searchQuery, sortBy])

  function handleResetFilters() {
    setRoleFilter(null)
    setSearchQuery("")
    setSortBy("risk_desc")
    if (onClearHubFilter) onClearHubFilter()
  }

  if (isLoading && !data) return <QueueSkeleton />

  if (error && !data) {
    return (
      <div role="status" className="text-center py-8 rounded-lg border bg-card">
        <p className="text-sm font-medium">Reconnecting to Active Stream...</p>
        <p className="mt-1 text-sm text-muted-foreground">Synchronizing with ORCA decision intelligence core.</p>
      </div>
    )
  }

  const isFiltered = Boolean(hubFilter || roleFilter || searchQuery.trim() || sortBy !== "risk_desc")

  return (
    <div className="space-y-3">
      <div className="flex flex-col md:flex-row gap-2">
        <div className="relative flex-1">
          <SearchIcon className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden />
          <Input
            aria-label="Search shipments"
            placeholder="Search AWB, driver, partner, or plate..."
            className="pl-9 text-xs"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto">
            {[
              { label: "All Roles", value: null },
              { label: "Last-Mile", value: "LAST_MILE" },
              { label: "Linehaul", value: "LINEHAUL" },
              { label: "Pick-Up", value: "FIRST_MILE" },
            ].map((item) => {
              const isSelected = roleFilter === item.value
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setRoleFilter(isSelected ? null : item.value)}
                  className={`px-2.5 py-1 text-xs rounded-md border font-medium transition-all select-none ${
                    isSelected
                      ? "bg-primary text-primary-foreground border-primary shadow-xs ring-1 ring-primary/40 font-semibold"
                      : "bg-background text-muted-foreground hover:bg-primary/10 hover:text-primary hover:border-primary/30 border-border"
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>
          <div className="flex items-center gap-1.5 pl-1 border-l">
            <label htmlFor="queue-sort-select" className="text-[11px] text-muted-foreground whitespace-nowrap font-medium">
              Sort:
            </label>
            <select
              id="queue-sort-select"
              aria-label="Sort shipments"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="h-7.5 rounded border border-input bg-background px-2 py-0.5 text-xs text-foreground focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
            >
              <option value="risk_desc">SLA Delay Risk (Highest)</option>
              <option value="deadline_asc">SLA Deadline (Urgent)</option>
              <option value="weight_desc">Cargo Weight (Heaviest)</option>
              <option value="distance_desc">Trip Distance (Farthest)</option>
              <option value="carrier_asc">Courier / Partner (A-Z)</option>
            </select>
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <div role="status" className="text-center py-10 rounded-lg border bg-card/50 flex flex-col items-center justify-center gap-2">
          <p className="text-sm font-medium">No active shipments found</p>
          <p className="text-xs text-muted-foreground max-w-sm">
            {isFiltered
              ? "No shipments match the current hub, role, or search filters."
              : "New orders appear here on the next poll."}
          </p>
          {isFiltered && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleResetFilters}
              className="mt-2 text-xs gap-1.5"
            >
              <RotateCcwIcon className="h-3.5 w-3.5" />
              Reset All Filters
            </Button>
          )}
        </div>
      ) : (
        <div className="rounded-lg border bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40 text-xs">
                <TableHead className="pl-4 font-bold text-foreground">Package / AWB</TableHead>
                <TableHead className="font-bold text-foreground hidden md:table-cell">Courier & Vehicle</TableHead>
                <TableHead className="font-bold text-foreground hidden lg:table-cell">Route & Schedule</TableHead>
                <TableHead className="font-bold text-foreground">Risk</TableHead>
                <TableHead className="font-bold text-foreground hidden sm:table-cell">Status</TableHead>
                <TableHead className="text-right pr-4 font-bold text-foreground">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((shipment) => (
                <ShipmentRow key={shipment.id} shipment={shipment} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
