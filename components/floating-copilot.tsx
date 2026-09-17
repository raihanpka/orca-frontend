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

const SUGGESTED_PROMPTS = [
  "Which shipments have high delay risk?",
  "Recommend Pareto reroute for critical orders",
  "Summarize hub dwell time bottlenecks",
  "What is our today GLEC carbon savings?",
]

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

    try {
      const res = await apiFetch<AskResponse>("/agent/ask", {
        method: "POST",
        body: JSON.stringify({
          message: text,
          waybill_id: selectedWaybillId || undefined,
        }),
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
      setSendError(err instanceof Error ? err.message : "Failed to query Copilot agent")
    } finally {
      setSending(false)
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
            className="group flex items-center gap-2.5 rounded-full bg-gradient-to-r from-slate-900 via-indigo-950 to-indigo-900 px-4 py-2.5 text-white shadow-xl ring-1 ring-white/20 transition-all hover:scale-105 hover:shadow-2xl focus:outline-hidden active:scale-95"
            aria-label="Open ORCA Intelligence Copilot"
          >
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-500" />
            </span>
            <SparklesIcon className="h-4 w-4 text-indigo-300 group-hover:rotate-12 transition-transform" />
            <span className="text-xs font-semibold tracking-wide">ORCA Copilot</span>
            <Badge className="h-4 bg-indigo-500/30 text-[10px] text-indigo-200 border-indigo-400/30">
              AI
            </Badge>
          </button>
        )}
      </div>

      {/* Slide-Over Floating Chat Panel */}
      {isOpen && (
        <div className="fixed bottom-6 right-6 z-50 flex h-[600px] max-h-[88vh] w-[460px] max-w-[94vw] flex-col rounded-2xl border bg-background/95 backdrop-blur-md shadow-2xl transition-all duration-300">
          {/* Header */}
          <div className="flex items-center justify-between border-b px-4 py-3 bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950 text-white rounded-t-2xl">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                <BotIcon className="h-4 w-4" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white">ORCA Ops Copilot</h3>
                  <Badge className="h-4 bg-emerald-500/20 text-[9px] text-emerald-300 border-emerald-400/30">
                    Live
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-300">Autonomous Decision Intelligence</p>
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
            <div className="flex items-center justify-between bg-indigo-50/80 dark:bg-indigo-950/40 px-3 py-1.5 text-[11px] border-b border-indigo-100 dark:border-indigo-900/40">
              <span className="text-indigo-900 dark:text-indigo-200 truncate">
                Focus Waybill: <strong className="font-mono">{selectedWaybillId}</strong>
              </span>
              <button
                type="button"
                onClick={() => openWaybill(selectedWaybillId)}
                className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline flex items-center gap-1 shrink-0"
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
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 text-[10px] font-bold">
                      AI
                    </span>
                  )}
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs ${
                      isUser
                        ? "bg-indigo-600 text-white rounded-br-xs"
                        : "bg-muted/80 text-foreground border rounded-bl-xs"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>

                    {/* Citations & Sources */}
                    {msg.citations && msg.citations.length > 0 && (
                      <div className="mt-2 border-t pt-1.5 text-[10px] text-muted-foreground space-y-0.5">
                        <span className="font-semibold block text-foreground">Verified Evidence:</span>
                        {msg.citations.map((cite, i) => (
                          <div key={i} className="truncate font-mono">
                            • {cite}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Quick action buttons attached to agent response */}
                    {msg.waybillId && (
                      <div className="mt-2 border-t pt-1.5 flex gap-2">
                        <button
                          type="button"
                          onClick={() => openWaybill(msg.waybillId!)}
                          className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                        >
                          Open Waybill Drawer <ExternalLinkIcon className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}

            {sending && (
              <div className="flex gap-2.5 justify-start">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 text-[10px] font-bold">
                  AI
                </span>
                <div className="rounded-2xl rounded-bl-xs bg-muted/80 px-3.5 py-2 text-xs text-muted-foreground border flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-indigo-600 animate-pulse" />
                  <span>Synthesizing decision graph...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Action Suggestion Chips */}
          <div className="px-3 pt-2 pb-1 border-t bg-background/50 flex gap-1.5 overflow-x-auto no-scrollbar">
            {SUGGESTED_PROMPTS.map((prompt, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleSend(prompt)}
                disabled={sending}
                className="shrink-0 rounded-full border bg-muted/40 px-2.5 py-1 text-[10px] text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Input Box */}
          <div className="p-3 border-t bg-background">
            {sendError ? (
              <p className="text-[11px] text-red-600 dark:text-red-400 mb-1.5 px-1 truncate">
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
                className="h-9 px-3 bg-indigo-600 hover:bg-indigo-700 text-white"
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
