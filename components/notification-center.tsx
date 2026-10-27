"use client"

import { useState } from "react"
import useSWR from "swr"
import { BellIcon, TriangleAlertIcon, CheckCircle2Icon, ExternalLinkIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { apiFetch, type RecentAlert } from "@/lib/api"
import { formatDateTime, toTitleCase } from "@/lib/utils"
import { useWaybill } from "@/store/waybill"

export function NotificationCenter() {
  const [open, setOpen] = useState(false)
  const openWaybill = useWaybill((s) => s.open)

  const { data, mutate } = useSWR<{ alerts: RecentAlert[] }>(
    "/alerts/recent",
    apiFetch,
    { refreshInterval: 15000, revalidateOnFocus: false, dedupingInterval: 10000, fallbackData: { alerts: [] } }
  )

  const alerts = data?.alerts ?? []
  const highRiskAlerts = alerts.filter((a) => a.sla_risk_score >= 70 && a.status !== "acknowledged")
  const count = highRiskAlerts.length

  async function handleAcknowledge(alertId: string, shipmentId: string, alreadyAcknowledged = false) {
    if (!alreadyAcknowledged) {
      try {
        await apiFetch(`/alerts/${alertId}/acknowledge`, {
          method: "POST",
          body: JSON.stringify({ acknowledged_by: "dispatcher" }),
        })
        await mutate()
      } catch {
        // Keep optimistic or revalidate
      }
    }
    openWaybill(shipmentId)
    setOpen(false)
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            className="relative gap-1.5 sm:gap-2 px-2.5 sm:px-3 border-primary/30 text-primary hover:bg-primary/10 hover:text-primary transition-all active:scale-95"
            aria-label={`Notifications, ${count} critical`}
          />
        }
      >
        <BellIcon className="h-4 w-4" aria-hidden />
        <span className="hidden sm:inline text-xs font-semibold">Alerts</span>
        {count > 0 ? (
          <Badge
            variant="destructive"
            className="h-4.5 min-w-4.5 px-1.5 text-[10px] font-bold tabular-nums"
          >
            {count}
          </Badge>
        ) : null}
      </SheetTrigger>
      <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col">
        <SheetHeader className="p-4 pr-12 border-b">
          <div className="flex items-center justify-between">
            <SheetTitle className="text-base font-semibold">Operational Alerts</SheetTitle>
            <Badge variant={count > 0 ? "destructive" : "secondary"} className="text-xs">
              {count} High Risk
            </Badge>
          </div>
          <SheetDescription className="text-xs text-muted-foreground">
            Critical SLA risk events and intervention triggers requiring dispatcher attention.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {alerts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
              <CheckCircle2Icon className="h-8 w-8 text-emerald-500 mb-2 opacity-80" />
              <p className="text-sm font-medium">All Clear</p>
              <p className="text-xs">No active anomalies or critical SLA breaches detected.</p>
            </div>
          ) : (
            alerts.map((alert) => {
              const isAck = alert.status === "acknowledged"
              const isHigh = alert.sla_risk_score >= 70 && !isAck
              return (
                <div
                  key={alert.id}
                  className={`flex flex-col gap-2 p-3 rounded-lg border transition-colors ${
                    isAck
                      ? "border-emerald-500/20 bg-emerald-500/5 dark:bg-emerald-950/15"
                      : isHigh
                      ? "border-red-500/30 bg-red-500/5 dark:bg-red-950/20"
                      : "border-border bg-card"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {isAck ? (
                        <CheckCircle2Icon className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden />
                      ) : (
                        <TriangleAlertIcon
                          className={`h-4 w-4 shrink-0 ${isHigh ? "text-red-600 dark:text-red-400" : "text-amber-500"}`}
                          aria-hidden
                        />
                      )}
                      <span className="font-mono text-xs font-bold">
                        {alert.external_id ?? alert.shipment_id.slice(0, 8)}
                      </span>
                      {isAck && (
                        <Badge
                          variant="outline"
                          className="text-[9px] font-semibold text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0 h-4"
                        >
                          Acknowledged
                        </Badge>
                      )}
                    </div>
                    <Badge
                      variant={isAck ? "outline" : isHigh ? "destructive" : "outline"}
                      className="text-[10px] font-semibold uppercase tracking-wider"
                    >
                      Risk {alert.sla_risk_score.toFixed(0)}
                    </Badge>
                  </div>

                  <p className="text-xs text-foreground/90 font-medium">
                    {toTitleCase(alert.intervention || alert.alert_type)}
                  </p>

                  <div className="flex items-center justify-between pt-1 border-t border-border/40 text-[11px] text-muted-foreground">
                    <span>{formatDateTime(alert.created_at)}</span>
                    <Button
                      variant="ghost"
                      size="xs"
                      className="h-6 gap-1 text-[11px] text-primary hover:text-primary font-medium"
                      onClick={() => handleAcknowledge(alert.id, alert.shipment_id, isAck)}
                    >
                      {isAck ? "Inspect" : "Remediate"}
                      <ExternalLinkIcon className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
