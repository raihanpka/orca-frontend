"use client"

import { useState, useRef, useEffect, useMemo, useCallback } from "react"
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
  RefreshCwIcon,
  CpuIcon,
  ChevronDownIcon,
  ChevronUpIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { apiFetch, API_BASE, API_TOKEN } from "@/lib/api"
import { useWaybill } from "@/store/waybill"
import {
  useCopilotStore,
  type ToolCall,
  type QuickAction,
  type Subagent,
} from "@/store/copilot"
import { mutate } from "swr"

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
  interrupt?: PendingInterrupt | null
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

type SuggestionItem = {
  label: string
  prompt: string
  icon: string
}

const GENERAL_PROMPT_POOL: SuggestionItem[] = [
  { label: "High Delay Risk", prompt: "Which shipments have high delay risk?", icon: "🚨" },
  { label: "Hub Bottlenecks", prompt: "Summarize hub dwell time bottlenecks", icon: "⏱" },
  { label: "Carbon Savings", prompt: "What is our today GLEC carbon savings?", icon: "🌱" },
  { label: "Kondisi Hub Cakung", prompt: "Bagaimana kondisi Hub Cakung?", icon: "📍" },
  { label: "Custody Gaps", prompt: "Show custody gaps for high-risk waybills", icon: "🔍" },
  { label: "Carrier Trust", prompt: "Which carrier has the lowest trust score?", icon: "🚚" },
  { label: "Pengiriman Terburuk", prompt: "apa yang paling buruk id nya", icon: "⚠️" },
  { label: "Pareto Reroute", prompt: "Recommend Pareto reroute for critical orders", icon: "⚡" },
  { label: "Traffic & Kemacetan", prompt: "Bagaimana kondisi kemacetan Jabodetabek hari ini?", icon: "🗺️" },
]

