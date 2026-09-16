"use client"

import dynamic from "next/dynamic"
import { useMemo } from "react"
import useSWR from "swr"

import { apiFetch, type ActiveShipmentsResponse } from "@/lib/api"
import { useWaybill } from "@/store/waybill"

const RouteMap = dynamic(
  () => import("@/components/maps/route-map").then((mod) => mod.RouteMap),
  { ssr: false, loading: () => <div className="h-full min-h-[420px] w-full bg-muted animate-pulse rounded-lg" /> }
)

export function RoomMap({ hubFilter }: { hubFilter: string | null }) {
  // Fleet map caps at 50 markers, updates via setLatLng inside RouteMap.
  const open = useWaybill((s) => s.open)
  const { data } = useSWR<ActiveShipmentsResponse>(
    "/shipments/active?limit=50",
    apiFetch,
    {
      refreshInterval: 15000,
      revalidateOnFocus: false,
      dedupingInterval: 10000,
    }
  )

  const points = useMemo(() => {
    const rows = data?.shipments ?? []
    const filtered = hubFilter ? rows.filter((r) => r.origin_hub_id === hubFilter) : rows
    return filtered.slice(0, 50).map((s, i) => ({
      label: `${i + 1} ${s.external_id ?? s.id.slice(0, 8)}`,
      coordinates: [106.8272, -6.1754] as [number, number],
      tone: ((s.sla_risk_score ?? 0) >= 70 ? "high" : "low") as "high" | "low",
      id: s.id,
      vehicleType: s.vehicle_type,
    }))
  }, [data, hubFilter])

  return <RouteMap points={points} className="h-full min-h-[420px] w-full" onMarkerClick={open} />
}
