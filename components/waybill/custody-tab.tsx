"use client"

import useSWR from "swr"

import { Button } from "@/components/ui/button"
import { apiFetch } from "@/lib/api"
import { formatHubName, toTitleCase } from "@/lib/utils"

type DebtBuffer = {
  planned_duration_min: number
  actual_duration_min: number | null
  delay_debt_min: number
  remaining_buffer_min: number
  courier_fault_min: number
  courier_blameless: boolean
}

type CustodyLeg = {
  leg_no: number
  leg_type: string
  from_node: string
  to_node: string
  scan_status: string
  custody_gap: boolean
  carrier?: string | null
  vehicle_run_id?: string | null
  boarded_at?: string | null
  alighted_at?: string | null
  estimated_position?: { lat: number; lng: number; label: string } | null
  debt_buffer?: DebtBuffer | null
}

type CustodyResponse = {
  waybill_id: string
  status: string
  carrier_partner_id: string
  current_leg_no: number
  has_custody_gap: boolean
  timeline: CustodyLeg[]
}

export function CustodyTab({ id }: { id: string }) {
  // Custody timeline leg 1 to N with carrier, run, scan pair, debt buffer.
  const { data, error, isLoading, mutate } = useSWR<CustodyResponse>(
    `/shipments/${id}/custody`,
    apiFetch,
    { revalidateOnFocus: false, dedupingInterval: 10000 }
  )

  if (isLoading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading custody">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 bg-muted animate-pulse rounded" />
        ))}
      </div>
    )
  }

  if (error || !data) {
    return (
      <div role="status" className="text-center py-8">
        <p className="text-sm font-medium">Custody unavailable</p>
        <p className="mt-1 text-sm text-muted-foreground">Check the connection, then retry.</p>
        <Button className="mt-4" size="sm" onClick={() => mutate()}>Retry</Button>
      </div>
    )
  }

  if (data.timeline.length === 0) {
    return (
      <div role="status" className="text-center py-8">
        <p className="text-sm font-medium">No legs recorded</p>
        <p className="mt-1 text-sm text-muted-foreground">Custody appears after the first scan.</p>
      </div>
    )
  }

  return (
    <ol className="space-y-3">
      {data.timeline.map((leg) => (
        <li
          key={leg.leg_no}
          className={`border rounded-md p-3 ${leg.custody_gap ? "border-red-300 bg-red-50 dark:bg-red-950/20" : ""}`}
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Leg {leg.leg_no} ({toTitleCase(leg.leg_type)})</span>
            <span className={`text-xs font-medium ${leg.custody_gap ? "text-red-700 dark:text-red-400" : ""}`}>
              {leg.custody_gap ? "Gap: missing scan" : toTitleCase(leg.scan_status)}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatHubName(leg.from_node)} to {formatHubName(leg.to_node)}
          </p>
          <p className="mt-1 text-xs">
            Carrier {leg.carrier ? toTitleCase(leg.carrier) : toTitleCase(data.carrier_partner_id)}, run {leg.vehicle_run_id ?? "unassigned"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Boarded {leg.boarded_at ?? "no scan"}, alighted {leg.alighted_at ?? "no scan"}
          </p>
          {leg.debt_buffer ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Debt {leg.debt_buffer.delay_debt_min.toFixed(1)} min, buffer {leg.debt_buffer.remaining_buffer_min.toFixed(1)} min
            </p>
          ) : null}
          {leg.estimated_position ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Estimated position: {leg.estimated_position.label}
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  )
}
