import { Loader2Icon } from "lucide-react"

export default function Loading() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-background px-4 min-h-[50vh]">
      <div className="flex flex-col items-center gap-4">
        <div className="relative flex h-16 w-16 items-center justify-center">
          <div className="absolute inset-0 rounded-full border-t-2 border-primary/20 animate-spin" />
          <Loader2Icon className="h-8 w-8 text-primary animate-spin" />
        </div>
        <div className="text-center">
          <p className="text-sm font-semibold text-foreground animate-pulse">Initializing ORCA Telemetry...</p>
          <p className="text-[11px] text-muted-foreground mt-1">Fetching fleet state from Redis spine</p>
        </div>
      </div>
    </div>
  )
}
