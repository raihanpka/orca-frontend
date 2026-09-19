"use client"

import { useEffect } from "react"
import L from "leaflet"
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet"
import { renderToStaticMarkup } from "react-dom/server"
import { Flag, MapPin, Navigation, Warehouse } from "lucide-react"

import { cn } from "@/lib/utils"

interface LeafletTooltipWithInternals {
  _updatePosition?: () => void
  _source?: {
    _icon?: {
      _leaflet_pos?: unknown
    }
  }
}

// Safeguard against Leaflet Tooltip _updatePosition accessing undefined _leaflet_pos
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
        // Suppress race condition
      }
    }
  }
}

export type SimulationRoutePoint = {
  label: string
  coordinates: [number, number]
  type: "origin" | "stop" | "destination"
}

interface SimulationMapProps {
  baselinePath: [number, number][]
  candidatePath: [number, number][]
  points: SimulationRoutePoint[]
  progressPct: number
  profileColor?: string
  className?: string
}

function createPinIcon(type: SimulationRoutePoint["type"], sequenceNumber: number, profileColor = "var(--primary)") {
  // Generate distinct marker glyph with small sequence number for multi-stop order.
  let glyph = <MapPin size={11} strokeWidth={2.5} />
  let bg = profileColor
  let border = "var(--card)"
  const isSquare = type === "origin"

  if (type === "origin") {
    glyph = <Warehouse size={11} strokeWidth={2.5} />
    bg = "var(--foreground)"
    border = "var(--border)"
  } else if (type === "destination") {
    glyph = <Flag size={11} strokeWidth={2.5} />
    bg = "var(--success)"
    border = "var(--secondary)"
  }

  const svgStr = renderToStaticMarkup(glyph)
  const borderRadius = isSquare ? "6px" : "9999px"
  const numberBadge = `<span style="position:absolute;top:-6px;right:-7px;min-width:16px;height:16px;line-height:14px;padding:0 3px;background:var(--foreground);color:var(--background);border:1.5px solid var(--card);border-radius:9999px;font-size:9px;font-weight:800;text-align:center;box-shadow:0 1px 4px rgba(0,0,0,.35)">${sequenceNumber}</span>`

  return L.divIcon({
    className: "",
    html: `<div style="position:relative;width:24px;height:24px"><div style="display:grid;place-items:center;width:24px;height:24px;border-radius:${borderRadius};border:2px solid ${border};background:${bg};color:var(--primary-foreground);box-shadow:0 3px 8px rgba(0,0,0,.3)">${svgStr}</div>${numberBadge}</div>`,
    iconAnchor: [12, 12],
    iconSize: [24, 24],
  })
}

function createVehicleIcon(color = "var(--primary)") {
  // Generate vehicle token displaying simulated live position.
  const glyph = renderToStaticMarkup(<Navigation size={13} strokeWidth={2.5} className="rotate-45" />)
  return L.divIcon({
    className: "",
    html: `<div style="display:grid;place-items:center;width:28px;height:28px;border-radius:9999px;border:2px solid var(--card);background:${color};color:var(--primary-foreground);box-shadow:0 4px 12px rgba(0,0,0,.35);animation:pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite">${glyph}</div>`,
    iconAnchor: [14, 14],
    iconSize: [28, 28],
  })
}

function InterpolateVehicle({
  path,
  progressPct,
  color,
}: {
  path: [number, number][]
  progressPct: number
  color?: string
}) {
  // Render animated moving marker along polyline points.
  if (path.length < 2) return null

  const totalSegments = path.length - 1
  const targetFloat = (progressPct / 100) * totalSegments
  const index = Math.min(Math.floor(targetFloat), totalSegments - 1)
  const frac = targetFloat - index

  const p1 = path[index]
  const p2 = path[index + 1]

  const currentLat = p1[0] + (p2[0] - p1[0]) * frac
  const currentLng = p1[1] + (p2[1] - p1[1]) * frac

  return (
    <Marker
      position={[currentLat, currentLng]}
      icon={createVehicleIcon(color)}
      zIndexOffset={1000}
    >
      <Tooltip direction="top" offset={[0, -14]} permanent className="font-mono text-[10px]">
        {progressPct >= 100 ? "Destination Reached" : `Simulated Dispatch (${progressPct}%)`}
      </Tooltip>
    </Marker>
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

function FitMapBounds({ coordinates }: { coordinates: [number, number][] }) {
  // Adjust viewport bounding box to encompass all route coordinates.
  const map = useMap()
  useEffect(() => {
    if (coordinates.length < 2) return
    map.fitBounds(L.latLngBounds(coordinates), { padding: [35, 35], maxZoom: 14, duration: 1.0 })
  }, [coordinates, map])
  return null
}

export function SimulationMap({
  baselinePath,
  candidatePath,
  points,
  progressPct,
  profileColor = "var(--primary)",
  className,
}: SimulationMapProps) {
  // Render interactive Leaflet map comparing baseline vs candidate routes.
  const allCoords = [...baselinePath, ...candidatePath]
  const center = candidatePath[0] ?? ([-6.2088, 106.8456] as [number, number])

  return (
    <div className={cn("relative h-full w-full overflow-hidden rounded-xl border bg-card", className)}>
      <MapContainer
        center={center}
        zoom={11}
        zoomControl
        scrollWheelZoom
        className="h-full w-full z-0"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <FitMapBounds coordinates={allCoords.length > 0 ? allCoords : candidatePath} />
        <MapResizeHandler />

        {/* Baseline Path in dashed red/slate */}
        {baselinePath.length > 1 ? (
          <Polyline
            positions={baselinePath}
            pathOptions={{
              color: "var(--destructive)",
              weight: 3.5,
              opacity: 0.7,
              dashArray: "6, 8",
            }}
          />
        ) : null}

        {/* Candidate Optimized Route in colored solid */}
        {candidatePath.length > 1 ? (
          <Polyline
            positions={candidatePath}
            pathOptions={{
              color: profileColor,
              weight: 4.5,
              opacity: 0.9,
            }}
          />
        ) : null}

        {/* Checkpoint Markers with sequential priority numbers */}
        {points.map((pt, idx) => (
          <Marker
            key={`${pt.label}-${idx}`}
            position={pt.coordinates}
            icon={createPinIcon(pt.type, idx + 1, profileColor)}
          >
            <Tooltip direction="top" offset={[0, -12]} className="font-mono text-[10px]">
              Stop {idx + 1}: {pt.label}
            </Tooltip>
          </Marker>
        ))}

        {/* Animated Simulated Courier */}
        <InterpolateVehicle
          path={candidatePath}
          progressPct={progressPct}
          color={profileColor}
        />
      </MapContainer>
    </div>
  )
}
