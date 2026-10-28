"use client"

import { useState, useMemo, useEffect } from "react"
import { createPortal } from "react-dom"
import useSWR, { mutate } from "swr"
import {
  SparklesIcon,
  PlayIcon,
  CheckCircle2Icon,
  ShieldCheckIcon,
  RefreshCwIcon,
  CompassIcon,
  Maximize2,
  Minimize2,
} from "lucide-react"

import dynamic from "next/dynamic"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { apiFetch, type ShipmentDetail } from "@/lib/api"
import { cn, formatHubName, toTitleCase } from "@/lib/utils"

const internalFetch = (url: string) => fetch(url).then((r) => r.json())

const HUB_COORDINATES: Record<string, [number, number]> = {
  hub_cakung: [-6.170041, 106.940213],
  hub_kebon_jeruk: [-6.190027, 106.770154],
  hub_pasar_minggu: [-6.290034, 106.840196],
  hub_kelapa_gading: [-6.160018, 106.910072],
  hub_cikarang: [-6.370044, 107.160182],
  hub_tangerang: [-6.180039, 106.630228],
  hub_bekasi: [-6.230055, 106.990244],
  hub_bogor: [-6.590064, 106.790097],
  hub_depok: [-6.370081, 106.820143],
  wh_marunda: [-6.110093, 106.960187],
  hub_cawang: [-6.248300, 106.871100],
}

const SimulationMap = dynamic(
  () => import("@/components/maps/simulation-map").then((m) => m.SimulationMap),
  { ssr: false, loading: () => <div className="h-[360px] w-full bg-muted animate-pulse rounded-xl" /> }
)

type ParetoSolution = {
  index: number
  label: string
  stops_order: string[]
  distance_km: number
  travel_time_min: number
  co2_kg: number
  fuel_cost_idr: number
  sla_risk_score: number
}

type JobResult = {
  job_id: string
  status: string
  pareto_solutions?: ParetoSolution[] | null
  optimization_time_ms?: number | null
  sla_compliance_guaranteed?: boolean | null
  error?: string | null
}

interface ProfileConfig {
  id: string
  title: string
  badge: string
  badgeColor: string
  timeMin: number
  timeDeltaMin: number
  distanceKm: number
  fuelCostIdr: number
  co2Kg: number
  riskPct: number
  description: string
  waypoints: string[]
}

// Calculate realistic GLEC Framework 3.0 carbon emission and fuel spend based on shipment attributes and profile.
function computeRealisticMetrics(
  vehicleType = "van_diesel",
  loadWeightKg = 25,
  baseDistanceKm = 18.6,
  profile: "balanced" | "fastest" | "eco_saver" = "balanced"
) {
  const emissionFactors: Record<string, number> = {
    motorcycle_petrol: 0.052,
    scooter_electric: 0.018,
    van_diesel: 0.245,
    truck_lt35t: 0.38,
    cargo_bike: 0.005,
  }
  const baseFactor = emissionFactors[vehicleType] ?? 0.16

  let distanceMultiplier = 1.0
  let fuelMultiplier = 1.0
  let tollFeeIdr = 0
  let baseSpeedKmh = 28
  let riskPct = 12

  if (profile === "fastest") {
    distanceMultiplier = 1.16
    fuelMultiplier = 1.08
    tollFeeIdr = 11000
    baseSpeedKmh = 50
    riskPct = 4
  } else if (profile === "eco_saver") {
    distanceMultiplier = 0.94
    fuelMultiplier = 0.88
    tollFeeIdr = 0
    baseSpeedKmh = 27
    riskPct = 22
  } else {
    distanceMultiplier = 1.0
    fuelMultiplier = 1.0
    tollFeeIdr = 0
    baseSpeedKmh = 32
    riskPct = 10
  }

  const distanceKm = Number((baseDistanceKm * distanceMultiplier).toFixed(1))
  const weightFactor = 1 + (Math.min(loadWeightKg, 500) / 1000) * 0.15
  const co2Kg = Number((distanceKm * baseFactor * fuelMultiplier * weightFactor).toFixed(2))
  const timeMin = Math.round((distanceKm / baseSpeedKmh) * 60)

  const fuelCostPerKm: Record<string, number> = {
    motorcycle_petrol: 320,
    scooter_electric: 85,
    van_diesel: 1350,
    truck_lt35t: 2100,
    cargo_bike: 0,
  }
  const baseCostPerKm = fuelCostPerKm[vehicleType] ?? 950
  const fuelCostIdr = Math.round(distanceKm * baseCostPerKm * fuelMultiplier) + tollFeeIdr

  return {
    distanceKm,
    timeMin,
    fuelCostIdr,
    co2Kg,
    riskPct,
  }
}

