import Link from "next/link"
import { CompassIcon, MapIcon } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function NotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-background px-4 text-center py-24">
      <div className="relative mb-8">
        <div className="absolute -inset-4 rounded-full bg-primary/10 animate-pulse blur-xl" />
        <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-primary/20 text-primary border border-primary/30 shadow-2xl">
          <MapIcon className="h-10 w-10 opacity-80" />
        </div>
        <div className="absolute -bottom-2 -right-2 flex h-10 w-10 items-center justify-center rounded-full bg-background border border-border shadow-sm">
          <CompassIcon className="h-5 w-5 text-muted-foreground" />
        </div>
      </div>
      
      <h1 className="text-3xl font-extrabold text-foreground tracking-tight sm:text-4xl">
        404 - Area Not Mapped
      </h1>
      <p className="mt-4 text-muted-foreground max-w-[450px] text-sm leading-relaxed">
        The logistics node or route you are looking for does not exist in the active fleet registry. It might have been rerouted or removed.
      </p>

      <div className="mt-10">
        <Button render={<Link href="/" />} className="gap-2 font-bold px-8 shadow-sm">
          Return to Mission Control
        </Button>
      </div>
    </div>
  )
}
