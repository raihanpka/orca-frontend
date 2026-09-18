"use client"

import dynamic from "next/dynamic"
import { useMemo, useSyncExternalStore } from "react"
import useSWR from "swr"

import { apiFetch, type ActiveShipmentsResponse, type ShipmentDetail } from "@/lib/api"
import { useWaybill } from "@/store/waybill"
import { resolveCarrierAndDriver, toTitleCase } from "@/lib/utils"
import type { DestinationPin, DestinationStop } from "@/components/maps/route-map"

const internalFetch = (url: string) => fetch(url).then((r) => r.json())

const RouteMap = dynamic(
  () => import("@/components/maps/route-map").then((mod) => mod.RouteMap),
  { ssr: false, loading: () => <div className="h-full min-h-[420px] w-full bg-muted animate-pulse rounded-lg" /> }
)

type HubPoint = { id: string; name: string; lat: number; lng: number }

const DEFAULT_HUBS: HubPoint[] = [
  { id: "hub_cakung", name: "Hub Cakung (East Jakarta)", lat: -6.1824, lng: 106.9213 },
  { id: "hub_kebon_jeruk", name: "Hub Kebon Jeruk (West Jakarta)", lat: -6.1950, lng: 106.7645 },
  { id: "hub_pasar_minggu", name: "Hub Pasar Minggu (South Jakarta)", lat: -6.2844, lng: 106.8441 },
  { id: "hub_kelapa_gading", name: "Hub Kelapa Gading (North Jakarta)", lat: -6.1581, lng: 106.9080 },
  { id: "hub_cikarang", name: "Hub Cikarang (Bekasi Regency)", lat: -6.2715, lng: 107.1565 },
  { id: "hub_tangerang", name: "Hub Tangerang (Airport Cargo)", lat: -6.1256, lng: 106.6559 },
  { id: "hub_bekasi", name: "Hub Bekasi (MM2100)", lat: -6.2424, lng: 107.1138 },
  { id: "hub_bogor", name: "Hub Bogor (Sentul)", lat: -6.5345, lng: 106.8612 },
  { id: "hub_depok", name: "Hub Depok (Cimanggis)", lat: -6.3725, lng: 106.8742 },
  { id: "wh_marunda", name: "Warehouse Marunda (North Coast DC)", lat: -6.1120, lng: 106.9650 },
  { id: "hub_cawang", name: "Hub Cawang (East Jakarta Sortation)", lat: -6.2483, lng: 106.8711 },
]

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