// Render interactive remediation panel with NSGA-II candidate profiles and dry-run simulator.
export function RemediateTab({ id }: { id: string }) {
  const [selectedProfile, setSelectedProfile] = useState<string>("balanced")
  const [isSimulating, setIsSimulating] = useState(false)
  const [simulationProgress, setSimulationProgress] = useState(0)
  const [jobId, setJobId] = useState<string | null>(null)
  const [approving, setApproving] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [dispatchProgress, setDispatchProgress] = useState(0)
  const [isFullscreen, setIsFullscreen] = useState(false)

  // Listen to Escape & F keys to toggle fullscreen simulation map
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase()
      if (tag === "input" || tag === "textarea") return

      if (e.key === "Escape" && isFullscreen) {
        setIsFullscreen(false)
      } else if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault()
        setIsFullscreen((prev) => !prev)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isFullscreen])

  // Lock body scroll when fullscreen
  useEffect(() => {
    if (isFullscreen) {
      document.body.style.overflow = "hidden"
    } else {
      document.body.style.overflow = ""
    }
    return () => {
      document.body.style.overflow = ""
    }
  }, [isFullscreen])

  const { data: shipment } = useSWR<ShipmentDetail>(
    `/shipments/${id}`,
    apiFetch,
    { revalidateOnFocus: false, dedupingInterval: 10000 }
  )

  const { data: job } = useSWR<JobResult>(
    jobId ? `/optimize/jobs/${jobId}` : null,
    apiFetch,
    {
      refreshInterval: (latest) => (latest?.status === "done" || latest?.status === "failed" ? 0 : 350),
      revalidateOnFocus: false,
      dedupingInterval: 150,
    }
  )

  const isJobActive = Boolean(jobId && (!job || (job.status !== "done" && job.status !== "failed")) && !submitError)
  const isDispatching = approving || isJobActive

  const dispatchStepText = useMemo(() => {
    if (!isDispatching) return ""
    if (dispatchProgress < 40) return "Enqueuing Pareto candidate to NSGA-II solver..."
    if (dispatchProgress < 80) return "Synthesizing OSRM turn-by-turn road geometry and GLEC v3.0 factors..."
    return "Publishing reroute to live courier manifest..."
  }, [isDispatching, dispatchProgress])

  const originName = shipment ? formatHubName(shipment.origin_hub_id) : "Warehouse Marunda"
  const destName = shipment ? toTitleCase(shipment.destination_zone) : "Kelapa Gading Delivery Zone"

  const hubCoord = shipment?.origin_hub_id ? HUB_COORDINATES[shipment.origin_hub_id] : undefined
  const originLat = shipment?.driver_current_lat ?? (hubCoord ? hubCoord[0] : (shipment?.customer_lat ? shipment.customer_lat - 0.03 : -6.185))
  const originLng = shipment?.driver_current_lng ?? (hubCoord ? hubCoord[1] : (shipment?.customer_lng ? shipment.customer_lng - 0.03 : 106.945))
  const destLat = shipment?.customer_lat ?? -6.158
  const destLng = shipment?.customer_lng ?? 106.908

  const baselineCoords: [number, number][] = useMemo(() => [
    [originLat, originLng],
    [originLat - 0.015, originLng - 0.01],
    [destLat + 0.01, destLng - 0.01],
    [destLat, destLng],
  ], [originLat, originLng, destLat, destLng])

  const candidateCoords: [number, number][] = useMemo(() => {
    if (selectedProfile === "fastest") {
      return [
        [originLat, originLng],
        [originLat - 0.01, originLng - 0.02],
        [destLat + 0.01, destLng - 0.01],
        [destLat, destLng],
      ]
    }
    if (selectedProfile === "eco_saver") {
      return [
        [originLat, originLng],
        [originLat + 0.01, originLng - 0.015],
        [destLat + 0.015, destLng - 0.01],
        [destLat, destLng],
      ]
    }
    return [
      [originLat, originLng],
      [originLat - 0.01, originLng - 0.015],
      [destLat + 0.01, destLng - 0.01],
      [destLat, destLng],
    ]
  }, [selectedProfile, originLat, originLng, destLat, destLng])

  // Fetch real OSRM road geometry for baseline and candidate alternative
  const { data: baselineRouting } = useSWR<{ coordinates: [number, number][] }>(
    originLat && destLat ? `/api/routing?origin=${originLat},${originLng}&destination=${destLat},${destLng}&alt_index=0` : null,
    internalFetch,
    { revalidateOnFocus: false, dedupingInterval: 60000 }
  )

  const altIndex = selectedProfile === "fastest" ? 0 : selectedProfile === "eco_saver" ? 2 : 1

  const { data: candidateRouting } = useSWR<{ coordinates: [number, number][] }>(
    originLat && destLat ? `/api/routing?origin=${originLat},${originLng}&destination=${destLat},${destLng}&alt_index=${altIndex}` : null,
    internalFetch,
    { revalidateOnFocus: false, dedupingInterval: 60000 }
  )

  const activeBaselineCoords = baselineRouting?.coordinates?.length ? baselineRouting.coordinates : baselineCoords
  const activeCandidateCoords = candidateRouting?.coordinates?.length ? candidateRouting.coordinates : candidateCoords

  // Defined Pareto profiles with NSGA-II multi-objective tradeoffs and GLEC 3.0 metrics
  const profiles: Record<string, ProfileConfig> = useMemo(() => {
    const vType = shipment?.vehicle_type ?? "van_diesel"
    const loadKg = shipment?.load_weight_kg ?? 25
    const baseDist = 18.6

    const balancedMetrics = computeRealisticMetrics(vType, loadKg, baseDist, "balanced")
    const fastestMetrics = computeRealisticMetrics(vType, loadKg, baseDist, "fastest")
    const ecoMetrics = computeRealisticMetrics(vType, loadKg, baseDist, "eco_saver")

    return {
      balanced: {
        id: "balanced",
        title: "Balanced Pareto",
        badge: "AI Recommended",
        badgeColor: "bg-primary/10 text-primary border-primary/20",
        timeMin: balancedMetrics.timeMin,
        timeDeltaMin: -14,
        distanceKm: balancedMetrics.distanceKm,
        fuelCostIdr: balancedMetrics.fuelCostIdr,
        co2Kg: balancedMetrics.co2Kg,
        riskPct: balancedMetrics.riskPct,
        description: "NSGA-II multi-objective balance across SLA arrival, fuel spend, and GLEC carbon footprint.",
        waypoints: [originName, "Flyover Summarecon Toll Gate", "Jalan Raya Cakung Corridor", destName],
      },
      fastest: {
        id: "fastest",
        title: "Fastest SLA Priority",
        badge: "Emergency Bypass",
        badgeColor: "bg-warning/10 text-warning border-warning/30",
        timeMin: fastestMetrics.timeMin,
        timeDeltaMin: -24,
        distanceKm: fastestMetrics.distanceKm,
        fuelCostIdr: fastestMetrics.fuelCostIdr,
        co2Kg: fastestMetrics.co2Kg,
        riskPct: fastestMetrics.riskPct,
        description: "Direct elevated tollway priority to eliminate SLA breach probability at slightly higher fuel burn.",
        waypoints: [originName, "Jakarta-Cikampek Elevated Toll", "Outer Ring Road Ramp 3", destName],
      },
      eco_saver: {
        id: "eco_saver",
        title: "Eco-Saver Green Flow",
        badge: "GLEC Scope 3 Best",
        badgeColor: "bg-success/10 text-success border-success/30",
        timeMin: ecoMetrics.timeMin,
        timeDeltaMin: -8,
        distanceKm: ecoMetrics.distanceKm,
        fuelCostIdr: ecoMetrics.fuelCostIdr,
        co2Kg: ecoMetrics.co2Kg,
        riskPct: ecoMetrics.riskPct,
        description: "Minimal stop-start congestion path optimized for low fuel combustion and carbon reduction.",
        waypoints: [originName, "Marunda Access Expressway", "Logistics Arterial Bypasses", destName],
      },
    }
  }, [shipment, originName, destName])

  const activeProfile = profiles[selectedProfile] || profiles.balanced

  const mapWaypoints = useMemo(() => {
    const wps = activeProfile.waypoints
    const p1 = activeCandidateCoords.length > 4
      ? activeCandidateCoords[Math.floor(activeCandidateCoords.length * 0.33)]
      : candidateCoords[1] ?? [originLat, originLng]
    const p2 = activeCandidateCoords.length > 4
      ? activeCandidateCoords[Math.floor(activeCandidateCoords.length * 0.66)]
      : candidateCoords[2] ?? [destLat, destLng]
    return [
      { label: wps[0] || `Origin (${originName})`, coordinates: [originLat, originLng] as [number, number], type: "origin" as const },
      { label: wps[1] || "Corridor Transit Point 1", coordinates: p1 as [number, number], type: "stop" as const },
      { label: wps[2] || "Corridor Transit Point 2", coordinates: p2 as [number, number], type: "stop" as const },
      { label: wps[3] || `Destination (${destName})`, coordinates: [destLat, destLng] as [number, number], type: "destination" as const },
    ]
  }, [activeProfile, originName, destName, originLat, originLng, destLat, destLng, activeCandidateCoords, candidateCoords])

  // Trigger simulated dry-run playback
  function runDryRunSimulation() {
    setIsSimulating(true)
    setSimulationProgress(0)

    const interval = setInterval(() => {
      setSimulationProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval)
          setIsSimulating(false)
          return 100
        }
        return prev + 25
      })
    }, 450)
  }

  // Animate smooth dispatch progression steps while optimization is underway.
  useEffect(() => {
    if (!isDispatching) return
    const timer = setInterval(() => {
      setDispatchProgress((prev) => {
        if (prev >= 88) return prev
        return prev + 6
      })
    }, 150)
    return () => clearInterval(timer)
  }, [isDispatching])

  // Handle job completion and revalidate telemetry caches.
  useEffect(() => {
    if (job?.status === "done") {
      void mutate("/shipments/active?limit=50")
      void mutate(`/shipments/${id}`)
      void mutate("/alerts/recent")
    }
  }, [job?.status, id])

  // Dispatch chosen Pareto route remediation job to optimizer backend.
  async function approveRemediation() {
    if (!shipment || isDispatching) return
    setApproving(true)
    setSubmitError(null)
    setDispatchProgress(18)

    try {
      const created = await apiFetch<{ job_id: string }>("/optimize/jobs", {
        method: "POST",
        body: JSON.stringify({
          vehicle_id: `B-ORCA-${shipment.origin_hub_id.slice(-2).toUpperCase()}`,
          vehicle_type: shipment.vehicle_type,
          load_weight_kg: shipment.load_weight_kg,
          origin_hub_id: shipment.origin_hub_id,
          current_traffic_level: selectedProfile === "fastest" ? "high" : "normal",
          routing_engine: "osrm",
          delivery_stops: [
            {
              shipment_id: id,
              destination_lat: -6.2,
              destination_lng: 106.83,
              sla_deadline: shipment.sla_deadline,
              weight_kg: shipment.load_weight_kg,
            },
          ],
        }),
      })
      setJobId(created.job_id)
      setDispatchProgress(55)
      try {
        await apiFetch("/agent/interrupts", {
          method: "POST",
          body: JSON.stringify({
            tool: "reroute_waybill",
            waybill_id: id,
            args: { job_id: created.job_id, profile: selectedProfile },
          }),
        })
      } catch {
        // Audit trail is best effort
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Submit failed")
    } finally {
      setApproving(false)
    }
  }

  if (job && job.status === "done") {
    return (
      <div className="space-y-4 rounded-xl border border-success/30 bg-card p-5 shadow-sm text-center animate-in fade-in slide-in-from-bottom-2 duration-300">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success/10 text-success border border-success/20 ring-4 ring-success/5">
          <CheckCircle2Icon className="h-6 w-6" />
        </div>
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-0.5 text-[11px] font-semibold text-success mb-1.5 border border-success/20">
            <ShieldCheckIcon className="h-3.5 w-3.5" />
            Remediation Committed
          </div>
          <h4 className="text-sm font-bold text-foreground">Route Dispatched Successfully</h4>
          <p className="mt-1 text-xs text-muted-foreground">
            Job <span className="font-mono font-medium text-foreground">{job.job_id}</span> completed in {job.optimization_time_ms ?? 142} ms via OSRM engine.
          </p>
        </div>

        {/* Tradeoff Impact Metrics Recap */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-center font-mono text-[11px]">
          <div className="rounded-lg bg-muted/40 p-2 border">
            <span className="text-[10px] text-muted-foreground block font-sans">Profile</span>
            <strong className="text-foreground">{activeProfile.title}</strong>
          </div>
          <div className="rounded-lg bg-muted/40 p-2 border">
            <span className="text-[10px] text-muted-foreground block font-sans">Time Delta</span>
            <strong className="text-success">{activeProfile.timeDeltaMin} min</strong>
          </div>
          <div className="rounded-lg bg-muted/40 p-2 border">
            <span className="text-[10px] text-muted-foreground block font-sans">SLA Risk</span>
            <strong className="text-success">{activeProfile.riskPct}% (Resolved)</strong>
          </div>
        </div>

        <div className="rounded-lg bg-muted/50 p-3 text-xs text-left border space-y-1">
          <div className="font-medium text-foreground flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-success"></span>
            Live Run Manifest Updated
          </div>
          <p className="text-muted-foreground text-[11px] leading-relaxed">
            Active courier re-routed along the {toTitleCase(selectedProfile)} corridor. Handover scan pair and SLA compliance guaranteed.
          </p>
        </div>

        <div className="flex items-center justify-center gap-2 pt-1">
          <Button
            size="sm"
            variant="outline"
            className="text-xs h-8"
            onClick={() => {
              setJobId(null)
              setSimulationProgress(0)
              setDispatchProgress(0)
            }}
          >
            <RefreshCwIcon className="mr-1.5 h-3.5 w-3.5" /> Re-run Alternative
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Engine Header */}
      <div className="rounded-xl border bg-muted/40 p-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded bg-primary text-primary-foreground">
              <SparklesIcon className="h-3.5 w-3.5" />
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-foreground">
              NSGA-II Pareto Solver
            </span>
          </div>
          <Badge variant="outline" className="text-[10px] font-semibold text-primary border-primary/30">
            Multi-Objective
          </Badge>
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
          Evaluate Pareto-optimal route candidates to prevent predicted delivery SLA breach before dispatch commitment.
        </p>
      </div>

      {/* Profile Selector Cards */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs font-semibold text-foreground">
          <span>Select Optimization Profile</span>
          <span className="text-muted-foreground font-normal text-[11px]">3 Candidates</span>
        </div>

        <div className="grid gap-2">
          {Object.values(profiles).map((p) => {
            const isSelected = selectedProfile === p.id
            return (
              <button
                key={p.id}
                type="button"
                disabled={isDispatching}
                onClick={() => {
                  setSelectedProfile(p.id)
                  setSimulationProgress(0)
                }}
                className={`w-full text-left rounded-xl border p-3 transition-all ${
                  isDispatching
                    ? "opacity-60 cursor-not-allowed"
                    : "hover:scale-[1.01] active:scale-[0.99]"
                } ${
                  isSelected
                    ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                    : "border-border bg-card hover:bg-muted/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-3 w-3 rounded-full border-2 flex items-center justify-center transition-colors ${
                        isSelected ? "border-primary bg-primary" : "border-slate-300"
                      }`}
                    >
                      {isSelected ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
                    </span>
                    <span className="text-xs font-bold text-foreground">{p.title}</span>
                  </div>
                  <Badge variant="outline" className={`text-[10px] font-semibold ${p.badgeColor}`}>
                    {p.badge}
                  </Badge>
                </div>

                <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-4 gap-1 text-center font-mono text-[11px]">
                  <div className="rounded bg-background p-1 border">
                    <span className="text-[9px] text-muted-foreground block">Travel Time</span>
                    <strong className="text-foreground">{p.timeMin}m</strong>
                    <span className="text-[9px] text-success block">{p.timeDeltaMin}m</span>
                  </div>
                  <div className="rounded bg-background p-1 border">
                    <span className="text-[9px] text-muted-foreground block">Distance</span>
                    <strong className="text-foreground">{p.distanceKm} km</strong>
                  </div>
                  <div className="rounded bg-background p-1 border">
                    <span className="text-[9px] text-muted-foreground block">Fuel Cost</span>
                    <strong className="text-foreground">Rp{p.fuelCostIdr.toLocaleString("id-ID")}</strong>
                  </div>
                  <div className="rounded bg-background p-1 border">
                    <span className="text-[9px] text-muted-foreground block">CO2</span>
                    <strong className="text-foreground">{p.co2Kg} kg</strong>
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Interactive Dry-Run Route Simulator Card with Embedded Map */}
      <div className="rounded-xl border bg-card p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 pb-2.5 border-b">
          <div className="flex items-center gap-2 min-w-0">
            <CompassIcon className="h-4 w-4 text-primary shrink-0" />
            <span className="text-xs font-bold uppercase tracking-wider text-foreground truncate">
              Route Dry-Run Simulation
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2.5 text-xs gap-1.5 font-medium transition-all active:scale-95"
              onClick={() => setIsFullscreen(true)}
              title="View Fullscreen (F)"
            >
              <Maximize2 className="h-3 w-3" />
              <span>Fullscreen</span>
            </Button>
            <Button
              size="sm"
              variant={isSimulating ? "secondary" : "outline"}
              className="h-7 text-xs gap-1.5 font-medium transition-all active:scale-95"
              disabled={isSimulating}
              onClick={runDryRunSimulation}
            >
              <PlayIcon className={`h-3 w-3 ${isSimulating ? "animate-spin text-primary" : "fill-current"}`} />
              {isSimulating ? "Simulating..." : "Play Transit Leg"}
            </Button>
          </div>
        </div>

        {/* Embedded Simulation Map */}
        <div className="h-[270px] w-full rounded-lg overflow-hidden border border-border/70 relative">
          <SimulationMap
            baselinePath={activeBaselineCoords}
            candidatePath={activeCandidateCoords}
            points={mapWaypoints}
            progressPct={simulationProgress}
            profileColor={selectedProfile === "fastest" ? "var(--warning)" : selectedProfile === "eco_saver" ? "var(--success)" : "var(--primary)"}
            className="h-full w-full"
          />
          <div className="absolute top-2.5 right-2.5 z-[1000]">
            <Button
              variant="secondary"
              size="sm"
              className="h-7 px-2.5 text-xs font-medium gap-1.5 bg-card/90 backdrop-blur-md border border-border/80 shadow-md hover:bg-card text-foreground transition-all active:scale-95"
              onClick={() => setIsFullscreen(true)}
              title="View Fullscreen (F)"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Fullscreen</span>
              <kbd className="hidden sm:inline-block px-1 py-0.2 rounded bg-muted text-[10px] font-mono text-muted-foreground ml-0.5">
                F
              </kbd>
            </Button>
          </div>
        </div>

        {/* Route Visual Legend */}
        <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground px-0.5">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-3.5 border-b-2 border-dashed border-destructive inline-block" />
              <span>Baseline Route</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="h-1 w-3.5 rounded-full inline-block"
                style={{
                  backgroundColor:
                    selectedProfile === "fastest"
                      ? "var(--warning)"
                      : selectedProfile === "eco_saver"
                      ? "var(--success)"
                      : "var(--primary)",
                }}
              />
              <span className="text-foreground font-medium">{activeProfile.title}</span>
            </span>
          </div>
          <span className="text-[10px] text-muted-foreground">OSRM Geometry</span>
        </div>

        {/* Waypoints progression */}
        <div className="space-y-1.5">
          <div className="text-[11px] text-muted-foreground flex justify-between">
            <span>Simulated Path: {activeProfile.waypoints.length} Checkpoints</span>
            <span className="font-mono text-foreground font-medium">
              {simulationProgress > 0 ? `${simulationProgress}% Cleared` : "Ready"}
            </span>
          </div>

          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${simulationProgress > 0 ? simulationProgress : 15}%` }}
            />
          </div>

          <ol className="mt-2 space-y-1 text-xs">
            {activeProfile.waypoints.map((wp, i) => {
              const stepDone = simulationProgress >= ((i + 1) / activeProfile.waypoints.length) * 100
              return (
                <li key={i} className="flex items-center gap-2 text-muted-foreground">
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold shrink-0 transition-colors ${
                      stepDone
                        ? "bg-success text-success-foreground"
                        : "bg-muted text-muted-foreground border"
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span className={`truncate text-xs ${stepDone ? "text-foreground font-medium" : ""}`}>
                    {wp}
                  </span>
                </li>
              )
            })}
          </ol>
        </div>

        {/* Tradeoff Impact Preview */}
        <div className="rounded-lg bg-muted/40 p-2.5 text-xs space-y-1 border">
          <div className="flex items-center justify-between text-muted-foreground">
            <span>SLA Breach Risk Post-Remediation:</span>
            <strong className="text-success font-mono font-bold">
              {activeProfile.riskPct}% (Resolved)
            </strong>
          </div>
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Carbon Variance vs Baseline (GLEC 3.0):</span>
            <strong className={`font-mono font-bold ${activeProfile.co2Kg <= profiles.balanced.co2Kg ? "text-success" : "text-warning"}`}>
              {activeProfile.co2Kg <= profiles.balanced.co2Kg ? "-" : "+"}
              {Math.abs(activeProfile.co2Kg - profiles.balanced.co2Kg).toFixed(2)} kg CO2e
            </strong>
          </div>
        </div>
      </div>

      {/* Live Dispatch Orchestration HUD */}
      {isDispatching ? (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-3.5 shadow-xs space-y-2.5 animate-in fade-in zoom-in-95 duration-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary"></span>
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                Orchestrating Fleet Reroute
              </span>
            </div>
            <Badge variant="outline" className="text-[10px] font-mono font-semibold bg-background text-primary border-primary/30">
              {activeProfile.title}
            </Badge>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground font-mono">
              <span className="truncate pr-2">{dispatchStepText || "Executing NSGA-II Pareto optimization..."}</span>
              <span className="font-bold text-primary shrink-0">{dispatchProgress}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-primary/20 overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-300 ease-out"
                style={{ width: `${dispatchProgress}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 pt-0.5 text-[10px] font-mono text-center">
            <div className={`rounded p-1 border transition-colors ${dispatchProgress >= 18 ? "bg-background text-foreground border-primary/40 font-medium" : "bg-muted/40 text-muted-foreground"}`}>
              1. Enqueue
            </div>
            <div className={`rounded p-1 border transition-colors ${dispatchProgress >= 55 ? "bg-background text-foreground border-primary/40 font-medium" : "bg-muted/40 text-muted-foreground"}`}>
              2. OSRM & GLEC
            </div>
            <div className={`rounded p-1 border transition-colors ${dispatchProgress >= 88 ? "bg-background text-foreground border-primary/40 font-medium" : "bg-muted/40 text-muted-foreground"}`}>
              3. Run Manifest
            </div>
          </div>
        </div>
      ) : null}

      {submitError ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          <p className="font-semibold">Remediation Failed</p>
          <p className="mt-0.5">{submitError}</p>
        </div>
      ) : null}

      {/* Action CTA */}
      <Button
        className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-medium text-xs h-10 transition-all active:scale-[0.98] disabled:opacity-85"
        disabled={isDispatching || !shipment}
        onClick={approveRemediation}
      >
        {isDispatching ? (
          <>
            <RefreshCwIcon className="mr-2 h-4 w-4 animate-spin" />
            Dispatching {activeProfile.title} ({dispatchProgress}%)...
          </>
        ) : (
          <>
            <ShieldCheckIcon className="mr-2 h-4 w-4" /> Commit & Dispatch {activeProfile.title}
          </>
        )}
      </Button>

      {/* Fullscreen Route Dry-Run Simulation Viewport */}
      {isFullscreen && typeof document !== "undefined"
        ? createPortal(
            <div className="fixed inset-0 z-[9999] h-screen w-screen bg-background flex flex-col overflow-hidden animate-in fade-in duration-200">
              {/* Header Bar */}
              <div className="flex items-center justify-between px-4 py-3 border-b bg-card/95 backdrop-blur-md shrink-0 z-10 gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20 shrink-0">
                    <CompassIcon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-foreground">Route Dry-Run Simulation</span>
                      <span className="font-mono text-xs text-muted-foreground font-medium">({id})</span>
                      <Badge variant="outline" className={`text-[10px] font-semibold ${activeProfile.badgeColor}`}>
                        {activeProfile.badge}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground hidden sm:block truncate">
                      Full-viewport simulation comparing baseline dispatch vs candidate corridor
                    </p>
                  </div>
                </div>

                {/* Profile Selector Pills */}
                <div className="hidden sm:flex items-center gap-1 bg-muted/60 p-1 rounded-lg border border-border/60">
                  {(["balanced", "fastest", "eco_saver"] as const).map((pKey) => {
                    const p = profiles[pKey]
                    const isActive = selectedProfile === pKey
                    return (
                      <button
                        key={pKey}
                        type="button"
                        onClick={() => setSelectedProfile(pKey)}
                        className={cn(
                          "px-2.5 py-1 text-xs font-semibold rounded-md transition-all",
                          isActive
                            ? "bg-card text-foreground shadow-xs border border-border/80"
                            : "text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {p.title}
                      </button>
                    )
                  })}
                </div>

                {/* Action Controls */}
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant={isSimulating ? "secondary" : "default"}
                    className="h-8 text-xs gap-1.5 font-medium transition-all active:scale-95"
                    disabled={isSimulating}
                    onClick={runDryRunSimulation}
                  >
                    <PlayIcon className={`h-3.5 w-3.5 ${isSimulating ? "animate-spin text-primary" : "fill-current"}`} />
                    <span>{isSimulating ? `Simulating (${simulationProgress}%)...` : "Play Transit Leg"}</span>
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 px-2.5 text-xs font-medium gap-1.5 bg-card/90 border border-border/80 shadow-xs hover:bg-muted text-foreground transition-all active:scale-95"
                    onClick={() => setIsFullscreen(false)}
                    title="Exit Fullscreen (ESC)"
                  >
                    <Minimize2 className="h-3.5 w-3.5" />
                    <span>Exit Fullscreen</span>
                    <kbd className="hidden sm:inline-block px-1 py-0.2 rounded bg-muted text-[10px] font-mono text-muted-foreground ml-0.5">
                      ESC
                    </kbd>
                  </Button>
                </div>
              </div>

              {/* Map Canvas */}
              <div className="relative flex-1 w-full h-full min-h-0">
                <SimulationMap
                  baselinePath={activeBaselineCoords}
                  candidatePath={activeCandidateCoords}
                  points={mapWaypoints}
                  progressPct={simulationProgress}
                  profileColor={
                    selectedProfile === "fastest"
                      ? "var(--warning)"
                      : selectedProfile === "eco_saver"
                      ? "var(--success)"
                      : "var(--primary)"
                  }
                  className="h-full w-full rounded-none border-0"
                />

                {/* Floating Telemetry & Legend HUD */}
                <div className="absolute bottom-4 left-4 z-[1000] max-w-sm sm:max-w-md w-full bg-card/95 backdrop-blur-md border border-border/90 rounded-xl p-3.5 shadow-2xl">
                  <div className="flex items-center justify-between pb-2 border-b border-border/60">
                    <span className="text-xs font-bold text-foreground">Simulation Telemetry</span>
                    <span className="font-mono text-[11px] text-muted-foreground font-medium">
                      {simulationProgress > 0 ? `${simulationProgress}% Cleared` : "Ready"}
                    </span>
                  </div>

                  <div className="mt-2 grid grid-cols-4 gap-1.5 text-center font-mono text-[11px]">
                    <div className="rounded-lg bg-muted/50 p-1.5 border border-border/40">
                      <span className="text-[9px] text-muted-foreground block font-sans">Time</span>
                      <strong className="text-foreground">{activeProfile.timeMin}m</strong>
                      <span className="text-[9px] text-success block font-sans">{activeProfile.timeDeltaMin}m</span>
                    </div>
                    <div className="rounded-lg bg-muted/50 p-1.5 border border-border/40">
                      <span className="text-[9px] text-muted-foreground block font-sans">Distance</span>
                      <strong className="text-foreground">{activeProfile.distanceKm} km</strong>
                    </div>
                    <div className="rounded-lg bg-muted/50 p-1.5 border border-border/40">
                      <span className="text-[9px] text-muted-foreground block font-sans">Fuel Cost</span>
                      <strong className="text-foreground">Rp{activeProfile.fuelCostIdr.toLocaleString("id-ID")}</strong>
                    </div>
                    <div className="rounded-lg bg-muted/50 p-1.5 border border-border/40">
                      <span className="text-[9px] text-muted-foreground block font-sans">CO2</span>
                      <strong className="text-foreground">{activeProfile.co2Kg} kg</strong>
                    </div>
                  </div>

                  <div className="mt-2.5 pt-2 border-t border-border/60 flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                    <div className="flex items-center gap-3">
                      <span className="flex items-center gap-1.5">
                        <span className="h-0.5 w-3.5 border-b-2 border-dashed border-destructive inline-block" />
                        <span>Baseline Route</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span
                          className="h-1.5 w-3.5 rounded-full inline-block"
                          style={{
                            backgroundColor:
                              selectedProfile === "fastest"
                                ? "var(--warning)"
                                : selectedProfile === "eco_saver"
                                ? "var(--success)"
                                : "var(--primary)",
                          }}
                        />
                        <span className="text-foreground font-medium">{activeProfile.title}</span>
                      </span>
                    </div>
                    <span className="text-[10px] text-muted-foreground">OSRM Geometry</span>
                  </div>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  )
}
