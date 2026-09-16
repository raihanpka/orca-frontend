"use client"

import { useMemo, useState } from "react"
import useSWR from "swr"
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { apiFetch, type CarbonAnalytics, type HubMetric } from "@/lib/api"
import { formatNumber } from "@/lib/utils"

const chartConfig = {
  co2_kg: { label: "CO2 kg", color: "hsl(var(--chart-2))" },
} satisfies ChartConfig

export default function NetworkPage() {
  // Read only atlas: ranking plus hubs plus carbon, drawer for actions.
  return (
    <div className="@container/main flex flex-1 flex-col gap-4 p-4 lg:p-6 min-h-screen">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">Network Atlas</h1>
        <p className="text-sm text-muted-foreground">Partner trust, hub congestion, carbon.</p>
      </div>
      <CarrierRanking />
      <HubTable />
      <CarbonBlock />
    </div>
  )
}

function CarrierRanking() {
  const { data } = useSWR<{ partners: Array<{ partner_id: string; name: string; kind: string; rank: number; trend: string; services: Array<{ service_code: string; tier: string; on_time_rate: number; trust_score: number }> }> }>(
    "/analytics/carriers",
    apiFetch,
    { refreshInterval: 30000, revalidateOnFocus: false, dedupingInterval: 20000 }
  )
  const partners = data?.partners ?? []
  if (partners.length === 0) return null
  return (
    <Card>
      <CardHeader><CardTitle className="text-lg">Carrier Ranking</CardTitle></CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">Partner</TableHead>
              <TableHead className="text-right">Trust</TableHead>
              <TableHead className="text-right">On time</TableHead>
              <TableHead className="pr-6">Trend</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {partners.map((p) => {
              const trust = Math.min(...p.services.map((s) => s.trust_score))
              const onTime = Math.min(...p.services.map((s) => s.on_time_rate))
              return (
                <TableRow key={p.partner_id}>
                  <TableCell className="pl-6 font-medium">{p.name} ({p.services.map((s) => s.service_code).join(", ")})</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{formatNumber(trust, 2)}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{formatNumber(onTime, 2)}</TableCell>
                  <TableCell className="pr-6 text-sm">{p.trend}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

function HubTable() {
  const { data } = useSWR<{ hubs: HubMetric[] }>(
    "/analytics/hubs",
    apiFetch,
    { refreshInterval: 15000, revalidateOnFocus: false, dedupingInterval: 10000 }
  )
  const hubs = data?.hubs ?? []
  if (hubs.length === 0) return null
  return (
    <Card>
      <CardHeader><CardTitle className="text-lg">Hub Congestion</CardTitle></CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">Hub</TableHead>
              <TableHead className="text-right">Inbound</TableHead>
              <TableHead className="text-right">Dwell min</TableHead>
              <TableHead className="pr-6">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {hubs.map((hub) => (
              <TableRow key={hub.hub_id}>
                <TableCell className="pl-6 font-medium">{hub.hub_name}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{hub.current_inbound_volume}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{formatNumber(hub.avg_dwell_time_min, 0)}</TableCell>
                <TableCell className="pr-6 text-sm">{hub.congestion_level}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

function CarbonBlock() {
  const [days, setDays] = useState(3)
  const [nowMs] = useState(() => Date.now())
  const dateFrom = useMemo(() => {
    return new Date(nowMs - days * 24 * 60 * 60 * 1000).toISOString().split("T")[0]
  }, [nowMs, days])
  const { data } = useSWR<CarbonAnalytics>(
    `/analytics/carbon?date_from=${dateFrom}`,
    apiFetch,
    { refreshInterval: 30000, revalidateOnFocus: false, dedupingInterval: 20000 }
  )
  const byDay = useMemo(() => data?.by_day ?? [], [data])
  const byVehicle = useMemo(() => data?.by_vehicle_type ?? [], [data])

  function exportCsv() {
    const rows = [
      ["date", "co2_kg", "shipment_count"],
      ...byDay.map((item) => [item.date, item.co2_kg.toString(), item.shipment_count.toString()]),
      [],
      ["vehicle_type", "co2_kg", "shipment_count"],
      ...byVehicle.map((item) => [item.vehicle_type, item.co2_kg.toString(), item.shipment_count.toString()]),
    ]
    const csv = rows.map((row) => row.join(",")).join("\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `orca-carbon-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  if (byDay.length === 0) return null
  const maxVal = Math.max(...byDay.map((d) => d.co2_kg), 1)
  return (
    <Card>
      <CardHeader><CardTitle className="text-lg">Daily CO2 Trend</CardTitle></CardHeader>
      <CardContent>
        <ChartContainer config={chartConfig} className="h-[220px] w-full">
          <BarChart data={byDay}>
            <CartesianGrid vertical={false} stroke="#E2E8F0" />
            <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} fontSize={12} />
            <YAxis fontSize={12} tickLine={false} axisLine={false} />
            <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
            <Bar dataKey="co2_kg" radius={[4, 4, 0, 0]}>
              {byDay.map((entry, index) => {
                const lightness = 85 - ((entry.co2_kg / maxVal) * 60)
                return <Cell key={`cell-${index}`} fill={`hsl(215, 25%, ${lightness}%)`} />
              })}
            </Bar>
          </BarChart>
        </ChartContainer>
        <p className="mt-2 text-sm text-muted-foreground">
          Total {formatNumber(data?.total_co2_kg ?? 0, 1)} kg (GLEC {data?.glec_version ?? "3.0"}).
        </p>
        <div className="mt-2 flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setDays(days === 3 ? 7 : 3)}>
            {days === 3 ? "Show 7 days" : "Show 3 days"}
          </Button>
          <Button variant="outline" size="sm" onClick={exportCsv}>
            Export CSV
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
