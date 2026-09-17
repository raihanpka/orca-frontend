"use client"

import { useState } from "react"
import useSWR from "swr"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { apiFetch } from "@/lib/api"
import { useWaybill } from "@/store/waybill"

type ToolCall = {
  id: string
  name: string
  description?: string
  status?: string
  result?: string
}

type QuickAction = {
  id: string
  label: string
  tool: string
  waybill_id?: string
  requires_approval?: boolean
}

type AskResponse = {
  answer: string
  citations: string[]
  model: string
  waybill_id: string | null
  risk_level: string | null
  note_id: string | null
  tool_calls?: ToolCall[]
  quick_actions?: QuickAction[]
}

type ChatMsg = {
  role: "user" | "agent"
  text: string
  citations?: string[]
  waybillId?: string | null
  toolCalls?: ToolCall[]
  quickActions?: QuickAction[]
}

const SUGGESTED = [
  "Why is this waybill risky?",
  "What are the top risk drivers?",
  "Should I reroute or escalate?",
]

export default function CopilotPage() {
  // Chat thread wired to POST /agent/ask, context panel opens the drawer.
  const open = useWaybill((s) => s.open)
  const [messages, setMessages] = useState<ChatMsg[]>([])
  const [input, setInput] = useState("")
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [interruptId, setInterruptId] = useState<string | null>(null)

  const { data: tools } = useSWR<{ tools: string[] }>(
    "/agent/tools",
    apiFetch,
    { revalidateOnFocus: false, dedupingInterval: 60000 }
  )

  async function send(text: string) {
    const trimmed = text.trim()
    if (!trimmed || sending) return
    setSending(true)
    setSendError(null)
    setMessages((prev) => [...prev, { role: "user", text: trimmed }])
    setInput("")
    try {
      const res = await apiFetch<AskResponse>("/agent/ask", {
        method: "POST",
        body: JSON.stringify({ message: trimmed }),
      })
      setMessages((prev) => [
        ...prev,
        {
          role: "agent",
          text: res.answer,
          citations: res.citations,
          waybillId: res.waybill_id,
          toolCalls: res.tool_calls,
          quickActions: res.quick_actions,
        },
      ])
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Send failed")
    } finally {
      setSending(false)
    }
  }

  async function proposeApprove(waybillId: string) {
    setSendError(null)
    try {
      const res = await apiFetch<{ thread_id: string }>("/agent/interrupts", {
        method: "POST",
        body: JSON.stringify({
          tool: "reroute_waybill",
          waybill_id: waybillId,
          args: {},
        }),
      })
      setInterruptId(res.thread_id)
      setMessages((prev) => [
        ...prev,
        {
          role: "agent",
          text: `Drafted reroute_waybill for ${waybillId.slice(0, 12)} (${res.thread_id}). Review in the drawer, then approve.`,
          waybillId,
        },
      ])
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Propose failed")
    }
  }

  const lastWaybill = [...messages].reverse().find((m) => m.waybillId)?.waybillId ?? null

  return (
    <div className="@container/main flex flex-1 flex-col gap-4 p-4 lg:p-6 min-h-screen">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">Ops Copilot</h1>
        <p className="text-sm text-muted-foreground">Grounded answers plus approval cards.</p>
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg">Thread</CardTitle>
            <CardDescription>Answers cite DB rows. Execution needs your approval.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {messages.length === 0 ? (
              <div role="status" className="text-center py-8">
                <p className="text-sm font-medium">Ask about a waybill</p>
                <p className="mt-1 text-sm text-muted-foreground">Include an AWB or shipment id. Try a suggestion below.</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {SUGGESTED.map((s) => (
                    <Button key={s} size="sm" variant="outline" onClick={() => send(s)}>
                      {s}
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              <ol className="space-y-3">
                {messages.map((m, i) => (
                  <li
                    key={i}
                    className={`border rounded-md p-3 ${m.role === "user" ? "bg-muted/40" : ""}`}
                  >
                    <p className="text-xs font-medium text-muted-foreground">
                      {m.role === "user" ? "Dispatcher" : "Copilot"}
                    </p>
                    <p className="mt-1 text-sm">{m.text}</p>
                    {m.citations && m.citations.length > 0 ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Sources: {m.citations.join(", ")}
                      </p>
                    ) : null}
                    {m.toolCalls && m.toolCalls.length > 0 ? (
                      <details className="mt-2 text-xs border rounded bg-muted/20 p-2 cursor-pointer">
                        <summary className="font-mono text-muted-foreground hover:text-foreground select-none">
                          Accessed {m.toolCalls.length} tool{m.toolCalls.length > 1 ? "s" : ""} ({m.toolCalls.map((t) => t.name).join(", ")})
                        </summary>
                        <div className="mt-2 space-y-1.5 pt-1.5 border-t">
                          {m.toolCalls.map((t) => (
                            <div key={t.id} className="flex items-center justify-between text-xs">
                              <span className="font-mono font-medium">{t.name}</span>
                              <span className="text-muted-foreground font-mono">{t.result ?? t.status ?? "executed"}</span>
                            </div>
                          ))}
                        </div>
                      </details>
                    ) : null}
                    {m.role === "agent" && (m.waybillId || (m.quickActions && m.quickActions.length > 0)) ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {m.quickActions && m.quickActions.length > 0 ? (
                          m.quickActions.map((action) => (
                            <Button
                              key={action.id}
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                if (action.tool === "open_drawer" && action.waybill_id) {
                                  open(action.waybill_id)
                                } else if (action.tool === "reroute_waybill" && action.waybill_id) {
                                  void proposeApprove(action.waybill_id)
                                } else if (action.tool === "notify_courier" && action.waybill_id) {
                                  const text = encodeURIComponent(`ORCA Alert: Immediate dispatch instructions for waybill ${action.waybill_id}. Please review assigned route.`)
                                  window.open(`https://wa.me/?text=${text}`, "_blank")
                                } else if (action.waybill_id) {
                                  open(action.waybill_id)
                                }
                              }}
                            >
                              {action.label}
                            </Button>
                          ))
                        ) : (
                          <>
                            <Button size="sm" variant="outline" onClick={() => open(m.waybillId as string)}>
                              Open drawer
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => proposeApprove(m.waybillId as string)}>
                              Propose reroute
                            </Button>
                          </>
                        )}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
            {sendError ? (
              <p role="alert" className="text-sm text-red-700">{sendError}</p>
            ) : null}
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                void send(input)
              }}
            >
              <Input
                aria-label="Ask copilot"
                placeholder="Ask with an AWB id, for example STUB-550e8400"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={sending}
              />
              <Button type="submit" disabled={sending || input.trim().length === 0}>
                {sending ? "Sending" : "Send"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Context</CardTitle>
            <CardDescription>Execution tools plus active waybill.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Approved tools</p>
              <p className="mt-1 font-mono text-xs">
                {(tools?.tools ?? ["notify_courier", "reroute_waybill", "escalate_to_ops"]).join(", ")}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Referenced waybill</p>
              {lastWaybill ? (
                <div className="mt-1 flex items-center gap-2">
                  <span className="font-mono text-xs">{lastWaybill.slice(0, 16)}</span>
                  <Button size="sm" variant="outline" onClick={() => open(lastWaybill)}>
                    Open
                  </Button>
                </div>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">No waybill selected yet.</p>
              )}
            </div>
            {interruptId ? (
              <p className="text-xs text-muted-foreground">Last draft: {interruptId}. Resolve it in the drawer.</p>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
