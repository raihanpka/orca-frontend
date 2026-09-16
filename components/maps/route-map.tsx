"use client"

import L from "leaflet"
import { Bike, Car, Truck } from "lucide-react"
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
}

type RouteMapProps = {
  title?: string
  points: Point[]
  routeLine?: [number, number][]
  className?: string
  onMarkerClick?: (id: string) => void
}

function markerClassName(tone?: Point["tone"]) {
  if (tone === "high") return {background: "#dc2626", border: "#fecaca", color: "#fff"}
  if (tone === "medium") return {background: "#f59e0b", border: "#fde68a", color: "#fff"}
  if (tone === "low") return {background: "#059669", border: "#bbf7d0", color: "#fff"}
  return {background: "#171717", border: "#e5e5e5", color: "#fff"}
}

export function RouteMap({points, routeLine, className, focusPoint, onMarkerClick}: RouteMapProps & {focusPoint?: [number, number] | null}) {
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
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitRouteBounds coordinates={finalLine || extractedLine} focusPoint={focusPoint} />
          {finalLine && finalLine.length > 1 ? (
            <Polyline positions={finalLine} pathOptions={{color: "#171717", weight: 4, opacity: 0.9}} />
          ) : null}
          {points.map((point, index) => (
            <Marker
              key={point.id ?? `${point.label}-${index}`}
              position={[point.coordinates[1], point.coordinates[0]]}
              icon={createMarkerIcon(point.vehicleType, point.tone)}
              eventHandlers={point.id && onMarkerClick ? { click: () => onMarkerClick(point.id as string) } : undefined}
            >
              {index < 50 ? (
                <Tooltip direction="top" offset={[0, -12]} opacity={1} permanent>
                  {point.label}
                </Tooltip>
              ) : null}
            </Marker>
          ))}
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
  // Bike for scooter, Car for van, Truck for trucks, per design spec.
  if (vehicleType === "scooter_electric") return <Bike size={13} strokeWidth={2.5} aria-hidden />
  if (vehicleType === "van_diesel") return <Car size={13} strokeWidth={2.5} aria-hidden />
  if (vehicleType) return <Truck size={13} strokeWidth={2.5} aria-hidden />
  return <span style={{ fontSize: 12, fontWeight: 700 }}>V</span>
}

function createMarkerIcon(vehicleType: string | undefined, tone?: Point["tone"]) {
  const styles = markerClassName(tone)
  const glyph = renderToStaticMarkup(vehicleGlyph(vehicleType))
  return L.divIcon({
    className: "",
    html: [
      "<div",
      ` style="display:grid;place-items:center;width:24px;height:24px;border-radius:9999px;border:2px solid ${styles.border};background:${styles.background};color:${styles.color};box-shadow:0 4px 12px rgba(0,0,0,.18)"`,
      `>${glyph}</div>`,
    ].join(""),
    iconAnchor: [12, 12],
    iconSize: [24, 24],
  })
}
