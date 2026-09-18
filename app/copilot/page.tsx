import { redirect } from "next/navigation"

export default function CopilotPage() {
  // Ops Copilot is globally accessible via the floating trigger across all operational views.
  redirect("/")
}
