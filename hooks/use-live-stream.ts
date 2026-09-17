"use client"

import { useEffect, useRef } from "react"
import { mutate } from "swr"
import { API_BASE } from "@/lib/api"

export type LiveStreamEvent = {
  event_type: string
  payload?: Record<string, unknown>
  waybill_id?: string
  timestamp?: string
}

export function useLiveStream(onEvent?: (event: LiveStreamEvent) => void) {
  // Listen to Server-Sent Events from core backend for instant UI updates without page refresh.
  const eventSourceRef = useRef<EventSource | null>(null)

  useEffect(() => {
    if (typeof window === "undefined") return

    const streamUrl = `${API_BASE}/system/stream`
    const es = new EventSource(streamUrl)
    eventSourceRef.current = es

    es.addEventListener("prediction.updated", (e) => {
      try {
        const parsed = JSON.parse(e.data)
        // Trigger non-blocking cache revalidation immediately across all subscribers
        mutate("/shipments/active?limit=50")
        mutate((key) => typeof key === "string" && key.startsWith("/analytics/carbon"))
        if (onEvent) {
          onEvent({ event_type: "prediction.updated", ...parsed })
        }
      } catch {
        // Safe json parse fallback
      }
    })

    es.addEventListener("alert.raised", (e) => {
      try {
        const parsed = JSON.parse(e.data)
        // Refresh alerts strip and shipments queue instantly
        mutate("/alerts/recent")
        mutate("/shipments/active?limit=50")
        mutate((key) => typeof key === "string" && key.startsWith("/analytics/carbon"))
        if (onEvent) {
          onEvent({ event_type: "alert.raised", ...parsed })
        }
      } catch {
        // Safe json parse fallback
      }
    })

    es.onerror = () => {
      // EventSource automatically reconnects on error
    }

    return () => {
      es.close()
      eventSourceRef.current = null
    }
  }, [onEvent])
}
