"use client"

import { useState } from "react"

import { HubStrip } from "@/components/waybill/strips"
import { MetricStrip, PendingDecisions } from "@/components/waybill/metrics"
import { RiskQueue } from "@/components/waybill/queue"
import { RoomMap } from "@/components/waybill/room-map"
import { SituationCharts } from "@/components/waybill/charts"
import { useLiveStream } from "@/hooks/use-live-stream"

export default function ControlTowerPage() {
  // Control Tower owns hub filter state, queue and map derive from it locally.
  const [hubFilter, setHubFilter] = useState<string | null>(null)

  // Listen to live streaming SSE for real-time reactivity without browser refresh
  useLiveStream()

  return (
    <div className="@container/main flex flex-1 flex-col gap-5 p-4 lg:p-6 min-h-screen">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">Control Tower</h1>
        <p className="text-sm text-muted-foreground">
          Real-time dispatch telemetry, predictive risk monitoring, and automated fleet orchestration.
        </p>
      </div>

      {/* Hub Selection Strip */}
      <HubStrip hubFilter={hubFilter} onSelect={setHubFilter} />

      {/* Primary Landscape Operations Map */}
      <div className="w-full">
        <RoomMap hubFilter={hubFilter} onSelectHub={setHubFilter} />
      </div>

      {/* Telemetry Metrics & Pending Actions */}
      <div className="space-y-4">
        <MetricStrip />
        <PendingDecisions />
      </div>

      {/* Visual Analytics Distribution (Risk & Carbon) */}
      <SituationCharts />

      {/* High-density Shipment Telemetry & Risk Queue */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold tracking-tight text-foreground">Active Waybill Stream</h2>
          <span className="text-xs font-medium text-muted-foreground">Sorted by SLA Delay Risk</span>
        </div>
        <RiskQueue hubFilter={hubFilter} onClearHubFilter={() => setHubFilter(null)} />
      </div>
    </div>
  )
}
