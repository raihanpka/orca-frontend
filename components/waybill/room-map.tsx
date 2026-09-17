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

type HubPoint = { id: string; name: string; lat: number; lng: number }

export function RoomMap({ hubFilter }: { hubFilter: string | null }) {
  // Fleet map: hub anchors from GET /hubs plus up to 50 active markers.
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
  const { data: hubs } = useSWR<{ hubs: HubPoint[] }>(
    "/hubs/",
    apiFetch,
    { revalidateOnFocus: false, dedupingInterval: 60000 }
  )

  const points = useMemo(() => {
    const rows = data?.shipments ?? []
    const filtered = hubFilter ? rows.filter((r) => r.origin_hub_id === hubFilter) : rows
    const hubById = new Map((hubs?.hubs ?? []).map((h) => [h.id, h]))
    return filtered.slice(0, 50).map((s, i) => {
      const hub = hubById.get(s.origin_hub_id)
      const jitterLat = hub ? hub.lat + ((i % 7) - 3) * 0.004 : -6.1754
      const jitterLng = hub ? hub.lng + ((i % 5) - 2) * 0.004 : 106.8272
      const batchCount = s.courier_batch_size ?? 1
      const courierText = s.driver_name ? `${s.driver_name} (${batchCount})` : `${batchCount} pkgs`
      return {
        label: `${s.external_id ?? s.id.slice(0, 8)} • ${courierText}`,
        coordinates: [jitterLng, jitterLat] as [number, number],
        tone: ((s.sla_risk_score ?? 0) >= 70 ? "high" : "low") as "high" | "low",
        id: s.id,
        vehicleType: s.vehicle_type,
        batchCount,
      }
    })
  }, [data, hubs, hubFilter])

  return <RouteMap points={points} className="h-full min-h-[420px] w-full" onMarkerClick={open} />
}