export function RoomMap({
  hubFilter,
  onSelectHub,
}: {
  hubFilter: string | null
  onSelectHub?: (hubId: string | null) => void
}) {
  // Control Tower Map: clusters shipments by Driver/Vehicle and displays square fulfillment hubs.
  const open = useWaybill((s) => s.open)
  const selectedId = useWaybill((s) => s.selectedId)
  const nowMs = useSyncExternalStore(subscribeToTime, getTimeSnapshot, getServerSnapshot)

  const { data } = useSWR<ActiveShipmentsResponse>(
    "/shipments/active?limit=50",
    apiFetch,
    {
      refreshInterval: 15000,
      revalidateOnFocus: false,
      dedupingInterval: 10000,
      errorRetryCount: 3,
      errorRetryInterval: 5000,
    }
  )

  const { data: hubs } = useSWR<{ hubs: HubPoint[] }>(
    "/hubs/",
    apiFetch,
    {
      revalidateOnFocus: false,
      dedupingInterval: 60000,
      errorRetryCount: 3,
      errorRetryInterval: 5000,
    }
  )

  const { data: selectedShipment } = useSWR<ShipmentDetail>(
    selectedId ? `/shipments/${selectedId}` : null,
    apiFetch,
    { revalidateOnFocus: false, dedupingInterval: 10000 }
  )

  // Group shipments by driver/vehicle run: ONE vehicle marker per driver
  const points = useMemo(() => {
    const rows = data?.shipments ?? []
    const filtered = hubFilter ? rows.filter((r) => r.origin_hub_id === hubFilter) : rows
    const hubList = hubs?.hubs && hubs.hubs.length > 0 ? hubs.hubs : DEFAULT_HUBS
    const hubById = new Map(hubList.map((h) => [h.id, h]))

    // Driver grouping logic: group by driver_id or driver_name or vehicle_plate
    const driverMap = new Map<string, typeof rows>()
    for (const s of filtered) {
      const key = s.driver_id || s.driver_name || s.vehicle_plate || s.id
      if (!driverMap.has(key)) {
        driverMap.set(key, [])
      }
      driverMap.get(key)!.push(s)
    }

    return Array.from(driverMap.entries()).map(([, shipments], driverIdx) => {
      // Sort shipments by highest SLA risk first
      const sorted = [...shipments].sort((a, b) => (b.sla_risk_score ?? 0) - (a.sla_risk_score ?? 0))
      const primary = sorted[0]
      const highestRisk = primary.sla_risk_score ?? 0
      const batchCount = Math.max(shipments.length, primary.courier_batch_size ?? shipments.length)

      const hub = hubById.get(primary.origin_hub_id)
      const hubLat = hub ? hub.lat : -6.1754
      const hubLng = hub ? hub.lng : 106.8272

      // Destination coordinates from primary customer or deterministic offset per driver
      const destLat = primary.customer_lat ?? (hubLat + ((driverIdx % 7) - 3) * 0.04)
      const destLng = primary.customer_lng ?? (hubLng + ((driverIdx % 5) - 2) * 0.04)

      // Calculate courier progress along transit leg
      let progress = 0.5
      if (primary.dispatched_at && primary.sla_deadline) {
        const startMs = new Date(primary.dispatched_at).getTime()
        const endMs = new Date(primary.sla_deadline).getTime()
        if (endMs > startMs) {
          progress = Math.min(Math.max((nowMs - startMs) / (endMs - startMs), 0.05), 0.95)
        }
      } else {
        progress = ((driverIdx * 23 + 19) % 80 + 10) / 100
      }

      // Single vehicle coordinate for the driver
      const courierLat = hubLat + progress * (destLat - hubLat)
      const courierLng = hubLng + progress * (destLng - hubLng)

      const tone: "high" | "medium" | "low" =
        highestRisk >= 70 ? "high" : highestRisk >= 35 ? "medium" : "low"

      const resolved = resolveCarrierAndDriver(primary)
      const driverLabel = resolved.driverName || "Fleet Driver"
      const partnerLabel = resolved.partnerName || "ORCA Fleet"
      const plateLabel = primary.vehicle_plate ? ` • ${primary.vehicle_plate}` : ""

      return {
        label: `${driverLabel} (${partnerLabel}) • ${batchCount} pkgs${plateLabel}`,
        coordinates: [courierLng, courierLat] as [number, number],
        tone,
        id: primary.id,
        vehicleType: primary.vehicle_type,
        batchCount,
      }
    })
  }, [data, hubs, hubFilter, nowMs])

  const routeParams = useMemo(() => {
    if (!selectedShipment) return null
    const hubList = hubs?.hubs && hubs.hubs.length > 0 ? hubs.hubs : DEFAULT_HUBS
    const hub = hubList.find((h) => h.id === selectedShipment.origin_hub_id)
    const hubLat = hub ? hub.lat : -6.1754
    const hubLng = hub ? hub.lng : 106.8272

    const destLat = selectedShipment.customer_lat ?? (hubLat - 0.04)
    const destLng = selectedShipment.customer_lng ?? (hubLng + 0.05)

    // Locate driver marker coordinates if present
    const marker = points.find((p) => p.id === selectedShipment.id)
    const startLat = marker ? marker.coordinates[1] : hubLat
    const startLng = marker ? marker.coordinates[0] : hubLng

    return {
      startLat,
      startLng,
      destLat,
      destLng,
      hubLat,
      hubLng,
    }
  }, [selectedShipment, hubs, points])

  // Fetch real OSRM road geometry for the selected courier navigation mission
  const { data: routingData } = useSWR<{
    code: string
    coordinates: [number, number][]
    distance_km: number
    duration_min: number
  }>(
    routeParams
      ? `/api/routing?origin=${routeParams.startLat},${routeParams.startLng}&destination=${routeParams.destLat},${routeParams.destLng}`
      : null,
    internalFetch,
    { revalidateOnFocus: false, dedupingInterval: 60000 }
  )

  const destinationPin = useMemo<DestinationPin | null>(() => {
    if (!selectedShipment || !routeParams) return null

    const batchSize = Math.max(1, selectedShipment.courier_batch_size ?? 1)
    const stops: DestinationStop[] = []

    // If driver is carrying a batched delivery tour, generate sequenced multi-drop stops
    if (batchSize > 1) {
      for (let s = 1; s <= Math.min(batchSize, 5); s++) {
        const factor = s / (Math.min(batchSize, 5) + 1)
        const stopLat = routeParams.startLat + factor * (routeParams.destLat - routeParams.startLat) + ((s % 2 === 0 ? 0.004 : -0.004))
        const stopLng = routeParams.startLng + factor * (routeParams.destLng - routeParams.startLng) + ((s % 2 === 0 ? -0.004 : 0.004))
        stops.push({
          seq: s,
          label: `Drop #${s} (${toTitleCase(selectedShipment.destination_zone)})`,
          coordinates: [stopLng, stopLat],
        })
      }
    }

    return {
      coordinates: [routeParams.destLng, routeParams.destLat],
      label: toTitleCase(selectedShipment.destination_zone) || "Customer Delivery Address",
      etaMin: routingData?.duration_min ?? Math.max(8, Math.round((selectedShipment.predicted_delay_hours ?? 0.3) * 60 + 12)),
      distanceKm: routingData?.distance_km ?? selectedShipment.distance_km ?? 8.5,
      stops: stops.length > 0 ? stops : undefined,
    }
  }, [selectedShipment, routeParams, routingData])

  // Active route fallback polyline if a shipment is selected
  const activeRouteLine = useMemo<[number, number][] | undefined>(() => {
    if (!selectedShipment) return undefined
    const hubList = hubs?.hubs && hubs.hubs.length > 0 ? hubs.hubs : DEFAULT_HUBS
    const hub = hubList.find((h) => h.id === selectedShipment.origin_hub_id)
    if (!hub) return undefined

    const hubCoord: [number, number] = [hub.lng, hub.lat]
    const destCoord: [number, number] = [
      selectedShipment.customer_lng ?? (hub.lng + 0.05),
      selectedShipment.customer_lat ?? (hub.lat - 0.04),
    ]

    // Find driver marker location if available
    const marker = points.find((p) => p.id === selectedShipment.id)
    if (marker) {
      return [hubCoord, marker.coordinates, destCoord]
    }
    return [hubCoord, destCoord]
  }, [selectedShipment, hubs, points])

  const focusPoint = useMemo(() => {
    if (!hubFilter) return null
    const hubList = hubs?.hubs && hubs.hubs.length > 0 ? hubs.hubs : DEFAULT_HUBS
    const found = hubList.find((h) => h.id === hubFilter)
    return found ? ([found.lng, found.lat] as [number, number]) : null
  }, [hubFilter, hubs])

  const hubMarkers = useMemo(() => {
    const rows = data?.shipments ?? []
    const hubList = hubs?.hubs && hubs.hubs.length > 0 ? hubs.hubs : DEFAULT_HUBS
    return hubList.map((h) => {
      const count = rows.filter((r) => r.origin_hub_id === h.id).length
      return {
        id: h.id,
        name: h.name,
        coordinates: [h.lng, h.lat] as [number, number],
        activeShipmentCount: count,
        isSelected: hubFilter === h.id,
      }
    })
  }, [hubs, data, hubFilter])

  function handleHubClick(hubId: string) {
    if (onSelectHub) {
      onSelectHub(hubFilter === hubId ? null : hubId)
    }
  }

  return (
    <RouteMap
      points={points}
      hubs={hubMarkers}
      routeLine={activeRouteLine}
      roadGeometry={routingData?.coordinates}
      destinationPin={destinationPin}
      focusPoint={focusPoint}
      className="h-[360px] lg:h-[400px] w-full rounded-xl border border-border/80 shadow-xs"
      onMarkerClick={open}
      onHubClick={handleHubClick}
    />
  )
}
