"use client"

import L from "leaflet"
import { Bike, Car, Truck, Warehouse } from "lucide-react"
import { useEffect } from "react"
import {
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
} from "react-leaflet"
import { renderToStaticMarkup } from "react-dom/server"

import { cn } from "@/lib/utils"

export type Point = {
  label: string
  coordinates: [number, number]
  tone?: "default" | "high" | "medium" | "low"
  id?: string
  vehicleType?: string
  batchCount?: number
}

export type HubMarker = {
  id: string
  name: string
  coordinates: [number, number]
  activeShipmentCount?: number
  isSelected?: boolean
}

type RouteMapProps = {
  title?: string
  points: Point[]
  hubs?: HubMarker[]
  routeLine?: [number, number][]
  className?: string
  focusPoint?: [number, number] | null
  onMarkerClick?: (id: string) => void
  onHubClick?: (hubId: string) => void
}

function markerClassName(tone?: Point["tone"]) {
  // Map risk level tone to distinct boundary and fill styling.
  if (tone === "high") return {background: "#dc2626", border: "#fecaca", color: "#fff"}
  if (tone === "medium") return {background: "#f59e0b", border: "#fde68a", color: "#fff"}
  if (tone === "low") return {background: "#059669", border: "#bbf7d0", color: "#fff"}
  return {background: "#171717", border: "#e5e5e5", color: "#fff"}
}

export function RouteMap({
  points,
  hubs,
  routeLine,
  className,
  focusPoint,
  onMarkerClick,
  onHubClick,
}: RouteMapProps) {
  // Render interactive map with square hub nodes and circular courier telemetry points.
  const center = points[0]?.coordinates ?? ([106.8272, -6.1754] as [number, number])
  const extractedLine = points.map((point) => [point.coordinates[1], point.coordinates[0]] as [number, number])
  const finalLine = routeLine ? routeLine.map(coord => [coord[1], coord[0]] as [number, number]) : null

  return (
    <div className={cn("flex flex-col overflow-hidden bg-card text-card-foreground shadow-xs", className)}>
      <div className="relative flex-1 min-h-0">
        <MapContainer
          center={[center[1], center[0]]}
          zoom={9}
          zoomControl
          scrollWheelZoom
          className="absolute inset-0 h-full w-full z-0"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitRouteBounds coordinates={finalLine || extractedLine} focusPoint={focusPoint} />
          {finalLine && finalLine.length > 1 ? (
            <Polyline positions={finalLine} pathOptions={{color: "#2563eb", weight: 3, opacity: 0.85}} />
          ) : null}

          {/* Square Hub Markers */}
          {hubs?.map((hub) => (
            <Marker
              key={hub.id}
              position={[hub.coordinates[1], hub.coordinates[0]]}
              icon={createHubIcon(hub.isSelected, hub.activeShipmentCount)}
              zIndexOffset={hub.isSelected ? 500 : 200}
              eventHandlers={onHubClick ? { click: () => onHubClick(hub.id) } : undefined}
            >
              <Tooltip
                direction="top"
                offset={[0, -16]}
                opacity={1}
                permanent={false}
                className="font-mono text-[11px] shadow-sm"
              >
                {hub.name} ({hub.activeShipmentCount ?? 0} active) • Click to filter
              </Tooltip>
            </Marker>
          ))}

          {/* Circular Courier Tokens */}
          {points.map((point, index) => {
            return (
              <Marker
                key={point.id ?? `${point.label}-${index}`}
                position={[point.coordinates[1], point.coordinates[0]]}
                icon={createMarkerIcon(point.vehicleType, point.tone, point.batchCount)}
                eventHandlers={point.id && onMarkerClick ? { click: () => onMarkerClick(point.id as string) } : undefined}
              >
                <Tooltip
                  direction="top"
                  offset={[0, -14]}
                  opacity={1}
                  permanent={false}
                  className="font-mono text-[11px] shadow-sm"
                >
                  {point.label}
                </Tooltip>
              </Marker>
            )
          })}
        </MapContainer>
      </div>
    </div>
  )
}

