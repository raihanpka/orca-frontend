"use client"

import { useState } from "react"
import useSWR, { mutate } from "swr"

import { Button } from "@/components/ui/button"

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { apiFetch } from "@/lib/api"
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
  const { data: header } = useSWR<{ external_id?: string | null; status: string }>(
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

  return (
    <div className="flex flex-1 flex-col min-h-0">
      <div className="flex items-center justify-between gap-2 px-4 py-2 border-b text-sm text-muted-foreground">
        <span>{header?.external_id ?? id} ({header?.status ?? "loading"})</span>
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const text = encodeURIComponent(`ORCA Alert: Operational update for waybill ${header?.external_id ?? id}. Status: ${header?.status ?? "active"}.`)
              window.open(`https://wa.me/?text=${text}`, "_blank")
            }}
          >
            Dispatch WA
          </Button>
          {openAlert ? (
            <Button size="sm" variant="outline" disabled={acking} onClick={acknowledge}>
              {acking ? "Saving" : "Acknowledge"}
            </Button>
          ) : null}
        </div>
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
