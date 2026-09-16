export default function CopilotPage() {
  // Honest empty state. No mock chat until backend Task 11 lands.
  // Layout reserves thread plus context panel slots per Task 10 spec.
  return (
    <div className="@container/main flex flex-1 flex-col gap-4 p-4 lg:p-6 min-h-screen">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">Ops Copilot</h1>
        <p className="text-sm text-muted-foreground">Grounded answers plus approval cards.</p>
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <div role="status" className="text-center py-16 border rounded-md xl:col-span-2">
          <p className="text-sm font-medium">Thread: copilot not wired yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Needs POST /agent/ask plus GET /agent/tools from backend Task 11.
          </p>
        </div>
        <div role="status" className="text-center py-16 border rounded-md">
          <p className="text-sm font-medium">Context: no waybill selected</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Interrupts resolve via POST /agent/interrupts and resolve once wired.
          </p>
        </div>
      </div>
    </div>
  )
}
