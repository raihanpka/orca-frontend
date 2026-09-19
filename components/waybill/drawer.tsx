"use client"

import { useState } from "react"
import useSWR, { mutate } from "swr"
import { MapPinIcon, TruckIcon, ChevronDownIcon, ChevronUpIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useIsMobile } from "@/hooks/use-mobile"
import { apiFetch, type ShipmentDetail } from "@/lib/api"
import { useWaybill } from "@/store/waybill"
import { CustodyTab } from "./custody-tab"
import { RemediateTab } from "./remediate-tab"
import { RiskTab } from "./risk-tab"
import { resolveCarrierAndDriver, formatHubName, toTitleCase, formatStatus } from "@/lib/utils"

export function WaybillDrawer() {
  // Drawer shell mounted once, tabs fetch on open only.
  const selectedId = useWaybill((s) => s.selectedId)
  const isDrawerOpen = useWaybill((s) => s.isDrawerOpen)
  const close = useWaybill((s) => s.close)
  const [tab, setTab] = useState("custody")

  const isMobile = useIsMobile()

  const HeaderContent = (
    <>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {isMobile ? (
            <DialogTitle className="font-mono text-sm tracking-tight font-bold">{selectedId ?? ""}</DialogTitle>
          ) : (
            <SheetTitle className="font-mono text-sm tracking-tight font-bold">{selectedId ?? ""}</SheetTitle>
          )}
          <Badge variant="outline" className="font-mono text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
            ORCA TELEMETRY
          </Badge>
        </div>
      </div>
      {isMobile ? (
        <DialogDescription className="text-xs text-muted-foreground">
          Multi-hop chain of custody, LightGBM v3.0 Isotonic diagnostics, and Pareto reroute.
        </DialogDescription>
      ) : (
        <SheetDescription className="text-xs text-muted-foreground">
          Multi-hop chain of custody, LightGBM v3.0 Isotonic diagnostics, and Pareto reroute.
        </SheetDescription>
      )}
    </>
  )

  if (isMobile) {
    return (
      <Dialog open={isDrawerOpen && selectedId !== null} onOpenChange={(isOpen) => { if (!isOpen) close() }}>
        <DialogContent className="w-[95vw] max-w-[96vw] p-0 gap-0 shadow-2xl flex flex-col h-[90dvh] overflow-hidden rounded-2xl">
          <DialogHeader className="p-3.5 pr-14 border-b bg-card/70 shrink-0 text-left">
            {HeaderContent}
          </DialogHeader>
          {selectedId !== null ? <DrawerBody id={selectedId} tab={tab} onTab={setTab} onClose={close} /> : null}
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Sheet open={isDrawerOpen && selectedId !== null} onOpenChange={(isOpen) => { if (!isOpen) close() }}>
      <SheetContent side="right" className="w-full sm:w-[780px] md:w-[840px] lg:w-[920px] max-w-[96vw] p-0 gap-0 border-l border-border/80 shadow-2xl flex flex-col h-full overflow-hidden">
        <SheetHeader className="p-3.5 pr-14 border-b bg-card/70 shrink-0 text-left">
          {HeaderContent}
        </SheetHeader>
        {selectedId !== null ? <DrawerBody id={selectedId} tab={tab} onTab={setTab} onClose={close} /> : null}
      </SheetContent>
    </Sheet>
  )
}

function DrawerBody({
  id,
  tab,
  onTab,
  onClose,
}: {
  id: string
  tab: string
  onTab: (t: string) => void
  onClose: () => void
}) {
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
  const [isManifestExpanded, setIsManifestExpanded] = useState(false)

  // Acknowledges active critical SLA alert.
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
  const { partnerName, driverName } = header
    ? resolveCarrierAndDriver({
        external_id: header.external_id,
        partner_name: header.partner_name,
        driver_name: header.driver_name,
        vehicle_plate: header.vehicle_plate,
        id: header.id,
      })
    : { partnerName: "Fleet Logistics", driverName: "Assigned Driver" }
  const courierIdentity = [partnerName, driverName, header?.vehicle_plate].filter(Boolean).join(" • ")

  return (
    <div className="flex flex-1 flex-col min-h-0 overflow-y-auto">
      {/* Waybill Status & Quick Actions Bar */}
      <div className="flex flex-col gap-2 p-3.5 border-b bg-card shrink-0">
        <div className="flex items-center justify-between gap-2 flex-wrap sm:flex-nowrap">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-semibold text-foreground truncate">
                {header?.external_id ?? id}
              </span>
              <Badge variant="outline" className="text-[10px] font-medium">
                {formatStatus(header?.status ?? "active")}
              </Badge>
            </div>
            <div className="text-xs text-muted-foreground">
              Weight: <span className="font-medium text-foreground">{header?.package_weight_display ?? "1.2 kg"}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1.5"
              onClick={onClose}
              title="Close drawer and focus on main map"
            >
              <MapPinIcon className="h-3.5 w-3.5 text-primary" /> Locate on Map
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => {
                const text = encodeURIComponent(`ORCA Logistics Alert: Operational notice for waybill ${header?.external_id ?? id}. Assigned driver: ${driverName}. Status: ${formatStatus(header?.status ?? "active")}.`)
                window.open(`https://wa.me/?text=${text}`, "_blank")
              }}
            >
              Contact Courier
            </Button>
            {openAlert ? (
              <Button size="sm" variant="outline" className="h-7 text-xs" disabled={acking} onClick={acknowledge}>
                {acking ? "Saving" : "Acknowledge"}
              </Button>
            ) : null}
          </div>
        </div>

        {/* Courier & Assigned Route Strip */}
        {courierIdentity || header?.route_summary ? (
          <div className="pt-2 border-t text-xs space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <span className="text-muted-foreground block text-[10px] uppercase font-semibold">Courier & Vehicle</span>
                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                  <span className="font-medium text-foreground">{courierIdentity}</span>
                  {header?.courier_role ? (
                    <span className="inline-flex items-center rounded border px-1 py-0 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {header.courier_role === "FIRST_MILE" ? "Pick-Up" : header.courier_role === "LINEHAUL" ? "Linehaul" : "Last-Mile"}
                    </span>
                  ) : null}
                </div>
              </div>
              <div>
                <span className="text-muted-foreground block text-[10px] uppercase font-semibold">Assigned Route</span>
                <span className="font-medium text-foreground block truncate">
                  {header?.route_summary && header.route_summary !== "N/A ➔ N/A"
                    ? toTitleCase(header.route_summary)
                    : `${formatHubName(header?.origin_hub_id) || "Origin DC"} ➔ ${header?.destination_zone ? toTitleCase(header.destination_zone) : "Destination"}`}
                </span>
              </div>
            </div>

            {/* Collapsible Active Vehicle Manifest */}
            {header?.active_manifest && header.active_manifest.length > 1 ? (
              <div className="rounded-lg border bg-muted/30 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setIsManifestExpanded(!isManifestExpanded)}
                  className="w-full flex items-center justify-between p-2 text-left hover:bg-muted/50 transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <TruckIcon className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="text-[11px] font-semibold text-foreground truncate">
                      Active Vehicle Manifest ({header.active_manifest.length} Shipments on vehicle)
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[10px] text-muted-foreground font-medium shrink-0">
                    <span>{isManifestExpanded ? "Collapse" : "Expand"}</span>
                    {isManifestExpanded ? <ChevronUpIcon className="h-3 w-3" /> : <ChevronDownIcon className="h-3 w-3" />}
                  </div>
                </button>

                {isManifestExpanded && (
                  <div className="border-t p-2 space-y-1.5 max-h-[160px] overflow-y-auto">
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
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Sticky Tabs Bar & Unified Scrolling Content */}
      <Tabs value={tab} onValueChange={onTab} className="flex flex-col flex-1">
        <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-md px-4 py-2 border-b">
          <TabsList className="w-full grid grid-cols-3">
            <TabsTrigger value="custody">Custody</TabsTrigger>
            <TabsTrigger value="risk">Risk</TabsTrigger>
            <TabsTrigger value="remediate">Remediate</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="custody" className="p-4 m-0 focus-visible:outline-none">
          <CustodyTab id={id} />
        </TabsContent>
        <TabsContent value="risk" className="p-4 m-0 focus-visible:outline-none">
          {tab === "risk" ? <RiskTab id={id} /> : null}
        </TabsContent>
        <TabsContent value="remediate" className="p-4 m-0 focus-visible:outline-none">
          {tab === "remediate" ? <RemediateTab id={id} /> : null}
        </TabsContent>
      </Tabs>
    </div>
  )
}
