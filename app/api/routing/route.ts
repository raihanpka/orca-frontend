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
  console.log("[Routing API] Debug ENV -> OSRM_BASE:", OSRM_BASE, "| process.env.OSRM_URL:", process.env.OSRM_URL)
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

  const altIndexParam = searchParams.get("alt_index")
  const altIndex = altIndexParam ? Math.max(0, parseInt(altIndexParam, 10)) : 0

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

  const osrmUrl = `${OSRM_BASE}/route/v1/driving/${coordList.join(";")}?overview=full&geometries=geojson&alternatives=true`

  try {
    const res = await fetch(osrmUrl, {
      signal: AbortSignal.timeout(3000),
      next: { revalidate: 3600 },
    })

    if (!res.ok) {
      console.error("[Routing API] OSRM Fetch NOT OK:", res.status, res.statusText, "URL:", osrmUrl);
    }
    if (res.ok) {
      const data = await res.json()
      if (data.code !== "Ok") {
        console.error("[Routing API] OSRM Fetch returned non-Ok code:", data.code, data.message);
      }
      if (data.code === "Ok" && data.routes && data.routes.length > 0) {
        const route = data.routes[altIndex] || data.routes[data.routes.length - 1] || data.routes[0]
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
    }
  } catch (error) {
    console.error("[Routing API] OSRM Fetch Error:", error, "URL:", osrmUrl);
    // If waypoints route failed, retry direct route on OSRM
  }

  // Fallback 1: Retry direct OSRM without intermediate waypoints
  if (coordList.length > 2) {
    try {
      const directUrl = `${OSRM_BASE}/route/v1/driving/${origLng},${origLat};${destLng},${destLat}?overview=full&geometries=geojson&alternatives=true`
      const directRes = await fetch(directUrl, { signal: AbortSignal.timeout(3000) })
      if (!directRes.ok) {
        console.error("[Routing API] OSRM Direct Fetch NOT OK:", directRes.status, directRes.statusText, "URL:", directUrl);
      }
      if (directRes.ok) {
        const directData = await directRes.json()
        if (directData.code === "Ok" && directData.routes && directData.routes.length > 0) {
          const route = directData.routes[altIndex] || directData.routes[directData.routes.length - 1] || directData.routes[0]
          const coordinates: [number, number][] = route.geometry.coordinates.map(
            (c: [number, number]) => [c[1], c[0]]
          )
          return NextResponse.json({
            code: "Ok",
            coordinates,
            distance_km: Number((route.distance / 1000).toFixed(2)),
            duration_min: Number((route.duration / 60).toFixed(1)),
            source: "osrm_cpp_direct",
          })
        }
      }
    } catch (error) {
      console.error("[Routing API] OSRM Direct Fetch Error:", error);
      // Fallback below
    }
  }

  // Fallback 2: Public OSRM mirror if self-hosted OSRM is unreachable (e.g. firewalled in cloud/Vercel)
  try {
    const mirrorUrl = `https://router.project-osrm.org/route/v1/driving/${coordList.join(";")}?overview=full&geometries=geojson&alternatives=true`
    const mirrorRes = await fetch(mirrorUrl, {
      signal: AbortSignal.timeout(4000),
      next: { revalidate: 3600 },
    })
    if (mirrorRes.ok) {
      const mirrorData = await mirrorRes.json()
      if (mirrorData.code === "Ok" && mirrorData.routes && mirrorData.routes.length > 0) {
        const route = mirrorData.routes[altIndex] || mirrorData.routes[mirrorData.routes.length - 1] || mirrorData.routes[0]
        const coordinates: [number, number][] = route.geometry.coordinates.map(
          (c: [number, number]) => [c[1], c[0]]
        )
        return NextResponse.json(
          {
            code: "Ok",
            coordinates,
            distance_km: Number((route.distance / 1000).toFixed(2)),
            duration_min: Number((route.duration / 60).toFixed(1)),
            source: "osrm_mirror",
          },
          {
            headers: {
              "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
            },
          }
        )
      }
    }
  } catch (error) {
    console.error("[Routing API] OSRM Mirror Fetch Error:", error);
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
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  )
}
