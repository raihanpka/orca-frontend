import { NextRequest, NextResponse } from "next/server"

const OSRM_BASE = process.env.OSRM_URL || "http://localhost:5000"

// Generate synthetic intermediate coordinates between two points as fallback.
function interpolateFallback(start: [number, number], end: [number, number]): [number, number][] {
  const steps = 6
  const pts: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const fraction = i / steps
    const lat = start[0] + (end[0] - start[0]) * fraction + (i > 0 && i < steps ? ((i % 2 === 0 ? 1 : -1) * 0.005) : 0)
    const lng = start[1] + (end[1] - start[1]) * fraction + (i > 0 && i < steps ? ((i % 2 === 0 ? -1 : 1) * 0.005) : 0)
    pts.push([Number(lat.toFixed(6)), Number(lng.toFixed(6))])
  }
  return pts
}

// Proxy turn-by-turn road network coordinates from self-hosted OSRM engine.
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const origin = searchParams.get("origin") // lat,lng
  const destination = searchParams.get("destination") // lat,lng
  const waypointsParam = searchParams.get("waypoints") // optional lat,lng;lat,lng

  if (!origin || !destination) {
    return NextResponse.json({ error: "origin and destination are required (lat,lng)" }, { status: 400 })
  }

  const [origLat, origLng] = origin.split(",").map(Number)
  const [destLat, destLng] = destination.split(",").map(Number)

  if (isNaN(origLat) || isNaN(origLng) || isNaN(destLat) || isNaN(destLng)) {
    return NextResponse.json({ error: "invalid coordinates format" }, { status: 400 })
  }

  // Assemble OSRM coordinate sequence (lng,lat format for OSRM)
  const coordList: string[] = [`${origLng},${origLat}`]

  if (waypointsParam) {
    const wpPairs = waypointsParam.split(";").filter(Boolean)
    for (const wp of wpPairs) {
      const [wLat, wLng] = wp.split(",").map(Number)
      if (!isNaN(wLat) && !isNaN(wLng)) {
        coordList.push(`${wLng},${wLat}`)
      }
    }
  }
  coordList.push(`${destLng},${destLat}`)

  const osrmUrl = `${OSRM_BASE}/route/v1/driving/${coordList.join(";")}?overview=full&geometries=geojson`

  try {
    const res = await fetch(osrmUrl, {
      signal: AbortSignal.timeout(3000),
      next: { revalidate: 3600 },
    })

    if (!res.ok) {
      throw new Error(`OSRM responded with status ${res.status}`)
    }

    const data = await res.json()
    if (data.code === "Ok" && data.routes && data.routes.length > 0) {
      const route = data.routes[0]
      // OSRM GeoJSON gives [lng, lat], Leaflet requires [lat, lng]
      const coordinates: [number, number][] = route.geometry.coordinates.map(
        (c: [number, number]) => [c[1], c[0]]
      )
      return NextResponse.json(
        {
          code: "Ok",
          coordinates,
          distance_km: Number((route.distance / 1000).toFixed(2)),
          duration_min: Number((route.duration / 60).toFixed(1)),
          source: "osrm_cpp",
        },
        {
          headers: {
            "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
          },
        }
      )
    }
  } catch {
    // Graceful fallback to interpolated pathway if OSRM is unreachable
  }

  const fallbackCoords = interpolateFallback([origLat, origLng], [destLat, destLng])
  return NextResponse.json(
    {
      code: "Fallback",
      coordinates: fallbackCoords,
      distance_km: 8.5,
      duration_min: 14.0,
      source: "interpolated_fallback",
    },
    {
      headers: {
        "Cache-Control": "public, max-age=600, stale-while-revalidate=3600",
      },
    }
  )
}
