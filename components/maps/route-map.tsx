"use client"

import L from "leaflet"
import { Bike, Car, Flag, Truck, Warehouse } from "lucide-react"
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

interface LeafletTooltipWithInternals {
  _updatePosition?: () => void
  _source?: {
    _icon?: {
      _leaflet_pos?: unknown
    }
  }
}

// Safeguard against Leaflet 1.9.4 race condition where Tooltip._updatePosition
// accesses _leaflet_pos on a marker icon before position initialization or after unmount.
if (typeof window !== "undefined" && L && L.Tooltip) {
  const proto = L.Tooltip.prototype as unknown as LeafletTooltipWithInternals
  const origUpdate = proto._updatePosition
  if (typeof origUpdate === "function") {
    proto._updatePosition = function (this: LeafletTooltipWithInternals) {
      try {
        const source = this._source
        if (source && (!source._icon || !source._icon._leaflet_pos)) {
          return
        }
        origUpdate.call(this)
      } catch {
        // Suppress race-condition during React unmount / rerender
      }
    }
  }
}

export type Point = {
  label: string
  coordinates: [number, number]
  tone?: "default" | "high" | "medium" | "low"
  id?: string
  vehicleType?: string
  batchCount?: number
  driverId?: string | null
  shipmentIds?: string[]
}

export type HubMarker = {
  id: string
  name: string
  coordinates: [number, number]
  activeShipmentCount?: number
  isSelected?: boolean
}

export type DestinationStop = {
  seq: number
  label: string
  coordinates: [number, number]
  isDone?: boolean
}

export type DestinationPin = {
  coordinates: [number, number]
  label: string
  etaMin?: number
  distanceKm?: number
  stops?: DestinationStop[]
}

type RouteMapProps = {
  title?: string
  points: Point[]
  hubs?: HubMarker[]
  routeLine?: [number, number][]
  roadGeometry?: [number, number][]
  destinationPin?: DestinationPin | null
  className?: string
  focusPoint?: [number, number] | null
  onMarkerClick?: (id: string) => void
  onHubClick?: (hubId: string) => void
}

function markerClassName(tone?: Point["tone"]) {
  // Map risk level tone to distinct boundary and fill styling using centralized CSS variables.
  if (tone === "high") return {background: "var(--destructive)", border: "var(--card)", color: "var(--destructive-foreground)"}
  if (tone === "medium") return {background: "var(--warning)", border: "var(--card)", color: "var(--warning-foreground)"}
  if (tone === "low") return {background: "var(--success)", border: "var(--card)", color: "var(--success-foreground)"}
  return {background: "var(--foreground)", border: "var(--card)", color: "var(--background)"}
}

