"use client"

import { Suspense, useCallback, useEffect } from "react"
import { useRouter, useSearchParams } from "next/navigation"

import { HubStrip } from "@/components/waybill/strips"
import { MetricStrip, PendingDecisions } from "@/components/waybill/metrics"
import { RiskQueue } from "@/components/waybill/queue"
import { RoomMap } from "@/components/waybill/room-map"
import { SituationCharts } from "@/components/waybill/charts"
import { useLiveStream } from "@/hooks/use-live-stream"
import { useWaybill } from "@/store/waybill"

function ControlTowerContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const waybillParam = searchParams.get("waybill")
  const hubFilter = searchParams.get("hub")
  const openDrawer = useWaybill((s) => s.open)

  // Synchronize drawer opening with waybill URL query param.
  useEffect(() => {
    if (waybillParam) {
      openDrawer(waybillParam)
    }
  }, [waybillParam, openDrawer])

  const handleSelectHub = useCallback(
    (hubId: string | null) => {
      const params = new URLSearchParams(searchParams.toString())
      if (hubId) {
        params.set("hub", hubId)
      } else {
        params.delete("hub")
      }
      const newUrl = params.toString() ? `/?${params.toString()}` : "/"
      router.replace(newUrl, { scroll: false })
    },
    [router, searchParams]
  )

  // Listen to live streaming SSE for real-time reactivity without browser refresh.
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
      <HubStrip hubFilter={hubFilter} onSelect={handleSelectHub} />

      {/* Primary Landscape Operations Map */}
      <div className="w-full">
        <RoomMap hubFilter={hubFilter} onSelectHub={handleSelectHub} />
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
        <RiskQueue hubFilter={hubFilter} onClearHubFilter={() => handleSelectHub(null)} />
      </div>
    </div>
  )
}

export default function ControlTowerPage() {
  return (
    <Suspense fallback={<div className="flex-1 p-6 animate-pulse bg-muted/20 min-h-screen" />}>
      <ControlTowerContent />
    </Suspense>
  )
}
