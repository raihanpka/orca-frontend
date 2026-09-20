"use client"

import React, { useState } from "react"
import useSWR, { mutate } from "swr"
import {
  Settings2Icon,
  RefreshCwIcon,
  ServerIcon,
  GlobeIcon,
  ActivityIcon,
  SlidersIcon,
  CheckCircle2Icon,
  AlertTriangleIcon,
  LeafIcon,
  LayersIcon,
  ShieldCheckIcon,
  ZapIcon,
} from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { apiFetch, type SystemConfig } from "@/lib/api"

export function SettingsDialog({ children }: { children: React.ReactElement }) {
  // Runtime control tower: engine, traffic, risk amplifier, threshold.
  const { data, error, isLoading } = useSWR<SystemConfig>(
    "/system/config",
    apiFetch,
    { revalidateOnFocus: false, dedupingInterval: 15000 }
  )
  const [overrideEngine, setOverrideEngine] = useState<string | null>(null)
  const [overrideTraffic, setOverrideTraffic] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const engine = overrideEngine ?? data?.routing_engine ?? "osrm"
  const traffic = overrideTraffic ?? (data?.traffic_multiplier !== undefined ? data.traffic_multiplier.toFixed(2) : "1.25")

  // Updates routing engine and traffic multiplier overrides in Redis spine.
  async function save() {
    setSaving(true)
    setSaveError(null)
    try {
      await apiFetch("/system/config", {
        method: "PATCH",
        body: JSON.stringify({
          routing_engine: engine,
          traffic_multiplier: Number(traffic),
        }),
      })
      await mutate("/system/config")
      setOverrideEngine(null)
      setOverrideTraffic(null)
      toast.success("Runtime configuration saved", {
        description: `Active engine: ${engine.toUpperCase()} • Traffic multiplier: ${Number(traffic).toFixed(2)}x`,
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Save failed"
      setSaveError(msg)
      toast.error("Failed to update runtime config", { description: msg })
    } finally {
      setSaving(false)
    }
  }

  const numTraffic = Number(traffic) || 1.25
  const trafficStatus =
    numTraffic <= 1.05
      ? { label: "Free Flow", badgeClass: "text-success border-success/30 bg-success/10" }
      : numTraffic <= 1.35
      ? { label: "Normal Flow", badgeClass: "text-primary border-primary/30 bg-primary/10" }
      : numTraffic <= 1.75
      ? { label: "Peak Congestion", badgeClass: "text-warning border-warning/30 bg-warning/10" }
      : { label: "Gridlock Alert", badgeClass: "text-destructive border-destructive/30 bg-destructive/10" }

  const trafficPresets = [
    { label: "1.00x Free", value: "1.00" },
    { label: "1.25x Normal", value: "1.25" },
    { label: "1.50x Peak", value: "1.50" },
    { label: "2.00x Gridlock", value: "2.00" },
  ]

  const engineOptions = [
    {
      id: "osrm",
      name: "OSRM Engine",
      badge: "Primary C++",
      endpoint: data?.osrm_url ?? "http://osrm:5000",
      description: "Local high-throughput OSRM contraction hierarchies engine.",
      icon: ServerIcon,
      isHealthy: data?.engine_health?.healthy ?? true,
    },
    {
      id: "stadia",
      name: "Stadia Maps",
      badge: "Cloud Edge",
      endpoint: "https://api.stadiamaps.com",
      description: "Cloud-hosted Valhalla engine for resilient network failover.",
      icon: GlobeIcon,
      isHealthy: true,
    },
  ]

  return (
    <Dialog>
      <DialogTrigger render={children as React.ReactElement} />
      <DialogContent className="sm:max-w-4xl max-w-[95vw] max-h-[92vh] overflow-y-auto p-5 gap-4">
        <DialogHeader className="pb-3 border-b">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20">
                <Settings2Icon className="h-4 w-4" />
              </span>
              <div>
                <DialogTitle className="text-base font-bold text-foreground">
                  Runtime Control Tower Settings
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Live operational overrides. Changes propagate immediately across fleet workers via Redis Streams.
                </DialogDescription>
              </div>
            </div>
            <Badge variant="outline" className="hidden sm:inline-flex text-[10px] font-mono font-semibold bg-success/10 text-success border-success/30">
              <span className="h-1.5 w-1.5 rounded-full bg-success mr-1 animate-pulse" />
              Redis Spine Online
            </Badge>
          </div>
        </DialogHeader>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 py-4" aria-busy="true" aria-label="Loading config">
            <div className="h-64 bg-muted animate-pulse rounded-xl" />
            <div className="h-64 bg-muted animate-pulse rounded-xl" />
          </div>
        ) : error || !data ? (
          <div role="status" className="text-center py-10">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive mb-3">
              <AlertTriangleIcon className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-foreground">Runtime Configuration Unavailable</p>
            <p className="mt-1 text-xs text-muted-foreground">Unable to fetch system overrides. Verify gateway connectivity.</p>
            <Button className="mt-4 text-xs h-8" size="sm" onClick={() => mutate("/system/config")}>
              <RefreshCwIcon className="mr-1.5 h-3.5 w-3.5" /> Retry Connection
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-1">
            {/* Left Column: Live System Telemetry */}
            <div className="md:col-span-5 flex flex-col gap-3">
              <div className="flex items-center justify-between pb-1 border-b">
                <div className="flex items-center gap-1.5">
                  <ActivityIcon className="h-3.5 w-3.5 text-primary" />
                  <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Live System Telemetry
                  </span>
                </div>
                <span className="text-[10px] font-mono text-muted-foreground">In Sync</span>
              </div>

              {/* Primary Engine Status Card */}
              <div className="rounded-xl border bg-card p-3 shadow-2xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <ServerIcon className="h-3.5 w-3.5 text-muted-foreground" />
                    Routing Core
                  </span>
                  <Badge variant="outline" className={`text-[10px] font-mono font-medium ${data.engine_health?.healthy ? "bg-success/10 text-success border-success/30" : "bg-destructive/10 text-destructive border-destructive/30"}`}>
                    <span className={`h-1.5 w-1.5 rounded-full mr-1 ${data.engine_health?.healthy ? "bg-success" : "bg-destructive"}`} />
                    {data.engine_health?.healthy ? "Healthy (200 OK)" : "Degraded"}
                  </Badge>
                </div>
                <div className="flex items-baseline justify-between">
                  <div className="font-mono text-sm font-bold text-foreground uppercase">
                    {data.routing_engine}
                  </div>
                  <code className="text-[10px] font-mono text-muted-foreground truncate max-w-[160px] bg-muted/50 px-1 py-0.5 rounded border">
                    {data.routing_engine === "stadia" ? (data.engine_health?.url || "https://api.stadiamaps.com") : data.osrm_url}
                  </code>
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug">
                  {data.routing_engine === "stadia"
                    ? "Cloud Valhalla routing engine providing global road network calculations."
                    : "Contraction hierarchies graph serving real-time OSRM matrix calculations."}
                </p>
              </div>

              {/* Telemetry Metrics 2x2 Grid */}
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border bg-muted/30 p-2.5 space-y-1">
                  <span className="text-[10px] uppercase font-semibold text-muted-foreground flex items-center gap-1">
                    <ZapIcon className="h-3 w-3 text-warning" />
                    Active Traffic
                  </span>
                  <div className="font-mono text-base font-bold text-foreground">
                    {data.traffic_multiplier.toFixed(2)}x
                  </div>
                  <span className="text-[10px] text-muted-foreground block">
                    ETA multiplier
                  </span>
                </div>

                <div className="rounded-xl border bg-muted/30 p-2.5 space-y-1">
                  <span className="text-[10px] uppercase font-semibold text-muted-foreground flex items-center gap-1">
                    <ShieldCheckIcon className="h-3 w-3 text-primary" />
                    Alert Threshold
                  </span>
                  <div className="font-mono text-base font-bold text-foreground">
                    {data.alert_risk_threshold.toFixed(0)}%
                  </div>
                  <span className="text-[10px] text-muted-foreground block">
                    Risk paging trigger
                  </span>
                </div>

                <div className="rounded-xl border bg-muted/30 p-2.5 space-y-1">
                  <span className="text-[10px] uppercase font-semibold text-muted-foreground flex items-center gap-1">
                    <LeafIcon className="h-3 w-3 text-success" />
                    GLEC Carbon
                  </span>
                  <div className="font-mono text-base font-bold text-foreground uppercase">
                    {data.glec_version ?? "v3.0"}
                  </div>
                  <span className="text-[10px] text-muted-foreground block truncate">
                    {data.emission_factors?.length ?? 5} vehicle classes
                  </span>
                </div>

                <div className="rounded-xl border bg-muted/30 p-2.5 space-y-1">
                  <span className="text-[10px] uppercase font-semibold text-muted-foreground flex items-center gap-1">
                    <LayersIcon className="h-3 w-3 text-muted-foreground" />
                    UI Capabilities
                  </span>
                  <div className="font-mono text-base font-bold text-foreground">
                    {data.ui_flags ? Object.keys(data.ui_flags).length : 2} Active
                  </div>
                  <span className="text-[10px] text-muted-foreground block truncate">
                    Copilot, Atlas
                  </span>
                </div>
              </div>
            </div>

            {/* Right Column: Runtime Overrides & Tuning */}
            <div className="md:col-span-7 flex flex-col gap-3.5 md:border-l md:pl-5">
              <div className="flex items-center justify-between pb-1 border-b">
                <div className="flex items-center gap-1.5">
                  <SlidersIcon className="h-3.5 w-3.5 text-primary" />
                  <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                    Live Dispatch Overrides
                  </span>
                </div>
                <span className="text-[10px] text-muted-foreground">Redis Overrides</span>
              </div>

              {/* Engine Selector */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-foreground block">
                  Select Routing Core
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {engineOptions.map((opt) => {
                    const isSelected = engine === opt.id
                    const IconComponent = opt.icon
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setOverrideEngine(opt.id)}
                        className={`text-left rounded-xl border p-3 transition-all relative ${
                          isSelected
                            ? "border-primary bg-primary/5 ring-2 ring-primary/20 shadow-2xs"
                            : "border-border bg-card hover:bg-muted/40"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5 mb-1.5">
                          <div className="flex items-center gap-1.5">
                            <IconComponent className={`h-4 w-4 ${isSelected ? "text-primary" : "text-muted-foreground"}`} />
                            <span className="text-xs font-bold text-foreground">{opt.name}</span>
                          </div>
                          <Badge variant="outline" className={`text-[9px] font-mono ${isSelected ? "border-primary/40 text-primary bg-primary/10" : "text-muted-foreground"}`}>
                            {opt.badge}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground leading-snug line-clamp-2">
                          {opt.description}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Traffic Multiplier Tuning */}
              <div className="space-y-2.5 rounded-xl border bg-muted/20 p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label htmlFor="traffic-slider" className="text-xs font-semibold text-foreground block">
                      Traffic Congestion Multiplier
                    </label>
                    <span className="text-[11px] text-muted-foreground">
                      Scales physical leg ETAs across all couriers
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className={`text-[10px] font-semibold ${trafficStatus.badgeClass}`}>
                      {trafficStatus.label}
                    </Badge>
                    <span className="font-mono text-sm font-bold text-foreground bg-background px-2 py-0.5 rounded border shadow-2xs">
                      {numTraffic.toFixed(2)}x
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 pt-1">
                  <input
                    id="traffic-slider"
                    type="range"
                    min="1.00"
                    max="2.50"
                    step="0.05"
                    value={traffic}
                    onChange={(e) => setOverrideTraffic(e.target.value)}
                    className="w-full accent-primary h-2 bg-muted rounded-lg cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] font-mono text-muted-foreground">
                    <span>1.00x (Free)</span>
                    <span>1.50x (Rush)</span>
                    <span>2.00x (Peak)</span>
                    <span>2.50x (Gridlock)</span>
                  </div>
                </div>

                {/* Quick Presets */}
                <div className="flex items-center gap-1.5 pt-1 overflow-x-auto">
                  {trafficPresets.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => setOverrideTraffic(preset.value)}
                      className={`px-2 py-1 rounded-md text-[11px] font-mono font-medium border transition-colors ${
                        numTraffic.toFixed(2) === preset.value
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {saveError ? (
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-2.5 text-xs text-destructive flex items-center gap-2">
                  <AlertTriangleIcon className="h-4 w-4 shrink-0" />
                  <span>{saveError}</span>
                </div>
              ) : null}

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-2 border-t mt-auto">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs gap-1.5"
                  onClick={() => {
                    setOverrideEngine(null)
                    setOverrideTraffic(null)
                    void mutate("/system/config")
                  }}
                >
                  <RefreshCwIcon className="h-3.5 w-3.5" /> Refresh Telemetry
                </Button>

                <Button
                  size="sm"
                  className="h-8 text-xs gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground font-medium transition-all active:scale-95"
                  disabled={saving}
                  onClick={save}
                >
                  {saving ? (
                    <>
                      <RefreshCwIcon className="h-3.5 w-3.5 animate-spin" /> Saving Overrides...
                    </>
                  ) : (
                    <>
                      <CheckCircle2Icon className="h-3.5 w-3.5" /> Save Runtime Overrides
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
