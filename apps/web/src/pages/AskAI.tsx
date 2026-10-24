import { useRef, useState, type FormEvent } from "react";
import type { ChatConfidence, ChatResponse, DecisionResult } from "@afi/shared-types";
import { api } from "../lib/api";
import { useToast } from "../state/toast";
import { Badge, Card, Button, Spinner } from "../components/ui";
import { ScenarioView } from "../components/ScenarioView";
import { IconSparkles, IconSend } from "../components/icons";
import { cn } from "../lib/format";

interface Message {
  id: number;
  role: "user" | "assistant";
  text: string;
  decision?: DecisionResult | null;
  missing?: string[];
  confidence?: ChatConfidence | null;
  basedOn?: string[];
}

const SUGGESTIONS = [
  "Can I afford a 2 lakh bike?",
  "Should I take a loan for an 8 lakh car at 11% for 48 months?",
  "How much should I save for my emergency fund?",
  "What if I add a 2,000 subscription?",
];

let counter = 0;

const LEVEL_STYLE = {
  high: { bar: "bg-brand-400", text: "text-brand-300", label: "High confidence" },
  medium: { bar: "bg-amber-400", text: "text-amber-300", label: "Medium confidence" },
  low: { bar: "bg-rose-400", text: "text-rose-300", label: "Low confidence" },
} as const;

function ConfidenceMeter({ confidence, basedOn }: { confidence: ChatConfidence; basedOn?: string[] }) {
  const style = LEVEL_STYLE[confidence.level];
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <p className={cn("text-sm font-semibold", style.text)}>{style.label}</p>
        <span className="tnum text-sm text-ink-300">{confidence.score}% sure</span>
      </div>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={confidence.score}
        aria-label="Confidence"
      >
        <div className={cn("h-full rounded-full transition-all", style.bar)} style={{ width: `${confidence.score}%` }} />
      </div>
      <ul className="mt-3 space-y-1.5">
        {confidence.factors.map((f) => (
          <li key={f.label} className="flex items-start gap-2 text-xs text-ink-400">
            <span
              className={cn(
                "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                f.impact === "positive" ? "bg-brand-400" : f.impact === "negative" ? "bg-amber-400" : "bg-ink-500",
              )}
            />
            <span>
              <span className="text-ink-200">{f.label}.</span> {f.detail}
            </span>
          </li>
        ))}
      </ul>
      {basedOn && basedOn.length > 0 && (
        <p className="mt-3 border-t border-line pt-3 text-xs text-ink-500">
          Based on your financial twin: <span className="text-ink-300">{basedOn.join(", ")}</span>
        </p>
      )}
    </Card>
  );
}

export default function AskAI() {
  const { push } = useToast();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: ++counter,
      role: "assistant",
      text: "Hi — I turn your questions into transparent calculations. Ask me about affordability, loans, waiting vs buying, goals, or expense changes. I never move money, and I'll always show the assumptions.",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const send = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setMessages((m) => [...m, { id: ++counter, role: "user", text: trimmed }]);
    setInput("");
    setSending(true);
    try {
      const res: ChatResponse = await api.chat.send(trimmed);
      setMessages((m) => [...m, { id: ++counter, role: "assistant", text: res.reply, decision: res.decision, missing: res.missingInputs, confidence: res.confidence, basedOn: res.basedOn }]);
    } catch {
      setMessages((m) => [...m, { id: ++counter, role: "assistant", text: "I couldn't reach the calculation service just now. Please try again." }]);
      push("error", "The assistant is unavailable right now.");
    } finally {
      setSending(false);
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "smooth" }));
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(input);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink-100">Ask AI</h1>
          <p className="mt-1 text-sm text-ink-400">A deterministic assistant — the maths is code, the words are explanation.</p>
        </div>
        <Badge tone="info">Demo mode · no live model</Badge>
      </div>

      <Card className="flex h-[62vh] min-h-[480px] flex-col">
        <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {messages.map((m) => (
            <div key={m.id} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <div className={m.role === "user" ? "max-w-[80%]" : "w-full max-w-[92%]"}>
                <div
                  className={
                    m.role === "user"
                      ? "rounded-2xl rounded-br-md bg-brand-500 px-4 py-2.5 text-sm font-medium text-canvas"
                      : "rounded-2xl rounded-bl-md border border-line bg-surface-2/60 px-4 py-3 text-sm text-ink-200"
                  }
                >
                  {m.role === "assistant" && (
                    <span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-brand-300">
                      <IconSparkles className="h-3.5 w-3.5" /> Kardox
                    </span>
                  )}
                  <p className="whitespace-pre-line leading-relaxed">{m.text}</p>
                  {m.missing && m.missing.length > 0 && (
                    <ul className="mt-2 space-y-1">
                      {m.missing.map((x) => (
                        <li key={x} className="flex items-center gap-2 text-xs text-amber-200">
                          <span className="h-1 w-1 rounded-full bg-amber-300" /> {x}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {m.confidence && (
                  <div className="mt-3">
                    <ConfidenceMeter confidence={m.confidence} basedOn={m.basedOn} />
                  </div>
                )}
                {m.decision && (
                  <div className="mt-3">
                    <ScenarioView result={m.decision} />
                  </div>
                )}
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex items-center gap-2 text-sm text-ink-500">
              <Spinner className="h-4 w-4 text-brand-400" /> Thinking through the numbers…
            </div>
          )}
          <div ref={endRef} />
        </div>

        <div className="border-t border-line p-4">
          <div className="mb-3 flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => send(s)}
                disabled={sending}
                className="chip transition hover:border-brand-500/40 hover:text-brand-200 disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
          <form onSubmit={onSubmit} className="flex items-center gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about a decision…"
              className="input"
              disabled={sending}
            />
            <Button type="submit" disabled={sending || !input.trim()} className="shrink-0">
              <IconSend className="h-4 w-4" /> Send
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}
