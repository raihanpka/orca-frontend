"use client"

import useSWR from "swr"

import { apiFetch } from "@/lib/api"

type CustodyLeg = {
  leg_no: number
  leg_type: string
  from_node: string
  to_node: string
  scan_status: string
  custody_gap: boolean
  boarded_at?: string | null
  alighted_at?: string | null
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
  // Custody timeline leg 1 to N with scan pairs and gap flags.
  const { data, error, isLoading } = useSWR<CustodyResponse>(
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
        <p className="mt-1 text-sm text-muted-foreground">Retry by reopening this drawer.</p>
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
        <li key={leg.leg_no} className="border rounded-md p-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Leg {leg.leg_no} ({leg.leg_type})</span>
            <span className="text-xs font-medium">
              {leg.custody_gap ? "Gap" : leg.scan_status}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {leg.from_node} to {leg.to_node}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Boarded {leg.boarded_at ?? "N/A"}, alighted {leg.alighted_at ?? "N/A"}
          </p>
        </li>
      ))}
    </ol>
  )
}
