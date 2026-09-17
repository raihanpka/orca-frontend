"use client"

import { useState } from "react"

import { AlertStrip, HubStrip } from "@/components/waybill/strips"
import { MetricStrip, PendingDecisions } from "@/components/waybill/metrics"
import { RiskQueue } from "@/components/waybill/queue"
import { RoomMap } from "@/components/waybill/room-map"
import { useLiveStream } from "@/hooks/use-live-stream"

export default function SituationRoomPage() {
  // Room owns hub filter state, queue and map derive from it locally.
  const [hubFilter, setHubFilter] = useState<string | null>(null)
  const [dismissedAlertId, setDismissedAlertId] = useState<string | null>(null)

  // Listen to live streaming SSE for real-time reactivity without browser refresh
  useLiveStream()

  return (
    <div className="@container/main flex flex-1 flex-col gap-4 p-4 lg:p-6 min-h-screen">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">Situation Room</h1>
        <p className="text-sm text-muted-foreground">Critical orders, live map, hub filter.</p>
      </div>

      <AlertStrip dismissedId={dismissedAlertId} onDismissed={setDismissedAlertId} />

      <MetricStrip />

      <PendingDecisions />

      <HubStrip hubFilter={hubFilter} onSelect={setHubFilter} />

      <div className="grid gap-4 xl:grid-cols-2">
        <RiskQueue hubFilter={hubFilter} />
        <RoomMap hubFilter={hubFilter} />
      </div>
    </div>
  )
}
