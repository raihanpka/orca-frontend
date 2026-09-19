import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import type { ShipmentDetail } from "@/lib/api"

export function ShipmentDetailHeader({
  id,
  shipment,
  loading,
}: {
  id: string
  shipment?: ShipmentDetail
  loading: boolean
}) {
  return (
    <div>
      <Link
        href="/"
        className="inline-flex items-center text-sm text-primary hover:text-primary/80 hover:underline mb-4 font-medium transition-colors"
      >
        <ArrowLeftIcon className="mr-1.5 h-4 w-4" /> Back to Control Tower
      </Link>
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Shipment Detail</h1>
        {loading ? (
          <Skeleton className="h-6 w-36" />
        ) : (
          <Badge variant="outline" className="font-mono text-xs">
            {shipment?.external_id ?? id.slice(0, 8).toUpperCase()}
          </Badge>
        )}
        {shipment?.status && (
          <Badge
            className={
              shipment.status === "in_transit"
                ? "bg-primary/10 text-primary border border-primary/20"
                : "bg-muted text-muted-foreground border border-border"
            }
          >
            {shipment.status.replace("_", " ")}
          </Badge>
        )}
      </div>
      <p className="text-base text-muted-foreground mt-1 font-mono">{id}</p>
    </div>
  )
}
