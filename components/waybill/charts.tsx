"use client"

import { useMemo } from "react"
import useSWR from "swr"
import { Cell, Pie, PieChart, Tooltip } from "recharts"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { apiFetch, type ActiveShipmentsResponse, type CarbonAnalytics } from "@/lib/api"
import { formatNumber, formatVehicleType } from "@/lib/utils"

const RISK_COLORS = {
  Low: "#10B981", // Emerald 500
  Medium: "#F59E0B", // Amber 500
  High: "#EF4444", // Red 500
}

const VEHICLE_COLORS = [
  "#3B82F6", // Blue 500
  "#8B5CF6", // Purple 500
  "#06B6D4", // Cyan 500
  "#10B981", // Emerald 500
  "#F59E0B", // Amber 500
]

export function SituationCharts() {
  // Read active shipments for risk distribution.
  const { data: shipmentsData, isLoading: isShipmentsLoading } = useSWR<ActiveShipmentsResponse>(
    "/shipments/active?limit=50",
    apiFetch,
    {
      refreshInterval: 15000,
      revalidateOnFocus: false,
      dedupingInterval: 10000,
      keepPreviousData: true,
      errorRetryCount: 3,
      errorRetryInterval: 5000,
    }
  )

  // Read carbon data for vehicle breakdown.
  const { data: carbonData, isLoading: isCarbonLoading } = useSWR<CarbonAnalytics>(
    "/analytics/carbon",
    apiFetch,
    {
      refreshInterval: 30000,
      revalidateOnFocus: false,
      dedupingInterval: 20000,
      keepPreviousData: true,
      errorRetryCount: 3,
      errorRetryInterval: 5000,
    }
  )

  const riskData = useMemo(() => {
    const list = shipmentsData?.shipments ?? []
    let low = 0
    let medium = 0
    let high = 0

    for (const s of list) {
      const score = s.sla_risk_score ?? 0
      if (score >= 70) high++
      else if (score >= 40) medium++
      else low++
    }

    const total = low + medium + high
    if (total === 0) return []

    return [
      { name: "Low Risk", value: low, color: RISK_COLORS.Low },
      { name: "Medium Risk", value: medium, color: RISK_COLORS.Medium },
      { name: "High Risk", value: high, color: RISK_COLORS.High },
    ].filter((item) => item.value > 0)
  }, [shipmentsData])

  const vehicleCarbonData = useMemo(() => {
    const list = carbonData?.by_vehicle_type ?? []
    return list.map((item, idx) => ({
      name: formatVehicleType(item.vehicle_type),
      value: Math.round(item.co2_kg * 10) / 10,
      color: VEHICLE_COLORS[idx % VEHICLE_COLORS.length],
    }))
  }, [carbonData])

  const totalShipments = shipmentsData?.shipments?.length ?? 0
  const totalCo2 = carbonData?.total_co2_kg ?? 0

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {/* SLA Risk Distribution Donut */}
      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-bold tracking-tight text-foreground">SLA Risk Composition</CardTitle>
            <span className="text-xs font-mono text-muted-foreground">{totalShipments} Active Orders</span>
          </div>
        </CardHeader>
        <CardContent>
          {isShipmentsLoading && !shipmentsData ? (
            <div className="flex h-[180px] items-center justify-center">
              <div className="h-28 w-28 rounded-full border-4 border-muted border-t-indigo-500 animate-spin opacity-50" />
            </div>
          ) : riskData.length === 0 ? (
            <div className="flex h-[180px] items-center justify-center text-xs text-muted-foreground">
              No active shipment data to plot
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <div className="h-[180px] w-[180px] shrink-0 flex items-center justify-center">
                <PieChart width={180} height={180}>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload
                        return (
                          <div className="rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-sm">
                            <span className="font-medium">{data.name}:</span> {data.value} shipments
                          </div>
                        )
                      }
                      return null
                    }}
                  />
                  <Pie
                    data={riskData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {riskData.map((entry, index) => (
                      <Cell key={`cell-risk-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </div>
              <div className="flex flex-col justify-center gap-2 text-xs flex-1">
                {riskData.map((item) => {
                  const pct = totalShipments > 0 ? Math.round((item.value / totalShipments) * 100) : 0
                  return (
                    <div key={item.name} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                        <span className="font-medium text-muted-foreground">{item.name}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono">
                        <span className="font-semibold">{item.value}</span>
                        <span className="text-muted-foreground text-[10px]">({pct}%)</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Vehicle CO2 Footprint Donut */}
      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-bold tracking-tight text-foreground">Fleet Carbon by Fleet Mode</CardTitle>
            <span className="text-xs font-mono text-muted-foreground">{formatNumber(totalCo2, 1)} kg CO2e</span>
          </div>
        </CardHeader>
        <CardContent>
          {isCarbonLoading && !carbonData ? (
            <div className="flex h-[180px] items-center justify-center">
              <div className="h-28 w-28 rounded-full border-4 border-muted border-t-emerald-500 animate-spin opacity-50" />
            </div>
          ) : vehicleCarbonData.length === 0 ? (
            <div className="flex h-[180px] items-center justify-center text-xs text-muted-foreground">
              No carbon telemetry data yet
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <div className="h-[180px] w-[180px] shrink-0 flex items-center justify-center">
                <PieChart width={180} height={180}>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload
                        return (
                          <div className="rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-sm">
                            <span className="font-medium">{data.name}:</span> {data.value} kg CO2e
                          </div>
                        )
                      }
                      return null
                    }}
                  />
                  <Pie
                    data={vehicleCarbonData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {vehicleCarbonData.map((entry, index) => (
                      <Cell key={`cell-carbon-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </div>
              <div className="flex flex-col justify-center gap-2 text-xs flex-1">
                {vehicleCarbonData.map((item) => (
                  <div key={item.name} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className="text-muted-foreground truncate max-w-[110px]">{item.name}</span>
                    </div>
                    <span className="font-mono font-medium">
                      {item.value} kg
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
