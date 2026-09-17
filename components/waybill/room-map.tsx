"use client"

import dynamic from "next/dynamic"
import { useMemo, useSyncExternalStore } from "react"
import useSWR from "swr"

import { apiFetch, type ActiveShipmentsResponse } from "@/lib/api"
import { useWaybill } from "@/store/waybill"

const RouteMap = dynamic(
  () => import("@/components/maps/route-map").then((mod) => mod.RouteMap),
  { ssr: false, loading: () => <div className="h-full min-h-[420px] w-full bg-muted animate-pulse rounded-lg" /> }
)

type HubPoint = { id: string; name: string; lat: number; lng: number }

function subscribeToTime(callback: () => void) {
  const interval = setInterval(callback, 15000)
  return () => clearInterval(interval)
}

function getTimeSnapshot() {
  return Math.floor(Date.now() / 15000) * 15000
}

function getServerSnapshot() {
  return 0
}

export function RoomMap({ hubFilter }: { hubFilter: string | null }) {
  // Fleet map: hub anchors from GET /hubs plus up to 50 active markers.
  const open = useWaybill((s) => s.open)
  const nowMs = useSyncExternalStore(subscribeToTime, getTimeSnapshot, getServerSnapshot)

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
      const hubLat = hub ? hub.lat : -6.1754
      const hubLng = hub ? hub.lng : 106.8272

      // Destination coordinates from customer or fallback offset
      const destLat = s.customer_lat ?? (hubLat + ((i % 7) - 3) * 0.04)
      const destLng = s.customer_lng ?? (hubLng + ((i % 5) - 2) * 0.04)

      // Calculate courier progress along transit leg from dispatched_at and sla_deadline
      let progress = 0.5
      if (s.dispatched_at && s.sla_deadline) {
        const startMs = new Date(s.dispatched_at).getTime()
        const endMs = new Date(s.sla_deadline).getTime()
        if (endMs > startMs) {
          progress = Math.min(Math.max((nowMs - startMs) / (endMs - startMs), 0.05), 0.95)
        }
      } else {
        // Deterministic pseudo-progress spread across active fleet
        progress = ((i * 17 + 23) % 80 + 10) / 100
      }

      // Linear interpolation between origin hub and delivery destination
      const courierLat = hubLat + progress * (destLat - hubLat)
      const courierLng = hubLng + progress * (destLng - hubLng)

      const batchCount = s.courier_batch_size ?? 1
      const courierText = s.driver_name ? `${s.driver_name} (${batchCount})` : `${batchCount} pkgs`
      return {
        label: `${s.external_id ?? s.id.slice(0, 8)} • ${courierText}`,
        coordinates: [courierLng, courierLat] as [number, number],
        tone: ((s.sla_risk_score ?? 0) >= 70 ? "high" : "low") as "high" | "low",
        id: s.id,
        vehicleType: s.vehicle_type,
        batchCount,
      }
    })
  }, [data, hubs, hubFilter, nowMs])

  const focusPoint = useMemo(() => {
    if (!hubFilter || !hubs?.hubs) return null
    const found = hubs.hubs.find((h) => h.id === hubFilter)
    return found ? ([found.lng, found.lat] as [number, number]) : null
  }, [hubFilter, hubs])

  return (
    <RouteMap
      points={points}
      focusPoint={focusPoint}
      className="h-[360px] lg:h-[400px] w-full rounded-xl border border-border/80 shadow-xs"
      onMarkerClick={open}
    />
  )
}