const WAYBILL_PROMPT_POOL: SuggestionItem[] = [
  { label: "Audit Delay Factors", prompt: "Explain the LightGBM delay factors for this waybill", icon: "🔍" },
  { label: "Simulate Reroute", prompt: "Recommend an NSGA-II Pareto reroute alternative for this waybill", icon: "⚡" },
  { label: "Custody & Dwell", prompt: "Show custody gaps and dwell times for this waybill", icon: "📋" },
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

function TelemetryAuditCard({
  citations,
  toolCalls,
  subagents,
}: {
  citations?: string[]
  toolCalls?: ToolCall[]
  subagents?: Subagent[]
}) {
  const [expanded, setExpanded] = useState(false)
  const totalCount = (citations?.length ?? 0) + (toolCalls?.length ?? 0) + (subagents?.length ?? 0)
  if (totalCount === 0) return null

  return (
    <div className="mt-2.5 pt-2 border-t border-border/70 select-none">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="flex items-center justify-between w-full text-[10px] font-semibold text-muted-foreground hover:text-foreground py-1 px-1.5 rounded hover:bg-muted/60 transition-colors group"
      >
        <div className="flex items-center gap-1.5">
          <DatabaseIcon className="h-3 w-3 text-primary group-hover:scale-105 transition-transform" />
          <span>
            Reasoning &amp; Provenance ({citations?.length ?? 0} sources · {toolCalls?.length ?? 0} tools)
          </span>
        </div>
        <div className="flex items-center gap-1 text-[10px] font-mono text-primary group-hover:underline">
          <span>{expanded ? "Hide" : "Inspect"}</span>
          {expanded ? <ChevronUpIcon className="h-3 w-3" /> : <ChevronDownIcon className="h-3 w-3" />}
        </div>
      </button>

      {expanded && (
        <div className="mt-2 space-y-2 pl-1 animate-in fade-in duration-150">
          {citations && citations.length > 0 && (
            <div className="space-y-1">
              <span className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground block">
                Grounding Evidence
              </span>
              <div className="flex flex-wrap gap-1">
                {citations.map((cite, i) => (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1 font-mono text-[9.5px] bg-muted/70 text-foreground px-1.5 py-0.5 rounded border border-border"
                  >
                    <CheckCircle2Icon className="h-2.5 w-2.5 text-emerald-600" />
                    {cite}
                  </span>
                ))}
              </div>
            </div>
          )}

          {toolCalls && toolCalls.length > 0 && (
            <div className="space-y-1">
              <span className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground block">
                Executed Telemetry Tools
              </span>
              <div className="space-y-1">
                {toolCalls.map((call, i) => (
                  <div
                    key={`${call.id}-${i}`}
                    className="flex items-center gap-1.5 text-[10px] font-mono bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded border border-emerald-500/20"
                  >
                    <ActivityIcon className="h-2.5 w-2.5 shrink-0" />
                    <span className="font-bold">{call.name}</span>
                    {call.description && <span className="opacity-75 truncate">· {call.description}</span>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {subagents && subagents.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {subagents.map((sa) => (
                <span
                  key={sa.id}
                  className="inline-flex items-center gap-1 text-[9.5px] bg-muted/60 text-muted-foreground px-2 py-0.5 rounded border border-border font-medium"
                >
                  <CpuIcon className="h-2.5 w-2.5 text-primary" />
                  {sa.name} ({sa.role})
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function FloatingCopilot() {
  const [isOpen, setIsOpen] = useState(false)
  const selectedWaybillId = useWaybill((s) => s.selectedId)
  const openWaybill = useWaybill((s) => s.open)

  // Persistent store via Zustand (restores chat history safely across reloads)
  const messages = useCopilotStore((s) => s.messages)
  const addMessage = useCopilotStore((s) => s.addMessage)
  const patchLastMessage = useCopilotStore((s) => s.patchLastMessage)
  const removeLastMessage = useCopilotStore((s) => s.removeLastMessage)
  const resetMessages = useCopilotStore((s) => s.resetMessages)

  const [input, setInput] = useState("")
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingInterrupt | null>(null)
  const [resolving, setResolving] = useState(false)
  const [suggestionSeed, setSuggestionSeed] = useState(0)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const isNearBottomRef = useRef(true)

  const scrollToBottom = useCallback(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight
    }
  }, [])

  const handleScroll = () => {
    if (!scrollContainerRef.current) return
    const { scrollTop, scrollHeight, clientHeight } = scrollContainerRef.current
    isNearBottomRef.current = scrollHeight - scrollTop - clientHeight < 80
  }

  // Rehydrate store on client mount
  useEffect(() => {
    void useCopilotStore.persist.rehydrate()
  }, [])

  // Purely derived 3 suggestions (deterministic, zero cascading render or SSR mismatch)
  const suggestions = useMemo(() => {
    if (selectedWaybillId) {
      return WAYBILL_PROMPT_POOL.slice(0, 3)
    }
    const offset = (suggestionSeed * 3) % GENERAL_PROMPT_POOL.length
    const result: SuggestionItem[] = []
    for (let i = 0; i < 3; i++) {
      result.push(GENERAL_PROMPT_POOL[(offset + i) % GENERAL_PROMPT_POOL.length])
    }
    return result
  }, [selectedWaybillId, suggestionSeed])

  // Always force scroll to bottom whenever the panel is opened
  useEffect(() => {
    if (isOpen) {
      isNearBottomRef.current = true
      scrollToBottom()
      const r1 = requestAnimationFrame(scrollToBottom)
      const t1 = setTimeout(scrollToBottom, 50)
      const t2 = setTimeout(scrollToBottom, 150)
      const t3 = setTimeout(scrollToBottom, 300)
      return () => {
        cancelAnimationFrame(r1)
        clearTimeout(t1)
        clearTimeout(t2)
        clearTimeout(t3)
      }
    }
  }, [isOpen, scrollToBottom])

  // Confine scrolling strictly to the chat container itself when messages change or stream
  useEffect(() => {
    if (isOpen && scrollContainerRef.current && isNearBottomRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight
    }
  }, [messages, isOpen])

  function handleResetChat() {
    resetMessages()
    setPending(null)
    setSendError(null)
    setInput("")
    setSuggestionSeed((s) => s + 1)
    isNearBottomRef.current = true
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0
    }
  }

  async function handleSend(textToSend?: string) {
    const text = (textToSend || input).trim()
    if (!text || sending) return

    const nowStr = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
    setSending(true)
    setSendError(null)
    addMessage({ role: "user", text, timestamp: nowStr })
    if (!textToSend) setInput("")

    isNearBottomRef.current = true
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight
    }

    const history: AgentHistoryMessage[] = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.text,
    }))

    addMessage({ role: "agent", text: "", timestamp: nowStr })

    try {
      const sessionId = useCopilotStore.getState().sessionId
      const response = await fetch(`${API_BASE}/agent/ask/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-Token": API_TOKEN },
        body: JSON.stringify({ message: text, waybill_id: selectedWaybillId || undefined, history, session_id: sessionId }),
      })

      if (!response.ok || !response.body) {
        if (response.status === 429) {
          let errorMsg = "AI request quota reached or query in progress. Please wait a moment."
          try {
            const errJson = await response.json()
            if (errJson?.error) {
              errorMsg = typeof errJson.error === "string" ? errJson.error : errJson.error.message || errorMsg
            }
          } catch {
            // body parse fallback
          }
          throw new Error(errorMsg)
        }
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
            patchLastMessage({
              citations: meta.citations,
              waybillId: meta.waybill_id,
              toolCalls: meta.tool_calls,
              subagents: meta.subagents,
              quickActions: meta.quick_actions,
            })
            if (meta.interrupt) {
              setPending(meta.interrupt)
            }
          } else if (evt.event === "token") {
            streamedText += JSON.parse(evt.data).text
            patchLastMessage({ text: streamedText, status: undefined })
          } else if (evt.event === "status") {
            const statusText = JSON.parse(evt.data).text
            patchLastMessage({ status: statusText })
          }
        }
      }

      if (!streamedText) {
        removeLastMessage()
      }
    } catch (err) {
      removeLastMessage()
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
      const nowStr = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
      addMessage({ role: "agent", text, waLink, timestamp: nowStr })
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
        <div className="fixed bottom-0 right-0 sm:bottom-6 sm:right-6 z-50 flex h-[100dvh] sm:h-[620px] max-h-[100dvh] sm:max-h-[88vh] w-full sm:w-[460px] sm:max-w-[94vw] flex-col rounded-none sm:rounded-2xl border border-border/80 bg-card/95 backdrop-blur-md shadow-2xl transition-all duration-300 overflow-hidden">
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
                title="Reset conversation and memory"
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
          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs bg-muted/15 overscroll-contain"
          >
              {messages.map((msg, index) => {
                const isUser = msg.role === "user"
                return (
                  <div key={index} className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
                    <div
                      className={`rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-xs transition-all ${
                        isUser
                          ? "max-w-[85%] bg-primary text-primary-foreground rounded-br-xs font-medium ml-auto"
                          : "w-full max-w-[94%] bg-card text-foreground border border-border/80 rounded-tl-xs"
                      }`}
                    >
                      {!isUser && (
                        <div className="flex items-center justify-between pb-1.5 mb-2 border-b border-border/60 text-[10px] text-muted-foreground select-none">
                          <span className="font-semibold text-foreground flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                            Decision Intelligence
                          </span>
                          <span className="font-mono opacity-75">{msg.timestamp || "Live"}</span>
                        </div>
                      )}

                      {msg.text ? (
                        isUser ? (
                          <p className="whitespace-pre-wrap">{msg.text}</p>
                        ) : (
                          <FormattedText text={msg.text} onWaybillClick={openWaybill} />
                        )
                      ) : (
                        <div className="flex flex-col gap-2 py-1">
                          <span className="flex gap-1.5 items-center">
                            <span className="h-2 w-2 rounded-full bg-primary/70 animate-bounce" />
                            <span className="h-2 w-2 rounded-full bg-primary/70 animate-bounce [animation-delay:0.15s]" />
                            <span className="h-2 w-2 rounded-full bg-primary/70 animate-bounce [animation-delay:0.3s]" />
                          </span>
                          {msg.status && (
                            <span className="text-xs text-primary/80 font-mono animate-pulse">{msg.status}</span>
                          )}
                        </div>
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

                      {/* Collapsible Telemetry & Grounding Audit (Zero AI Slop) */}
                      {!isUser && (
                        <TelemetryAuditCard
                          citations={msg.citations}
                          toolCalls={msg.toolCalls}
                          subagents={msg.subagents}
                        />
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

          {/* Quick Action Suggestion Chips - Exactly 3 Suggestions with Shuffle */}
          <div className="px-3.5 py-2 border-t border-border/80 bg-background/90 flex items-center justify-between gap-1.5 select-none">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-smooth flex-1 min-w-0">
              {suggestions.map((item, i) => (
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
            <button
              type="button"
              onClick={() => setSuggestionSeed((s) => s + 1)}
              className="p-1.5 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors shrink-0"
              title="Shuffle 3 suggestions"
              aria-label="Shuffle suggestions"
            >
              <RefreshCwIcon className="h-3.5 w-3.5" />
            </button>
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
