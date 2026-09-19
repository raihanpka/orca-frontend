"use client"

import dynamic from "next/dynamic"
import { useEffect, useMemo, useSyncExternalStore } from "react"
import useSWR from "swr"

import { ArrowRightIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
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
  { id: "hub_cakung",        name: "Hub Cakung (East Jakarta)",          lat: -6.170041, lng: 106.940213 },
  { id: "hub_kebon_jeruk",   name: "Hub Kebon Jeruk (West Jakarta)",     lat: -6.190027, lng: 106.770154 },
  { id: "hub_pasar_minggu",  name: "Hub Pasar Minggu (South Jakarta)",   lat: -6.290034, lng: 106.840196 },
  { id: "hub_kelapa_gading", name: "Hub Kelapa Gading (North Jakarta)",  lat: -6.160018, lng: 106.910072 },
  { id: "hub_cikarang",      name: "Hub Cikarang (Bekasi Regency)",      lat: -6.370044, lng: 107.160182 },
  { id: "hub_tangerang",     name: "Hub Tangerang (Airport Cargo)",      lat: -6.180039, lng: 106.630228 },
  { id: "hub_bekasi",        name: "Hub Bekasi (MM2100)",                lat: -6.230055, lng: 106.990244 },
  { id: "hub_bogor",         name: "Hub Bogor (Sentul)",                 lat: -6.590064, lng: 106.790097 },
  { id: "hub_depok",         name: "Hub Depok (Cimanggis)",              lat: -6.370081, lng: 106.820143 },
  { id: "wh_marunda",        name: "Warehouse Marunda (North Coast DC)", lat: -6.110093, lng: 106.960187 },
  { id: "hub_cawang",        name: "Hub Cawang (East Jakarta Sortation)",lat: -6.248300, lng: 106.871100 },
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
  const selectWaybill = useWaybill((s) => s.selectWaybill)
  const close = useWaybill((s) => s.close)
  const selectedId = useWaybill((s) => s.selectedId)
  const isDrawerOpen = useWaybill((s) => s.isDrawerOpen)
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
      const sorted = [...shipments].sort((a, b) => (((b.delay_probability ?? 0) * 100) || (b.sla_risk_score ?? 0)) - (((a.delay_probability ?? 0) * 100) || (a.sla_risk_score ?? 0)))
      const primary = sorted[0]
      const highestRisk = ((primary.delay_probability ?? 0) * 100) || (primary.sla_risk_score ?? 0)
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

      // Single vehicle coordinate for the driver: prefer live GPS coordinate if available
      const hasGps = primary.driver_current_lat != null && primary.driver_current_lat !== 0 &&
                     primary.driver_current_lng != null && primary.driver_current_lng !== 0
      const courierLat = hasGps ? primary.driver_current_lat! : hubLat + progress * (destLat - hubLat)
      const courierLng = hasGps ? primary.driver_current_lng! : hubLng + progress * (destLng - hubLng)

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
        driverId: primary.driver_id,
        shipmentIds: shipments.map((s) => s.id),
      }
    })
  }, [data, hubs, hubFilter, nowMs])

  const routeParams = useMemo(() => {
    if (!selectedShipment) return null
    const hubList = hubs?.hubs && hubs.hubs.length > 0 ? hubs.hubs : DEFAULT_HUBS
    const originHub = hubList.find((h) => h.id === selectedShipment.origin_hub_id)
    const hubLat = originHub ? originHub.lat : -6.175400
    const hubLng = originHub ? originHub.lng : 106.827200

    const custLat = selectedShipment.customer_lat ?? (hubLat - 0.015)
    const custLng = selectedShipment.customer_lng ?? (hubLng + 0.015)

    // Locate driver marker interpolated or live position
    const marker = points.find(
      (p) =>
        p.id === selectedShipment.id ||
        (selectedShipment.driver_id && p.driverId === selectedShipment.driver_id) ||
        p.shipmentIds?.includes(selectedShipment.id)
    )
    const driverLat = marker ? marker.coordinates[1] : hubLat
    const driverLng = marker ? marker.coordinates[0] : hubLng

    const role = selectedShipment.courier_role ?? "LAST_MILE"
    const batchSize = Math.max(1, selectedShipment.courier_batch_size ?? 1)

    if (role === "FIRST_MILE") {
      // First-mile: courier moving from merchant (customer_lat/lng) to origin hub.
      // Route from merchant pickup toward origin hub.
      return {
        startLat: custLat,
        startLng: custLng,
        destLat: hubLat,
        destLng: hubLng,
        hubLat,
        hubLng,
        role,
        batchSize,
        custLat,
        custLng,
      }
    }

    if (role === "LAST_MILE" && batchSize > 1) {
      // Last-mile multi-stop: route driver to the next pending stop along the tour.
      const extId = selectedShipment.external_id ?? selectedShipment.id
      const stopCount = Math.min(batchSize, 6)
      const currentStopIdx = Math.min(selectedShipment.stops_done ?? 0, stopCount - 1)

      let h = currentStopIdx * 2654435761
      for (let i = 0; i < extId.length; i++) {
        h = (Math.imul(31, h) + extId.charCodeAt(i) + currentStopIdx) >>> 0
      }
      const targetStopLat = custLat + (((h >> 4) & 0xff) / 255 - 0.5) * 0.018
      const targetStopLng = custLng + (((h >> 12) & 0xff) / 255 - 0.5) * 0.018
      return {
        startLat: driverLat,
        startLng: driverLng,
        destLat: targetStopLat,
        destLng: targetStopLng,
        hubLat,
        hubLng,
        role,
        batchSize,
        custLat,
        custLng,
        currentStopIdx,
      }
    }

    // Default (LAST_MILE single drop, LINEHAUL, DIRECT_P2P): driver to customer address.
    return {
      startLat: driverLat,
      startLng: driverLng,
      destLat: custLat,
      destLng: custLng,
      hubLat,
      hubLng,
      role,
      batchSize,
      custLat,
      custLng,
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

    const { role, batchSize, custLat, custLng } = routeParams

    if (role === "FIRST_MILE") {
      // First-mile pin: show origin hub as the destination (where the courier is heading to drop the parcel).
      return {
        coordinates: [routeParams.destLng, routeParams.destLat],
        label: selectedShipment.origin_hub_id?.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || "Origin Hub",
        etaMin: routingData?.duration_min ?? Math.max(5, Math.round((selectedShipment.predicted_delay_hours ?? 0.25) * 60 + 8)),
        distanceKm: routingData?.distance_km ?? selectedShipment.distance_km ?? 4.0,
        stops: undefined,
      }
    }

    if (role === "LAST_MILE" && batchSize > 1) {
      // Multi-stop last-mile: scatter stop dots deterministically around the customer delivery zone.
      const extId = selectedShipment.external_id ?? selectedShipment.id
      const stopCount = Math.min(batchSize, 6)
      const currentStopIdx = Math.min(selectedShipment.stops_done ?? 0, stopCount - 1)
      const stops: DestinationStop[] = []
      for (let s = 0; s < stopCount; s++) {
        let h = s * 2654435761
        for (let i = 0; i < extId.length; i++) {
          h = (Math.imul(31, h) + extId.charCodeAt(i) + s) >>> 0
        }
        const sLat = custLat + (((h >> 4) & 0xff) / 255 - 0.5) * 0.018
        const sLng = custLng + (((h >> 12) & 0xff) / 255 - 0.5) * 0.018
        stops.push({
          seq: s + 1,
          label: `Drop #${s + 1}`,
          coordinates: [sLng, sLat],
          isDone: s < currentStopIdx,
        })
      }
      return {
        // Destination pin points to the active target stop with ETA
        coordinates: [routeParams.destLng, routeParams.destLat],
        label: `Drop #${currentStopIdx + 1} of ${batchSize} (${toTitleCase(selectedShipment.destination_zone) || "Delivery"})`,
        etaMin: routingData?.duration_min ?? Math.max(5, Math.round((selectedShipment.predicted_delay_hours ?? 0.25) * 60 + 8)),
        distanceKm: routingData?.distance_km ?? selectedShipment.distance_km ?? 3.5,
        stops,
      }
    }

    // Default single-drop or linehaul.
    return {
      coordinates: [routeParams.destLng, routeParams.destLat],
      label: toTitleCase(selectedShipment.destination_zone) || "Customer Delivery Address",
      etaMin: routingData?.duration_min ?? Math.max(8, Math.round((selectedShipment.predicted_delay_hours ?? 0.3) * 60 + 12)),
      distanceKm: routingData?.distance_km ?? selectedShipment.distance_km ?? 8.5,
      stops: undefined,
    }
  }, [selectedShipment, routeParams, routingData])

  // Prefetch OSRM road geometry for active couriers to make click selection instantaneous.
  useEffect(() => {
    if (typeof window === "undefined" || !points || points.length === 0) return
    const timer = setTimeout(() => {
      const hubList = hubs?.hubs && hubs.hubs.length > 0 ? hubs.hubs : DEFAULT_HUBS
      for (const p of points.slice(0, 10)) {
        if (!p.id) continue
        const ship = data?.shipments?.find((s) => s.id === p.id)
        if (!ship) continue
        
        const originHub = hubList.find((h) => h.id === ship.origin_hub_id)
        const hubLat = originHub ? originHub.lat : -6.175400
        const hubLng = originHub ? originHub.lng : 106.827200
        const custLat = ship.customer_lat ?? (hubLat - 0.015)
        const custLng = ship.customer_lng ?? (hubLng + 0.015)
        const role = ship.courier_role ?? "LAST_MILE"
        const batchSize = Math.max(1, ship.courier_batch_size ?? 1)
        
        let startLat = p.coordinates[1]
        let startLng = p.coordinates[0]
        let destLat = custLat
        let destLng = custLng
        
        if (role === "FIRST_MILE") {
          startLat = custLat; startLng = custLng; destLat = hubLat; destLng = hubLng;
        } else if (role === "LAST_MILE" && batchSize > 1) {
          const extId = ship.external_id ?? ship.id
          const stopCount = Math.min(batchSize, 6)
          const currentStopIdx = Math.min(ship.stops_done ?? 0, stopCount - 1)
          let h = currentStopIdx * 2654435761
          for (let i = 0; i < extId.length; i++) {
            h = (Math.imul(31, h) + extId.charCodeAt(i) + currentStopIdx) >>> 0
          }
          destLat = custLat + (((h >> 4) & 0xff) / 255 - 0.5) * 0.018
          destLng = custLng + (((h >> 12) & 0xff) / 255 - 0.5) * 0.018
        }
        
        const url = `/api/routing?origin=${startLat},${startLng}&destination=${destLat},${destLng}`
        // Use standard fetch so browser caches it for SWR
        fetch(url).catch(() => {})
      }
    }, 1000)
    return () => clearTimeout(timer)
  }, [points, data, hubs])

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
    <div className="relative w-full overflow-hidden rounded-xl border border-border/80 shadow-xs">
      <RouteMap
        points={points}
        hubs={hubMarkers}
        routeLine={routeParams ? [[routeParams.startLng, routeParams.startLat], [routeParams.destLng, routeParams.destLat]] : undefined}
        roadGeometry={routingData?.coordinates}
        destinationPin={destinationPin}
        focusPoint={focusPoint}
        className="h-[360px] lg:h-[400px] w-full"
        onMarkerClick={selectWaybill}
        onHubClick={handleHubClick}
      />

      {/* Floating Active Driver Navigation HUD Card (Uber and Locus style) */}
      {selectedShipment && !isDrawerOpen ? (
        <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-md z-[1000] bg-card/95 backdrop-blur-md border border-border/90 rounded-xl p-3 shadow-xl transition-all duration-200">
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-border/60">
            <div className="flex items-center gap-2 min-w-0">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-bold text-foreground truncate">
                    {resolveCarrierAndDriver(selectedShipment).driverName || "Courier Driver"}
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    ({resolveCarrierAndDriver(selectedShipment).partnerName})
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-muted-foreground font-mono">
                  <span>{selectedShipment.vehicle_plate || "B 1001 BES"}</span>
                  <span>•</span>
                  <span className="capitalize">{selectedShipment.vehicle_type?.replace(/_/g, " ")}</span>
                  {selectedShipment.courier_batch_size && selectedShipment.courier_batch_size > 1 ? (
                    <>
                      <span>•</span>
                      <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                        {selectedShipment.courier_batch_size} Drops Tour
                      </span>
                    </>
                  ) : null}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => close()}
              className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              title="Close route overview"
            >
              <XIcon className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="py-2 grid grid-cols-3 gap-1.5 text-center font-mono text-[11px]">
            <div className="rounded-lg bg-muted/50 p-1.5 border border-border/40">
              <span className="text-[9px] text-muted-foreground block">Destination</span>
              <strong className="text-foreground text-[10px] truncate block">
                {selectedShipment.courier_batch_size && selectedShipment.courier_batch_size > 1
                  ? `Stop ${(selectedShipment.stops_done ?? 0) + 1}/${selectedShipment.courier_batch_size}`
                  : toTitleCase(selectedShipment.destination_zone) || "Customer"}
              </strong>
            </div>
            <div className="rounded-lg bg-muted/50 p-1.5 border border-border/40">
              <span className="text-[9px] text-muted-foreground block">OSRM Road</span>
              <strong className="text-foreground">
                {routingData?.distance_km ?? selectedShipment.distance_km ?? 8.5} km
              </strong>
            </div>
            <div className="rounded-lg bg-muted/50 p-1.5 border border-border/40">
              <span className="text-[9px] text-muted-foreground block">Live ETA</span>
              <strong className="text-emerald-600 dark:text-emerald-400">
                {destinationPin?.etaMin ?? 14} min
              </strong>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  (((selectedShipment.delay_probability ?? 0) * 100) || (selectedShipment.sla_risk_score ?? 0)) >= 70
                    ? "bg-red-500"
                    : (((selectedShipment.delay_probability ?? 0) * 100) || (selectedShipment.sla_risk_score ?? 0)) >= 35
                    ? "bg-amber-500"
                    : "bg-emerald-500"
                }`}
              />
              <span className="text-[10px] font-mono text-muted-foreground">
                SLA Risk:{" "}
                <strong
                  className={
                    (((selectedShipment.delay_probability ?? 0) * 100) || (selectedShipment.sla_risk_score ?? 0)) >= 70
                      ? "text-red-600 dark:text-red-400"
                      : (((selectedShipment.delay_probability ?? 0) * 100) || (selectedShipment.sla_risk_score ?? 0)) >= 35
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }
                >
                  {(((selectedShipment.delay_probability ?? 0) * 100) || selectedShipment.sla_risk_score) ? `${(((selectedShipment.delay_probability ?? 0) * 100) || (selectedShipment.sla_risk_score ?? 0)).toFixed(0)}%` : "Normal"}
                </strong>
              </span>
            </div>

            <Button
              size="sm"
              className="h-7 text-xs gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground font-medium shadow-xs transition-all active:scale-95"
              onClick={() => open(selectedShipment.id)}
            >
              <span>View Waybill Detail</span>
              <ArrowRightIcon className="h-3 w-3" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
