"use client"

import { useEffect } from "react"
import { AlertTriangleIcon, RefreshCwIcon, HomeIcon } from "lucide-react"
import { Button } from "@/components/ui/button"

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    // Log the error to an error reporting service in production
    console.error("Global Error Boundary caught an error:", error)
  }, [error])

  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-background px-4 text-center py-24">
      <div className="flex h-20 w-20 items-center justify-center rounded-full bg-destructive/10 text-destructive mb-6">
        <AlertTriangleIcon className="h-10 w-10" />
      </div>
      <h1 className="text-2xl font-bold text-foreground tracking-tight sm:text-3xl">
        Application Error
      </h1>
      <p className="mt-4 text-muted-foreground max-w-[500px] text-sm leading-relaxed">
        We apologize, but ORCA Dashboard encountered an unexpected error while processing your request. Our telemetry has logged this issue.
      </p>
      
      <div className="mt-4 p-4 rounded-xl bg-muted/30 border border-border/50 max-w-[500px] w-full text-left overflow-hidden">
        <p className="text-xs font-mono text-muted-foreground truncate" title={error.message}>
          <span className="font-bold text-foreground">Error Details:</span> {error.message || "Unknown rendering error"}
        </p>
        {error.digest && (
          <p className="text-[10px] font-mono text-muted-foreground mt-1">
            Digest ID: {error.digest}
          </p>
        )}
      </div>

      <div className="mt-8 flex items-center justify-center gap-4">
        <Button onClick={() => reset()} className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm">
          <RefreshCwIcon className="h-4 w-4" />
          Recover Session
        </Button>
        <Button variant="outline" onClick={() => window.location.href = "/"} className="gap-2">
          <HomeIcon className="h-4 w-4" />
          Back to Dashboard
        </Button>
      </div>
    </div>
  )
}
