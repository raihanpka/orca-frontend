import { create } from "zustand"
import { persist, createJSONStorage } from "zustand/middleware"

export type ToolCall = {
  id: string
  name: string
  description?: string
  status?: string
  result?: string
}

export type QuickAction = {
  id: string
  label: string
  tool: string
  waybill_id?: string
  requires_approval?: boolean
}

export type Subagent = {
  id: string
  name: string
  role: string
  status?: string
  summary?: string
}

export type ChatMsg = {
  role: "user" | "agent"
  text: string
  timestamp?: string
  citations?: string[]
  waybillId?: string | null
  toolCalls?: ToolCall[]
  subagents?: Subagent[]
  quickActions?: QuickAction[]
  waLink?: string
  status?: string
}

export const INITIAL_COPILOT_MESSAGE: ChatMsg = {
  role: "agent",
  text: "Hello, I am ORCA Decision Intelligence Copilot. I monitor delivery streams, explain LightGBM risk factors, and simulate NSGA-II rerouting alternatives. How can I assist dispatch today?",
  timestamp: "Live",
}

type CopilotState = {
  sessionId: string
  messages: ChatMsg[]
  addMessage: (msg: ChatMsg) => void
  patchLastMessage: (patch: Partial<ChatMsg>) => void
  removeLastMessage: () => void
  resetMessages: () => void
}

function generateSessionId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return "session_" + Math.random().toString(36).substring(2, 15)
}

let persistTimeout: ReturnType<typeof setTimeout> | null = null

// Debounce localStorage writes so streaming tokens update UI at 60fps without disk I/O bottlenecks
const debouncedStorage = {
  getItem: (name: string) => {
    if (typeof window === "undefined") return null
    return localStorage.getItem(name)
  },
  setItem: (name: string, value: string) => {
    if (typeof window === "undefined") return
    if (persistTimeout) clearTimeout(persistTimeout)
    persistTimeout = setTimeout(() => {
      try {
        localStorage.setItem(name, value)
      } catch {}
    }, 400)
  },
  removeItem: (name: string) => {
    if (typeof window === "undefined") return
    if (persistTimeout) clearTimeout(persistTimeout)
    localStorage.removeItem(name)
  },
}

export const useCopilotStore = create<CopilotState>()(
  persist(
    (set) => ({
      sessionId: generateSessionId(),
      messages: [INITIAL_COPILOT_MESSAGE],
      addMessage: (msg) =>
        set((state) => ({
          messages: [...state.messages.slice(-24), msg],
        })),
      patchLastMessage: (patch) =>
        set((state) => {
          if (state.messages.length === 0) return state
          const next = [...state.messages]
          const lastIdx = next.length - 1
          next[lastIdx] = { ...next[lastIdx], ...patch }
          return { messages: next }
        }),
      removeLastMessage: () =>
        set((state) => ({
          messages: state.messages.slice(0, -1),
        })),
      resetMessages: () =>
        set({
          sessionId: generateSessionId(),
          messages: [
            {
              ...INITIAL_COPILOT_MESSAGE,
              timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
            },
          ],
        }),
    }),
    {
      name: "orca_copilot_chat_history_v1",
      storage: createJSONStorage(() => debouncedStorage),
      skipHydration: true,
    }
  )
)

