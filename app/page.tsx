"use client"

import { Suspense, useCallback, useEffect, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import useSWR from "swr"
import { XIcon } from "lucide-react"

import { HubStrip } from "@/components/waybill/strips"
import { MetricStrip, PendingDecisions } from "@/components/waybill/metrics"
import { RiskQueue } from "@/components/waybill/queue"
import { RoomMap } from "@/components/waybill/room-map"
import { SituationCharts } from "@/components/waybill/charts"
import { Badge } from "@/components/ui/badge"
import { useLiveStream } from "@/hooks/use-live-stream"
import { useWaybill } from "@/store/waybill"
import { apiFetch, type ActiveShipmentsResponse, type HubMetric } from "@/lib/api"
import { formatHubName } from "@/lib/utils"

function ControlTowerContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const waybillParam = searchParams.get("waybill")
  const urlHub = searchParams.get("hub")
  const [hubFilter, setHubFilter] = useState<string | null>(urlHub)
  const openDrawer = useWaybill((s) => s.open)

  // Keep hubFilter in sync with URL search params (e.g. initial load or back/forward navigation)
  useEffect(() => {
    setHubFilter(urlHub)
  }, [urlHub])

  const { data: hubData } = useSWR<{ hubs: HubMetric[] }>(
    "/analytics/hubs",
    apiFetch,
    { refreshInterval: 15000, revalidateOnFocus: false, dedupingInterval: 10000 }
  )
  const { data: queue, isLoading: isQueueLoading } = useSWR<ActiveShipmentsResponse>(
    "/shipments/active?limit=50",
    apiFetch,
    { refreshInterval: 15000, revalidateOnFocus: false, dedupingInterval: 10000 }
  )

  const activeHub = hubData?.hubs?.find((h) => h.hub_id === hubFilter)
  const hubNameDisplay = activeHub?.hub_name ? formatHubName(activeHub.hub_name) : (hubFilter ? formatHubName(hubFilter) : null)

  const allShipments = queue?.shipments ?? []
  const activeCount = allShipments.length
  const highRiskAlerts = allShipments.filter(
    (a) => (a.delay_probability ?? 0) >= 0.70 || (a.sla_risk_score ?? 0) >= 70
  ).length

  // Dynamically update document title with alert count prefixed with brand
  useEffect(() => {
    if (highRiskAlerts > 0) {
      document.title = `ORCA | Control Tower (${highRiskAlerts} Alerts)`
    } else {
      document.title = "ORCA | Control Tower"
    }
  }, [highRiskAlerts])

  // Synchronize drawer opening with waybill URL query param.
  useEffect(() => {
    if (waybillParam) {
      openDrawer(waybillParam)
    }
  }, [waybillParam, openDrawer])

  const handleSelectHub = useCallback(
    (hubId: string | null) => {
      setHubFilter(hubId) // Instant UI feedback without delay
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
  const { status: sseStatus, isConnected: sseConnected } = useLiveStream()

  return (
    <div className="@container/main flex flex-1 flex-col gap-5 p-4 lg:p-6 min-h-screen">
      {/* Header */}
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex flex-wrap items-center gap-1.5">
            <span>Control Tower</span>
            {hubNameDisplay && (
              <span className="text-muted-foreground font-normal text-xl sm:text-2xl">
                - {hubNameDisplay}
              </span>
            )}
          </h1>
          <Badge variant="outline" className="text-xs font-normal text-muted-foreground border-border/80 bg-muted/40">
            <span className="h-2 w-2 rounded-full bg-emerald-500 mr-1.5 animate-pulse" />
            Live • {isQueueLoading && !queue ? "..." : `${activeCount} Active Fleets`}
          </Badge>
          {sseConnected ? (
            <Badge variant="outline" className="text-xs font-medium border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 gap-1.5 py-0.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              SSE Active (Low Latency)
            </Badge>
          ) : (
            <Badge variant="outline" className="text-xs font-medium border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 gap-1.5 py-0.5">
              <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse mr-1" />
              {sseStatus === "reconnecting" ? "SSE Reconnecting..." : "SSE Connecting..."}
            </Badge>
          )}
          {hubFilter && (
            <button
              type="button"
              onClick={() => handleSelectHub(null)}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-medium text-destructive bg-destructive/10 hover:bg-destructive/20 border border-destructive/20 rounded-full transition-all active:scale-95"
              title="Clear Hub Filter"
            >
              <span>Clear filter</span>
              <XIcon className="h-3 w-3" />
            </button>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          {hubNameDisplay
            ? `Localized dispatch telemetry, predictive risk monitoring, and fleet orchestration for ${hubNameDisplay}.`
            : "Real-time dispatch telemetry, predictive risk monitoring, and automated fleet orchestration."}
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
