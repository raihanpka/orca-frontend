"use client"

import { useState } from "react"
import useSWR, { mutate } from "swr"

import { Button } from "@/components/ui/button"

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { apiFetch, type ShipmentDetail } from "@/lib/api"
import { useWaybill } from "@/store/waybill"
import { CustodyTab } from "./custody-tab"
import { RemediateTab } from "./remediate-tab"
import { RiskTab } from "./risk-tab"

export function WaybillDrawer() {
  // Drawer shell mounted once, tabs fetch on open only.
  const selectedId = useWaybill((s) => s.selectedId)
  const close = useWaybill((s) => s.close)
  const [tab, setTab] = useState("custody")

  return (
    <Sheet open={selectedId !== null} onOpenChange={(isOpen) => { if (!isOpen) close() }}>
      <SheetContent side="right" className="w-[480px] max-w-[480px] p-0 gap-0">
        <SheetHeader className="p-4 border-b">
          <SheetTitle className="font-mono text-sm">{selectedId ?? ""}</SheetTitle>
          <SheetDescription>Waybill detail. Select a tab to inspect.</SheetDescription>
        </SheetHeader>
        {selectedId !== null ? <DrawerBody id={selectedId} tab={tab} onTab={setTab} /> : null}
      </SheetContent>
    </Sheet>
  )
}

function DrawerBody({ id, tab, onTab }: { id: string; tab: string; onTab: (t: string) => void }) {
  // Header loads once per drawer open, tabs load on demand.
  const { data: header } = useSWR<ShipmentDetail>(
    `/shipments/${id}`,
    apiFetch,
    { revalidateOnFocus: false, dedupingInterval: 10000 }
  )
  const { data: ack } = useSWR<{ alerts: Array<{ id: string; shipment_id: string; status: string }> }>(
    "/alerts/recent",
    apiFetch,
    { revalidateOnFocus: false, dedupingInterval: 10000, fallbackData: { alerts: [] } }
  )
  const [acking, setAcking] = useState(false)

  async function acknowledge() {
    const alert = (ack?.alerts ?? []).find((a) => a.shipment_id === id && a.status === "open")
    if (!alert || acking) return
    setAcking(true)
    try {
      await apiFetch(`/alerts/${alert.id}/acknowledge`, {
        method: "POST",
        body: JSON.stringify({ acknowledged_by: "dispatcher" }),
      })
      await mutate("/alerts/recent")
    } finally {
      setAcking(false)
    }
  }

  const openAlert = (ack?.alerts ?? []).find((a) => a.shipment_id === id && a.status === "open") ?? null
  const courierIdentity = [header?.partner_name, header?.driver_name, header?.vehicle_plate].filter(Boolean).join(" • ")

  return (
    <div className="flex flex-1 flex-col min-h-0">
      <div className="flex flex-col gap-2 p-4 border-b">
        <div className="flex items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="font-mono text-sm font-semibold">{header?.external_id ?? id}</div>
            <div className="text-xs text-muted-foreground">
              {header?.package_weight_display ?? "1.2 kg"} • Status: <span className="font-mono text-foreground">{header?.status ?? "active"}</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const text = encodeURIComponent(`ORCA Logistics Alert: Operational notice for waybill ${header?.external_id ?? id}. Assigned driver: ${header?.driver_name ?? "Courier"}. Status: ${header?.status ?? "active"}.`)
                window.open(`https://wa.me/?text=${text}`, "_blank")
              }}
            >
              Contact Courier
            </Button>
            {openAlert ? (
              <Button size="sm" variant="outline" disabled={acking} onClick={acknowledge}>
                {acking ? "Saving" : "Acknowledge"}
              </Button>
            ) : null}
          </div>
        </div>

        {courierIdentity || header?.route_summary ? (
          <div className="space-y-2 pt-2 border-t text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-muted-foreground block text-[10px] uppercase font-semibold">Courier & Vehicle</span>
                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                  <span className="font-medium text-foreground">{courierIdentity || "Assigned Driver"}</span>
                  {header?.courier_role ? (
                    <span className="inline-flex items-center rounded border px-1 py-0 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {header.courier_role === "FIRST_MILE" ? "Pick-Up" : header.courier_role === "LINEHAUL" ? "Linehaul" : "Last-Mile"}
                    </span>
                  ) : null}
                  {header?.courier_batch_size ? (
                    <span className="inline-flex items-center rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                      {header.courier_batch_size} pkgs on vehicle
                    </span>
                  ) : null}
                </div>
              </div>
              <div>
                <span className="text-muted-foreground block text-[10px] uppercase font-semibold">Assigned Route</span>
                <span className="font-medium text-foreground">{header?.route_summary ?? `${header?.origin_hub_id} ➔ ${header?.destination_zone}`}</span>
              </div>
            </div>

            {header?.active_manifest && header.active_manifest.length > 1 ? (
              <div className="mt-2 rounded-md border bg-muted/40 p-2.5">
                <div className="flex items-center justify-between pb-1.5 border-b mb-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Active Vehicle Manifest ({header.active_manifest.length} Shipments)
                  </span>
                  <span className="text-[10px] text-muted-foreground">Driver Batch Run</span>
                </div>
                <div className="space-y-1.5 max-h-[120px] overflow-y-auto pr-1">
                  {header.active_manifest.map((item) => (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between gap-1.5 rounded px-2 py-1 text-[11px] ${
                        item.is_current ? "bg-background font-semibold border shadow-2xs" : "hover:bg-background/60"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-[10px] text-foreground truncate">{item.external_id ?? item.id.slice(0, 8)}</span>
                        <span className="text-[10px] text-muted-foreground">{item.package_weight_display}</span>
                        {item.is_most_critical ? (
                          <span className="inline-flex items-center rounded bg-red-100 px-1 py-0 text-[8px] font-bold uppercase tracking-wider text-red-800 dark:bg-red-950 dark:text-red-200">
                            Critical SLA
                          </span>
                        ) : null}
                      </div>
                      <div className="text-right text-[10px] text-muted-foreground shrink-0">
                        {item.destination_zone.split(",")[0]}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      <Tabs value={tab} onValueChange={onTab} className="flex flex-1 flex-col min-h-0">
        <TabsList className="mx-4 mt-3 grid grid-cols-3">
          <TabsTrigger value="custody">Custody</TabsTrigger>
          <TabsTrigger value="risk">Risk</TabsTrigger>
          <TabsTrigger value="remediate">Remediate</TabsTrigger>
        </TabsList>
        <TabsContent value="custody" className="flex-1 min-h-0 overflow-y-auto p-4">
          <CustodyTab id={id} />
        </TabsContent>
        <TabsContent value="risk" className="flex-1 min-h-0 overflow-y-auto p-4">
          {tab === "risk" ? <RiskTab id={id} /> : null}
        </TabsContent>
        <TabsContent value="remediate" className="flex-1 min-h-0 overflow-y-auto p-4">
          {tab === "remediate" ? <RemediateTab id={id} /> : null}
        </TabsContent>
      </Tabs>
    </div>
  )
}
