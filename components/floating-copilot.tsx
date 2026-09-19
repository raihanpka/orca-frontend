"use client"

import { useState, useRef, useEffect } from "react"
import {
  SparklesIcon,
  XIcon,
  SendIcon,
  BotIcon,
  ExternalLinkIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { apiFetch, API_BASE, API_TOKEN } from "@/lib/api"
import { useWaybill } from "@/store/waybill"
import { mutate } from "swr"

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

type Subagent = {
  id: string
  name: string
  role: string
  status?: string
  summary?: string
}

type AskResponse = {
  answer: string
  citations: string[]
  model: string
  waybill_id: string | null
  risk_level: string | null
  note_id: string | null
  tool_calls?: ToolCall[]
  subagents?: Subagent[]
  quick_actions?: QuickAction[]
}

type AgentHistoryMessage = {
  role: "user" | "agent"
  content: string
}

type PendingInterrupt = {
  thread_id: string
  tool: string
  waybill_id: string
  status: string
}

type ResolveEffect = {
  applied: boolean
  recorded?: string
  waybill_id?: string
  wa_link?: string
  leg_plan_version?: number
  from_node?: string
  to_node?: string
  note?: string
}

type ChatMsg = {
  role: "user" | "agent"
  text: string
  citations?: string[]
  waybillId?: string | null
  toolCalls?: ToolCall[]
  subagents?: Subagent[]
  quickActions?: QuickAction[]
  waLink?: string
}

const SUGGESTED_PROMPT_POOL = [
  "Which shipments have high delay risk?",
  "Recommend Pareto reroute for critical orders",
  "Summarize hub dwell time bottlenecks",
  "What is our today GLEC carbon savings?",
  "Cek pengiriman paling berisiko hari ini",
  "Bagaimana kondisi Hub Cakung?",
  "Show custody gaps for a waybill",
  "Which carrier has the lowest trust score?",
]

function pickRandomPrompts(pool: string[], count: number): string[] {
  const shuffled = [...pool]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled.slice(0, count)
}

const INTERRUPT_DEFAULT_ARGS: Record<string, Record<string, string>> = {
  reroute_waybill: { reason: "Dispatcher-requested reroute from Ops Copilot" },
  notify_courier: { message: "Please provide a delivery ETA update." },
  escalate_to_ops: { reason: "Escalated from Ops Copilot" },
}

function parseSseEvent(block: string): { event: string; data: string } | null {
  let event = "message"
  const dataLines: string[] = []
  for (const line of block.split("\n")) {
    if (line.startsWith("event:")) event = line.slice(6).trim()
    else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim())
  }
  if (dataLines.length === 0) return null
  return { event, data: dataLines.join("\n") }
}