function FitRouteBounds({coordinates, focusPoint}: {coordinates: [number, number][], focusPoint?: [number, number] | null}) {
  const map = useMap()
  useEffect(() => {
    if (focusPoint) {
      map.flyTo([focusPoint[1], focusPoint[0]], 14, { duration: 1.5 })
      return
    }
    if (coordinates.length < 2) return
    map.fitBounds(L.latLngBounds(coordinates), {padding: [40, 40], maxZoom: 13, duration: 1.5})
  }, [coordinates, focusPoint, map])
  return null
}

function vehicleGlyph(vehicleType?: string) {
  // Bike for motorcycles and scooters, Car for vans and pickups, Truck for heavier transport.
  if (vehicleType === "scooter_electric" || vehicleType === "motorcycle_petrol") return <Bike size={13} strokeWidth={2.5} aria-hidden />
  if (vehicleType === "van_diesel" || vehicleType === "pickup_diesel") return <Car size={13} strokeWidth={2.5} aria-hidden />
  if (vehicleType) return <Truck size={13} strokeWidth={2.5} aria-hidden />
  return <span style={{ fontSize: 12, fontWeight: 700 }}>V</span>
}

function createMarkerIcon(vehicleType: string | undefined, tone?: Point["tone"], batchCount?: number) {
  const styles = markerClassName(tone)
  const glyph = renderToStaticMarkup(vehicleGlyph(vehicleType))
  const countBadge = batchCount && batchCount > 1
    ? `<span style="position:absolute;top:-6px;right:-7px;min-width:16px;height:16px;line-height:16px;padding:0 3px;background:#171717;color:#fff;border:1.5px solid #fff;border-radius:9999px;font-size:10px;font-weight:700;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.3)">${batchCount}</span>`
    : ""

  return L.divIcon({
    className: "",
    html: [
      `<div style="position:relative;width:26px;height:26px">`,
      `<div style="display:grid;place-items:center;width:26px;height:26px;border-radius:9999px;border:2px solid ${styles.border};background:${styles.background};color:${styles.color};box-shadow:0 4px 12px rgba(0,0,0,.22)">${glyph}</div>`,
      countBadge,
      `</div>`,
    ].join(""),
    iconAnchor: [13, 13],
    iconSize: [26, 26],
  })
}

function createHubIcon(isSelected?: boolean, count?: number) {
  // Generate square marker icon for fulfillment hubs.
  const bg = isSelected ? "#4f46e5" : "#0f172a"
  const border = isSelected ? "#a5b4fc" : "#64748b"
  const glyph = renderToStaticMarkup(<Warehouse size={13} strokeWidth={2.4} color="#ffffff" />)
  const ring = isSelected
    ? "box-shadow: 0 0 0 4px rgba(99, 102, 241, 0.4), 0 4px 14px rgba(0,0,0,.35);"
    : "box-shadow: 0 3px 8px rgba(0,0,0,.25);"
  const countBadge = count !== undefined && count > 0
    ? `<span style="position:absolute;top:-6px;right:-7px;min-width:16px;height:16px;line-height:16px;padding:0 3px;background:#4f46e5;color:#fff;border:1.5px solid #fff;border-radius:9999px;font-size:9px;font-weight:700;text-align:center">${count}</span>`
    : ""

  return L.divIcon({
    className: "",
    html: [
      `<div style="position:relative;width:28px;height:28px">`,
      `<div style="display:grid;place-items:center;width:28px;height:28px;border-radius:6px;border:2px solid ${border};background:${bg};color:#fff;${ring}">${glyph}</div>`,
      countBadge,
      `</div>`,
    ].join(""),
    iconAnchor: [14, 14],
    iconSize: [28, 28],
  })
}