export function RouteMap({
  points,
  hubs,
  routeLine,
  roadGeometry,
  destinationPin,
  className,
  focusPoint,
  onMarkerClick,
  onHubClick,
}: RouteMapProps) {
  // Render interactive map with square hub nodes, courier telemetry, and active navigation corridors.
  const center = points[0]?.coordinates ?? ([106.8272, -6.1754] as [number, number])
  const extractedLine = points.map((point) => [point.coordinates[1], point.coordinates[0]] as [number, number])
  // Only render path if it contains actual street-following geometry (> 2 points), avoiding jarring straight lines.
  const activePath = roadGeometry && roadGeometry.length > 1
    ? roadGeometry
    : routeLine && routeLine.length > 2
    ? routeLine.map((coord) => [coord[1], coord[0]] as [number, number])
    : null

  const boundsCoords: [number, number][] = activePath && activePath.length > 1
    ? activePath
    : destinationPin
    ? [...extractedLine, [destinationPin.coordinates[1], destinationPin.coordinates[0]]]
    : extractedLine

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
          <FitRouteBounds coordinates={boundsCoords} focusPoint={focusPoint} />
          <MapResizeHandler />

          {/* Active Navigation Road Polyline (Uber and Locus style) */}
          {activePath && activePath.length > 1 ? (
            <>
              <Polyline
                positions={activePath}
                pathOptions={{ color: "var(--primary)", weight: 6, opacity: 0.3, lineCap: "round", lineJoin: "round" }}
              />
              <Polyline
                positions={activePath}
                pathOptions={{ color: "var(--primary)", weight: 3.5, opacity: 0.95, lineCap: "round", lineJoin: "round" }}
              />
            </>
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

          {/* Active Courier Destination Pin */}
          {destinationPin ? (
            <Marker
              key={`dest-${destinationPin.coordinates.join(",")}`}
              position={[destinationPin.coordinates[1], destinationPin.coordinates[0]]}
              icon={createDestinationIcon(destinationPin.etaMin)}
              zIndexOffset={1000}
            >
              <Tooltip
                direction="top"
                offset={[0, -16]}
                opacity={1}
                permanent={true}
                className="font-mono text-[11px] font-bold shadow-md"
              >
                Drop-off: {destinationPin.label} {destinationPin.etaMin ? `• ETA ${destinationPin.etaMin}m` : ""}
              </Tooltip>
            </Marker>
          ) : null}

          {/* Sequenced multi-drop tour stops (Locus style) */}
          {destinationPin?.stops?.map((stop) => (
            <Marker
              key={`stop-${stop.seq}`}
              position={[stop.coordinates[1], stop.coordinates[0]]}
              icon={createStopIcon(stop.isDone)}
              zIndexOffset={800}
            >
              <Tooltip direction="top" offset={[0, -12]} className="font-mono text-[10px]">
                Stop {stop.seq}: {stop.label} {stop.isDone ? "✓ Delivered" : "(Pending)"}
              </Tooltip>
            </Marker>
          ))}
        </MapContainer>
      </div>
    </div>
  )
}

function MapResizeHandler() {
  // Re-measure the map when a CSS layout change resizes the container.
  const map = useMap()
  useEffect(() => {
    const container = map.getContainer()
    let raf = 0
    const invalidate = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => map.invalidateSize())
    }
    invalidate()
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(invalidate) : null
    observer?.observe(container)
    return () => {
      cancelAnimationFrame(raf)
      observer?.disconnect()
    }
  }, [map])
  return null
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
    ? `<span style="position:absolute;top:-6px;right:-7px;min-width:16px;height:16px;line-height:16px;padding:0 3px;background:var(--foreground);color:var(--background);border:1.5px solid var(--card);border-radius:9999px;font-size:10px;font-weight:700;text-align:center;box-shadow:0 1px 3px rgba(0,0,0,.3)">${batchCount}</span>`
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
  const bg = isSelected ? "var(--primary)" : "var(--foreground)"
  const border = isSelected ? "var(--secondary)" : "var(--muted-foreground)"
  const glyph = renderToStaticMarkup(<Warehouse size={13} strokeWidth={2.4} color="currentColor" />)
  const ring = isSelected
    ? "box-shadow: 0 0 0 4px var(--secondary), 0 4px 14px rgba(0,0,0,.35);"
    : "box-shadow: 0 3px 8px rgba(0,0,0,.25);"
  const countBadge = count !== undefined && count > 0
    ? `<span style="position:absolute;top:-6px;right:-7px;min-width:16px;height:16px;line-height:16px;padding:0 3px;background:var(--primary);color:var(--primary-foreground);border:1.5px solid var(--card);border-radius:9999px;font-size:9px;font-weight:700;text-align:center">${count}</span>`
    : ""

  return L.divIcon({
    className: "",
    html: [
      `<div style="position:relative;width:28px;height:28px">`,
      `<div style="display:grid;place-items:center;width:28px;height:28px;border-radius:6px;border:2px solid ${border};background:${bg};color:var(--primary-foreground);${ring}">${glyph}</div>`,
      countBadge,
      `</div>`,
    ].join(""),
    iconAnchor: [14, 14],
    iconSize: [28, 28],
  })
}

function createDestinationIcon(etaMin?: number) {
  // Generate high-visibility terminal drop-off pin marker.
  const glyph = renderToStaticMarkup(<Flag size={12} strokeWidth={2.5} />)
  const etaBadge = etaMin
    ? `<span style="position:absolute;top:-8px;right:-10px;padding:0 4px;background:var(--success);color:var(--success-foreground);border:1.5px solid var(--card);border-radius:9999px;font-size:9px;font-weight:800;font-family:monospace;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.3)">${etaMin}m</span>`
    : ""
  return L.divIcon({
    className: "",
    html: `<div style="position:relative;width:26px;height:26px"><div style="display:grid;place-items:center;width:26px;height:26px;border-radius:9999px;border:2px solid var(--card);background:var(--success);color:var(--success-foreground);box-shadow:0 4px 12px rgba(16,185,129,0.4)">${glyph}</div>${etaBadge}</div>`,
    iconAnchor: [13, 13],
    iconSize: [26, 26],
  })
}

function createStopIcon(isDone?: boolean) {
  // Generate multi-drop checkpoint dot with completion styling.
  const bg = isDone ? "var(--success)" : "var(--primary)"
  const shadow = isDone ? "rgba(16,185,129,0.4)" : "rgba(0,71,186,0.4)"
  return L.divIcon({
    className: "",
    html: `<div style="width:12px;height:12px;border-radius:9999px;border:2px solid var(--card);background:${bg};box-shadow:0 2px 6px ${shadow}"></div>`,
    iconAnchor: [6, 6],
    iconSize: [12, 12],
  })
}