export function FloatingCopilot() {
  const [isOpen, setIsOpen] = useState(false)
  const selectedWaybillId = useWaybill((s) => s.selectedId)
  const openWaybill = useWaybill((s) => s.open)

  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: "agent",
      text: "Hello, I am ORCA Decision Intelligence Copilot. I monitor delivery streams, explain LightGBM risk factors, and simulate NSGA-II rerouting alternatives. How can I assist dispatch today?",
    },
  ])
  const [input, setInput] = useState("")
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingInterrupt | null>(null)
  const [resolving, setResolving] = useState(false)
  const [suggestions, setSuggestions] = useState<string[]>(() => pickRandomPrompts(SUGGESTED_PROMPT_POOL, 4))
  const messagesEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }
  }, [messages, isOpen])

  async function handleSend(textToSend?: string) {
    const text = (textToSend || input).trim()
    if (!text || sending) return

    setSending(true)
    setSendError(null)
    setMessages((prev) => [...prev, { role: "user", text }])
    if (!textToSend) setInput("")

    const history: AgentHistoryMessage[] = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.text,
    }))

    setMessages((prev) => [...prev, { role: "agent", text: "" }])

    const patchLast = (patch: Partial<ChatMsg>) => {
      setMessages((prev) => {
        const next = [...prev]
        next[next.length - 1] = { ...next[next.length - 1], ...patch }
        return next
      })
    }

    try {
      const response = await fetch(`${API_BASE}/agent/ask/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-Token": API_TOKEN },
        body: JSON.stringify({ message: text, waybill_id: selectedWaybillId || undefined, history }),
      })

      if (!response.ok || !response.body) {
        throw new Error(`API request failed: ${response.status}`)
      }
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ""
      let streamedText = ""

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const parts = buffer.split("\n\n")
        buffer = parts.pop() ?? ""
        for (const part of parts) {
          const evt = parseSseEvent(part)
          if (!evt) continue
          if (evt.event === "meta") {
            const meta = JSON.parse(evt.data) as AskResponse
            patchLast({
              citations: meta.citations,
              waybillId: meta.waybill_id,
              toolCalls: meta.tool_calls,
              subagents: meta.subagents,
              quickActions: meta.quick_actions,
            })
          } else if (evt.event === "token") {
            streamedText += JSON.parse(evt.data).text
            patchLast({ text: streamedText })
          }
        }
      }

      if (!streamedText) {
        setMessages((prev) => prev.slice(0, -1))
      }
    } catch (err) {
      setMessages((prev) => prev.slice(0, -1))
      setSendError(err instanceof Error ? err.message : "Failed to query Copilot agent")
    } finally {
      setSending(false)
    }
  }

  async function proposeInterrupt(action: QuickAction) {
    if (!action.waybill_id || !action.tool || resolving) return
    setResolving(true)
    setSendError(null)
    try {
      const args = INTERRUPT_DEFAULT_ARGS[action.tool] ?? {}
      const res = await apiFetch<{ thread_id: string; draft: { status: string; tool: string; waybill_id: string } }>(
        "/agent/interrupts",
        {
          method: "POST",
          body: JSON.stringify({ tool: action.tool, waybill_id: action.waybill_id, args }),
        }
      )
      setPending({ thread_id: res.thread_id, tool: action.tool, waybill_id: action.waybill_id, status: "pending" })
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Failed to propose action")
    } finally {
      setResolving(false)
    }
  }

  async function resolveInterrupt(decision: "approve" | "reject") {
    if (!pending) return
    setResolving(true)
    setSendError(null)
    try {
      const res = await apiFetch<{ effect?: ResolveEffect }>(`/agent/interrupts/${pending.thread_id}/resolve`, {
        method: "POST",
        body: JSON.stringify({ decision, actor: "dispatcher" }),
      })
      const effect = res.effect
      let text = `${decision === "approve" ? "Approved" : "Rejected"}: ${pending.tool} for ${pending.waybill_id}.`
      let waLink: string | undefined
      if (decision === "approve" && effect?.applied) {
        if (effect.wa_link) {
          waLink = effect.wa_link
          text += "\nWhatsApp dispatch link generated."
        } else if (effect.leg_plan_version) {
          text += `\nReroute applied: leg v${effect.leg_plan_version} (${effect.from_node ?? "origin"} → ${effect.to_node ?? "destination"}).`
        }
        if (pending.waybill_id) {
          mutate((key) => typeof key === "string" && key.startsWith("/shipments/") && !key.includes("active"))
        }
      } else if (decision === "reject") {
        text += "\nNo state change applied."
      }
      setMessages((prev) => [...prev, { role: "agent", text, waLink }])
      setPending(null)
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Failed to resolve action")
    } finally {
      setResolving(false)
    }
  }

  return (
    <>
      {/* Floating Trigger Button in Bottom-Right Corner */}
      <div className="fixed bottom-6 right-6 z-40">
        {!isOpen && (
          <button
            type="button"
            onClick={() => { setIsOpen(true); setSuggestions(pickRandomPrompts(SUGGESTED_PROMPT_POOL, 4)) }}
            className="group flex items-center gap-2.5 rounded-full bg-primary px-4 py-2.5 text-primary-foreground shadow-md ring-1 ring-primary/20 transition-all hover:scale-[1.02] active:scale-[0.98]"
            aria-label="Open ORCA Intelligence Copilot"
          >
            <SparklesIcon className="h-4 w-4 text-primary-foreground/90 group-hover:rotate-12 transition-transform" />
            <span className="text-xs font-semibold tracking-wide">ORCA Copilot</span>
            <Badge className="h-4 bg-white/20 text-[10px] text-white border-white/30 hover:bg-white/30">
              AI
            </Badge>
          </button>
        )}
      </div>

      {/* Slide-Over Floating Chat Panel */}
      {isOpen && (
        <div className="fixed bottom-6 right-6 z-50 flex h-[600px] max-h-[88vh] w-[460px] max-w-[94vw] flex-col rounded-2xl border bg-background/95 backdrop-blur-md shadow-lg transition-all duration-300">
          {/* Header */}
          <div className="flex items-center justify-between border-b px-4 py-3 bg-primary text-primary-foreground rounded-t-2xl">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/20 text-white border border-white/30">
                <BotIcon className="h-4 w-4" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-primary-foreground">ORCA Ops Copilot</h3>
                  <Badge className="h-4 bg-success text-[9px] text-success-foreground border-none hover:bg-success/90">
                    Live
                  </Badge>
                </div>
                <p className="text-[11px] text-primary-foreground/80">Autonomous Decision Intelligence</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
              aria-label="Close copilot"
            >
              <XIcon className="h-4 w-4" />
            </button>
          </div>

          {/* Active Context Banner if a Waybill is selected */}
          {selectedWaybillId ? (
            <div className="flex items-center justify-between bg-muted px-3 py-1.5 text-[11px] border-b border-border">
              <span className="text-foreground truncate">
                Focus Waybill: <strong className="font-mono">{selectedWaybillId}</strong>
              </span>
              <button
                type="button"
                onClick={() => openWaybill(selectedWaybillId)}
                className="text-primary font-medium hover:underline flex items-center gap-1 shrink-0 transition-colors"
              >
                Inspect <ExternalLinkIcon className="h-3 w-3" />
              </button>
            </div>
          ) : null}

          {/* Messages Container */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
            {messages.map((msg, index) => {
              const isUser = msg.role === "user"
              return (
                <div key={index} className={`flex gap-2.5 ${isUser ? "justify-end" : "justify-start"}`}>
                  {!isUser && (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">
                      AI
                    </span>
                  )}
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                      isUser
                        ? "bg-primary text-primary-foreground rounded-br-xs"
                        : "bg-primary/10 text-primary border border-primary/20 rounded-bl-xs"
                    }`}
                  >
                    {msg.text ? (
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                    ) : (
                      <span className="flex gap-1 py-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-primary/60 animate-bounce" />
                        <span className="h-1.5 w-1.5 rounded-full bg-primary/60 animate-bounce [animation-delay:0.15s]" />
                        <span className="h-1.5 w-1.5 rounded-full bg-primary/60 animate-bounce [animation-delay:0.3s]" />
                      </span>
                    )}

                    {msg.waLink && (
                      <a
                        href={msg.waLink}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1.5 inline-block text-[11px] font-medium text-primary underline hover:text-primary/80 break-all"
                      >
                        {msg.waLink}
                      </a>
                    )}

                    {/* Citations & Sources */}
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="mt-2 border-t border-primary/10 pt-1.5 text-[10px] text-primary/70 space-y-0.5">
                        <span className="font-semibold block text-primary">Verified Evidence:</span>
                        {msg.citations.map((cite, i) => (
                          <div key={i} className="truncate font-mono">
                            • {cite}
                          </div>
                        ))}
                      </div>
                    )}


                    {msg.toolCalls && msg.toolCalls.length > 0 && (
                      <div className="mt-2 border-t border-primary/10 pt-1.5 text-[10px] text-primary/70 space-y-0.5">
                        {msg.toolCalls.map((call) => (
                          <div key={call.id} className="font-mono">
                            ✓ {call.name} · {call.description}
                          </div>
                        ))}
                      </div>
                    )}
                    {msg.subagents && msg.subagents.length > 0 && (
                      <div className="mt-1.5 text-[10px] text-primary/60 space-y-0.5">
                        {msg.subagents.map((sa) => (
                          <div key={sa.id} className="font-mono">
                            {sa.name} — {sa.role}
                          </div>
                        ))}
                      </div>
                    )}
                    {msg.quickActions && msg.quickActions.length > 0 && (
                      <div className="mt-2 border-t border-primary/10 pt-1.5 flex flex-wrap gap-1.5">
                        {msg.quickActions.map((action) => (
                          <button
                            key={action.id}
                            type="button"
                            disabled={resolving}
                            onClick={() =>
                              action.tool === "open_drawer" && action.waybill_id
                                ? openWaybill(action.waybill_id)
                                : proposeInterrupt(action)
                            }
                            className="rounded-md border border-primary/30 bg-primary/5 px-2 py-1 text-[10px] font-medium text-primary hover:bg-primary/10 transition-colors disabled:opacity-50"
                          >
                            {action.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}

            <div ref={messagesEndRef} />
          </div>

          {pending && (
            <div className="px-3 py-2 border-t bg-amber-50/60">
              <div className="text-[11px] font-medium text-amber-800">
                Pending approval: {pending.tool} for {pending.waybill_id}
              </div>
              <div className="mt-1.5 flex gap-1.5">
                <button
                  type="button"
                  disabled={resolving}
                  onClick={() => resolveInterrupt("approve")}
                  className="rounded-md bg-emerald-600 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Approve
                </button>
                <button
                  type="button"
                  disabled={resolving}
                  onClick={() => resolveInterrupt("reject")}
                  className="rounded-md bg-slate-200 px-2.5 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-300 disabled:opacity-50"
                >
                  Reject
                </button>
              </div>
            </div>
          )}

          {/* Quick Action Suggestion Chips */}
          <div className="px-3 pt-2 pb-1 border-t bg-background/50 flex gap-1.5 overflow-x-auto no-scrollbar">
            {suggestions.map((prompt, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleSend(prompt)}
                disabled={sending}
                className="shrink-0 rounded-full border border-primary/20 bg-primary/5 px-2.5 py-1 text-[10px] text-primary/80 hover:bg-primary/10 hover:text-primary transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Input Box */}
          <div className="p-3 border-t bg-background">
            {sendError ? (
              <p className="text-[11px] text-destructive mb-1.5 px-1 truncate">
                {sendError}
              </p>
            ) : null}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleSend()
              }}
              className="flex items-center gap-2"
            >
              <Input
                placeholder="Ask dispatch intelligence..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={sending}
                className="h-9 text-xs"
              />
              <Button
                type="submit"
                size="sm"
                disabled={!input.trim() || sending}
                className="h-9 px-3 bg-primary hover:bg-primary/90 text-primary-foreground transition-all active:scale-95"
              >
                <SendIcon className="h-3.5 w-3.5" />
              </Button>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
