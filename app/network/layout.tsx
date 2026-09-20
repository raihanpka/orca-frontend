import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Hub Operations & Insights",
  description: "Multi-hub throughput, dwell times, carrier SLA scorecards, and carbon footprint telemetry.",
}

export default function NetworkLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
