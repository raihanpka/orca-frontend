"use client"

import { useState } from "react"
import useSWR, { mutate } from "swr"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { apiFetch, type SystemConfig } from "@/lib/api"
import React from "react"

export function SettingsDialog({ children }: { children: React.ReactElement }) {
  // Runtime control tower: engine, traffic, risk amplifier, threshold.
  const { data, error, isLoading } = useSWR<SystemConfig>(
    "/system/config",
    apiFetch,
    { revalidateOnFocus: false, dedupingInterval: 15000 }
  )
  const [traffic, setTraffic] = useState("1.25")
  const [engine, setEngine] = useState("osrm")
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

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
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Save failed")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog>
      <DialogTrigger render={children as React.ReactElement} />
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Runtime Settings</DialogTitle>
          <DialogDescription>
            Live control tower. Changes apply without restart via Redis overrides.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-2" aria-busy="true" aria-label="Loading config">
            {[0, 1].map((i) => (
              <div key={i} className="h-16 bg-muted animate-pulse rounded" />
            ))}
          </div>
        ) : error || !data ? (
          <div role="status" className="text-center py-8">
            <p className="text-sm font-medium">Config unavailable</p>
            <p className="mt-1 text-sm text-muted-foreground">Check the API token, then retry.</p>
            <Button className="mt-4" size="sm" onClick={() => mutate("/system/config")}>Retry</Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Routing engine</CardDescription>
                  <CardTitle className="text-xl capitalize">{data.routing_engine}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">
                    Engine {data.engine_health?.healthy ? "healthy" : "unreachable"} at {data.osrm_url}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Traffic multiplier</CardDescription>
                  <CardTitle className="text-xl font-mono tabular-nums">{data.traffic_multiplier.toFixed(2)}x</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">Multiplies base ETA on every leg.</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Alert threshold</CardDescription>
                  <CardTitle className="text-xl font-mono tabular-nums">{data.alert_risk_threshold.toFixed(0)}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">Risk at or above this value pages dispatch.</p>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>GLEC Framework</CardDescription>
                  <CardTitle className="text-xl capitalize">{data.glec_version ?? "N/A"}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">
                    Emission factors loaded for {data.emission_factors?.length ?? 0} vehicle types.
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>UI Flags</CardDescription>
                  <CardTitle className="text-xl">
                    {data.ui_flags ? Object.keys(data.ui_flags).length : 0} active
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground truncate">
                    {data.ui_flags ? Object.entries(data.ui_flags).filter(([, v]) => v).map(([k]) => k).join(", ") : "None"}
                  </p>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="runtime-engine">Engine (osrm or stadia)</Label>
                <Input
                  id="runtime-engine"
                  defaultValue={data.routing_engine}
                  onChange={(e) => setEngine(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="runtime-traffic">Traffic multiplier (1.0 to 2.5)</Label>
                <Input
                  id="runtime-traffic"
                  inputMode="decimal"
                  defaultValue={data.traffic_multiplier.toString()}
                  onChange={(e) => setTraffic(e.target.value)}
                />
              </div>
            </div>

            {saveError ? (
              <p role="alert" className="text-sm text-red-700">{saveError}</p>
            ) : null}
            <div className="flex gap-2">
              <Button size="sm" disabled={saving} onClick={save}>
                {saving ? "Saving" : "Save runtime config"}
              </Button>
              <Button size="sm" variant="outline" onClick={() => mutate("/system/config")}>
                Refresh
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
