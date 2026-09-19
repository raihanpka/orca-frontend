"use client"

import { useState, useRef, useEffect, useMemo, type ReactNode } from "react"
import {
  SparklesIcon,
  XIcon,
  SendIcon,
  BotIcon,
  ExternalLinkIcon,
  RotateCcwIcon,
  CheckCircle2Icon,
  DatabaseIcon,
  ShieldAlertIcon,
  CompassIcon,
  MessageCircleIcon,
  AlertTriangleIcon,
  ActivityIcon,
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

type SuggestionItem = {
  label: string
  prompt: string
  icon: string
}

const SUGGESTED_PROMPTS: SuggestionItem[] = [
  { label: "High Delay Risk", prompt: "Which shipments have high delay risk?", icon: "🚨" },
  { label: "Hub Bottlenecks", prompt: "Summarize hub dwell time bottlenecks", icon: "⏱" },
  { label: "Carbon Savings", prompt: "What is our today GLEC carbon savings?", icon: "🌱" },
  { label: "Kondisi Hub Cakung", prompt: "Bagaimana kondisi Hub Cakung?", icon: "📍" },
  { label: "Waybill Custody Gaps", prompt: "Show custody gaps for high-risk waybills", icon: "🔍" },
  { label: "Carrier Trust Ranking", prompt: "Which carrier has the lowest trust score?", icon: "🚚" },
  { label: "Pengiriman Paling Buruk", prompt: "apa yang paling buruk id nya", icon: "⚠️" },
  { label: "Pareto Reroute", prompt: "Recommend Pareto reroute for critical orders", icon: "⚡" },
  { label: "Traffic & SLA Risk", prompt: "Bagaimana kondisi traffic dan resiko SLA Jabodetabek hari ini?", icon: "🗺️" },
]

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

// Regex to capture **bold** or AWB Waybill IDs (e.g. GRB-INS-CKR3163, BLI-FAS-BKS8826)
const WAYBILL_OR_BOLD_REGEX = /(\*\*[^*]+\*\*|[A-Z]{3}-[A-Z]{3}-[A-Z0-9]{4,8})/g

function FormattedText({
  text,
  onWaybillClick,
}: {
  text: string
  onWaybillClick: (id: string) => void
}) {
  const paragraphs = useMemo(() => text.split("\n\n"), [text])

  return (
    <div className="space-y-2 text-foreground">
      {paragraphs.map((para, pIdx) => {
        const lines = para.split("\n")
        return (
          <div key={pIdx} className="space-y-1">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim()
              const isBullet = trimmed.startsWith("•") || trimmed.startsWith("-") || trimmed.startsWith("* ")
              const cleanLine = isBullet ? trimmed.replace(/^([•\-\*]\s*)/, "") : line

              const parts = cleanLine.split(WAYBILL_OR_BOLD_REGEX)

              const content = parts.map((part, idx) => {
                if (!part) return null
                if (part.startsWith("**") && part.endsWith("**")) {
                  return (
                    <strong key={idx} className="font-semibold text-foreground">
                      {part.slice(2, -2)}
                    </strong>
                  )
                }
                if (/^[A-Z]{3}-[A-Z]{3}-[A-Z0-9]{4,8}$/.test(part)) {
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onWaybillClick(part)
                      }}
                      className="inline-flex items-center gap-1 font-mono font-bold text-[11px] px-1.5 py-0.5 rounded bg-primary/10 text-primary hover:bg-primary/20 border border-primary/25 transition-all mx-0.5 align-baseline select-none active:scale-95"
                      title={`Inspect waybill ${part} in drawer`}
                    >
                      <span>{part}</span>
                      <ExternalLinkIcon className="h-2.5 w-2.5 opacity-70" />
                    </button>
                  )
                }
                return <span key={idx}>{part}</span>
              })

              if (isBullet) {
                return (
                  <div key={lIdx} className="flex items-start gap-1.5 pl-1">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-primary/70 shrink-0" />
                    <span className="flex-1 leading-relaxed text-foreground">{content}</span>
                  </div>
                )
              }

              return (
                <p key={lIdx} className="leading-relaxed text-foreground">
                  {content}
                </p>
              )
            })}
          </div>
        )
      })}
    </div>
  )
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
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const suggestionsScrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }
  }, [messages, isOpen])

  function handleResetChat() {
    setMessages([
      {
        role: "agent",
        text: "Hello, I am ORCA Decision Intelligence Copilot. I monitor delivery streams, explain LightGBM risk factors, and simulate NSGA-II rerouting alternatives. How can I assist dispatch today?",
      },
    ])
    setPending(null)
    setSendError(null)
    setInput("")
  }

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
            onClick={() => setIsOpen(true)}
            className="group flex items-center gap-2.5 rounded-full bg-primary hover:bg-primary/95 px-4 py-2.5 text-primary-foreground shadow-lg shadow-primary/25 border border-primary/30 transition-all hover:scale-[1.03] active:scale-[0.97]"
            aria-label="Open ORCA Intelligence Copilot"
          >
            <div className="relative">
              <SparklesIcon className="h-4 w-4 text-primary-foreground group-hover:rotate-12 transition-transform" />
              <span className="absolute -top-1 -right-1 flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
            </div>
            <span className="text-xs font-bold tracking-wide">ORCA Copilot</span>
            <span className="rounded-full bg-white/20 px-1.5 py-0.2 text-[9px] font-extrabold uppercase tracking-wider text-white">
              AI
            </span>
          </button>
        )}
      </div>

      {/* Slide-Over Floating Chat Panel */}
      {isOpen && (
        <div className="fixed bottom-6 right-6 z-50 flex h-[620px] max-h-[88vh] w-[460px] max-w-[94vw] flex-col rounded-2xl border border-border/80 bg-card/95 backdrop-blur-md shadow-2xl transition-all duration-300 overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-border/80 px-4 py-3 bg-card/95 backdrop-blur-md rounded-t-2xl">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20 shadow-2xs">
                <BotIcon className="h-4.5 w-4.5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                    ORCA Ops Copilot
                  </h3>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 text-[9px] font-bold text-emerald-700 dark:text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Live v3.0
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground">Autonomous Decision Intelligence · Jabodetabek Fleet</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleResetChat}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                title="Reset conversation"
                aria-label="Reset conversation"
              >
                <RotateCcwIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                title="Close copilot"
                aria-label="Close copilot"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Active Context Banner if a Waybill is selected */}
          {selectedWaybillId ? (
            <div className="flex items-center justify-between bg-primary/5 px-3.5 py-1.5 text-[11px] border-b border-primary/15">
              <span className="text-foreground/90 truncate">
                Context Waybill: <strong className="font-mono text-primary font-bold">{selectedWaybillId}</strong>
              </span>
              <button
                type="button"
                onClick={() => openWaybill(selectedWaybillId)}
                className="text-primary font-semibold hover:underline flex items-center gap-1 shrink-0 transition-colors"
              >
                Inspect <ExternalLinkIcon className="h-3 w-3" />
              </button>
            </div>
          ) : null}

          {/* Messages Container */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs bg-muted/15">
            {messages.map((msg, index) => {
              const isUser = msg.role === "user"
              return (
                <div key={index} className={`flex gap-2.5 ${isUser ? "justify-end" : "justify-start"}`}>
                  {!isUser && (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20 text-xs font-bold mt-0.5 shadow-2xs">
                      <BotIcon className="h-3.5 w-3.5" />
                    </div>
                  )}
                  <div
                    className={`max-w-[86%] rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-xs transition-all ${
                      isUser
                        ? "bg-primary text-primary-foreground rounded-br-xs font-medium"
                        : "bg-card text-foreground border border-border/80 rounded-tl-xs"
                    }`}
                  >
                    {msg.text ? (
                      isUser ? (
                        <p className="whitespace-pre-wrap">{msg.text}</p>
                      ) : (
                        <FormattedText text={msg.text} onWaybillClick={openWaybill} />
                      )
                    ) : (
                      <span className="flex gap-1.5 py-1.5 items-center">
                        <span className="h-2 w-2 rounded-full bg-primary/70 animate-bounce" />
                        <span className="h-2 w-2 rounded-full bg-primary/70 animate-bounce [animation-delay:0.15s]" />
                        <span className="h-2 w-2 rounded-full bg-primary/70 animate-bounce [animation-delay:0.3s]" />
                      </span>
                    )}

                    {/* WhatsApp courier link */}
                    {msg.waLink && (
                      <div className="mt-2.5 pt-2 border-t border-border">
                        <a
                          href={msg.waLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-semibold shadow-xs transition-all active:scale-95"
                        >
                          <MessageCircleIcon className="h-3.5 w-3.5" />
                          <span>Open Courier WhatsApp Dispatch</span>
                        </a>
                      </div>
                    )}

                    {/* Verified Grounding Evidence */}
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="mt-3 pt-2 border-t border-border/70 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                          <DatabaseIcon className="h-3 w-3 text-primary" />
                          <span>Grounding Provenance</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {msg.citations.map((cite, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 font-mono text-[10px] bg-muted/60 text-foreground/80 px-2 py-0.5 rounded border border-border select-none"
                            >
                              <CheckCircle2Icon className="h-2.5 w-2.5 text-emerald-600" />
                              {cite}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Tool Calls & Subagents Trace */}
                    {((msg.toolCalls && msg.toolCalls.length > 0) || (msg.subagents && msg.subagents.length > 0)) && (
                      <div className="mt-2.5 pt-2 border-t border-border/60 flex flex-wrap items-center gap-1.5 text-[10px]">
                        {msg.toolCalls?.map((call) => (
                          <span
                            key={call.id}
                            className="inline-flex items-center gap-1 font-mono bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded border border-emerald-500/20"
                          >
                            <ActivityIcon className="h-2.5 w-2.5" />
                            {call.name}
                          </span>
                        ))}
                        {msg.subagents?.map((sa) => (
                          <span
                            key={sa.id}
                            className="inline-flex items-center gap-1 bg-muted/70 text-muted-foreground px-2 py-0.5 rounded border border-border font-medium"
                          >
                            <BotIcon className="h-2.5 w-2.5 text-primary" />
                            {sa.name}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Quick action buttons attached to agent response */}
                    {msg.quickActions && msg.quickActions.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-border flex flex-wrap gap-1.5">
                        {msg.quickActions.map((action) => (
                          <Button
                            key={action.id}
                            size="xs"
                            variant="outline"
                            disabled={resolving}
                            onClick={() =>
                              action.tool === "open_drawer" && action.waybill_id
                                ? openWaybill(action.waybill_id)
                                : proposeInterrupt(action)
                            }
                            className="h-7 text-xs font-semibold gap-1.5 border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground shadow-2xs transition-all active:scale-95"
                          >
                            {action.tool === "open_drawer" ? (
                              <ExternalLinkIcon className="h-3 w-3" />
                            ) : action.tool === "reroute_waybill" ? (
                              <CompassIcon className="h-3 w-3" />
                            ) : (
                              <SendIcon className="h-3 w-3" />
                            )}
                            {action.label}
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}

            <div ref={messagesEndRef} />
          </div>

          {/* Pending HITL Authorization Banner */}
          {pending && (
            <div className="px-4 py-3 border-t border-amber-500/30 bg-amber-500/10 dark:bg-amber-950/30">
              <div className="flex items-start gap-2.5">
                <div className="p-1 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0">
                  <ShieldAlertIcon className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-amber-900 dark:text-amber-200">
                      Dispatcher Authorization Required
                    </span>
                    <span className="font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-500/20 px-1.5 py-0.2 rounded">
                      {pending.tool}
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90 mt-0.5">
                    Target waybill: <strong className="font-mono font-bold">{pending.waybill_id}</strong>. Authorize to apply state change to the fleet.
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <Button
                      size="xs"
                      disabled={resolving}
                      onClick={() => resolveInterrupt("approve")}
                      className="h-7 text-xs font-bold gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all active:scale-95"
                    >
                      <CheckCircle2Icon className="h-3.5 w-3.5" />
                      Approve &amp; Execute
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={resolving}
                      onClick={() => resolveInterrupt("reject")}
                      className="h-7 text-xs font-semibold border-amber-600/40 text-amber-900 dark:text-amber-200 hover:bg-amber-500/20 transition-all active:scale-95"
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Quick Action Suggestion Chips - Smooth Horizontal Scroll */}
          <div
            ref={suggestionsScrollRef}
            onWheel={(e) => {
              if (e.deltaY !== 0 && suggestionsScrollRef.current) {
                suggestionsScrollRef.current.scrollLeft += e.deltaY * 0.8
              }
            }}
            className="px-3.5 py-2 border-t border-border/80 bg-background/80 flex gap-2 overflow-x-auto no-scrollbar scroll-smooth select-none"
          >
            {SUGGESTED_PROMPTS.map((item, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleSend(item.prompt)}
                disabled={sending}
                className="shrink-0 flex items-center gap-1.5 rounded-full border border-border/90 bg-card hover:bg-primary/5 hover:border-primary/40 hover:text-primary px-3 py-1.5 text-xs font-medium text-foreground/90 transition-all shadow-2xs active:scale-95 whitespace-nowrap cursor-pointer"
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          {/* Input Box */}
          <div className="p-3 border-t border-border/80 bg-card/95 rounded-b-2xl">
            {sendError ? (
              <div className="flex items-center gap-1.5 text-[11px] text-destructive mb-2 px-1">
                <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{sendError}</span>
              </div>
            ) : null}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleSend()
              }}
              className="relative flex items-center"
            >
              <Input
                placeholder="Ask dispatch intelligence, check hub bottlenecks, or AWB..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={sending}
                className="h-10 text-xs pl-3 pr-10 rounded-xl bg-muted/40 border-border/90 focus-visible:ring-1 focus-visible:ring-primary focus-visible:border-primary text-foreground placeholder:text-muted-foreground shadow-2xs"
              />
              <Button
                type="submit"
                size="icon"
                disabled={!input.trim() || sending}
                className="absolute right-1.5 h-7 w-7 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground shadow-xs transition-all active:scale-95 disabled:opacity-30"
                aria-label="Send query"
              >
                <SendIcon className="h-3.5 w-3.5" />
              </Button>
            </form>
            <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] text-muted-foreground font-mono">
              <span>DeepSeek Reasoner · TreeSHAP Grounded</span>
              <span>Enter ↵</span>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
