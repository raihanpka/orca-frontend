"use client"

import { useEffect, useRef, useState } from "react"
import { mutate } from "swr"
import { API_BASE } from "@/lib/api"

export type LiveStreamEvent = {
  event_type: string
  payload?: Record<string, unknown>
  waybill_id?: string
  timestamp?: string
}

export type StreamConnectionStatus = "connecting" | "connected" | "reconnecting" | "offline"

export function useLiveStream(onEvent?: (event: LiveStreamEvent) => void) {
  // Listen to Server-Sent Events from core backend for instant UI updates without page refresh.
  const [status, setStatus] = useState<StreamConnectionStatus>("connecting")
  const eventSourceRef = useRef<EventSource | null>(null)

  useEffect(() => {
    if (typeof window === "undefined") return

    const streamUrl = `${API_BASE}/system/stream`
    const es = new EventSource(streamUrl)
    eventSourceRef.current = es

    es.onopen = () => {
      setStatus("connected")
    }

    es.addEventListener("connected", () => {
      setStatus("connected")
    })

    es.addEventListener("prediction.updated", (e) => {
      try {
        setStatus("connected")
        const parsed = JSON.parse(e.data)
        // Optimistic cache mutation to avoid network roundtrips
        mutate("/shipments/active?limit=50", (currentData: Record<string, unknown> | undefined) => {
          if (!currentData || !Array.isArray(currentData.shipments)) return currentData
          return {
            ...currentData,
            shipments: currentData.shipments.map((shipment: Record<string, unknown>) => {
              if (shipment.id === parsed.shipment_id || shipment.external_id === parsed.waybill_id) {
                return { ...shipment, delay_probability: parsed.delay_probability, sla_risk_score: parsed.sla_risk_score }
              }
              return shipment
            })
          }
        }, { revalidate: false })
        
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
        setStatus("connected")
        const parsed = JSON.parse(e.data)
        // Refresh alerts strip and shipments queue instantly
        mutate("/alerts/recent", (currentData: Record<string, unknown> | undefined) => {
          if (!currentData || !Array.isArray(currentData.alerts)) return currentData
          return { ...currentData, alerts: [parsed, ...currentData.alerts].slice(0, 50) }
        }, { revalidate: false })
        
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
      setStatus("reconnecting")
    }

    return () => {
      es.close()
      eventSourceRef.current = null
      setStatus("offline")
    }
  }, [onEvent])

  return { status, isConnected: status === "connected" }
}

