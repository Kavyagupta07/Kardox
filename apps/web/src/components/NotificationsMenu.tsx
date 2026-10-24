import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { useAuth } from "../state/auth";
import { cn } from "../lib/format";
import { IconAlert, IconBell } from "./icons";

type Tab = "signals" | "notifications";

interface Notice {
  id: string;
  title: string;
  detail?: string;
  to?: string;
}

/** Bell in the navbar: Signals (insights from the twin) and Notifications (things needing action). */
export function NotificationsMenu() {
  const { user } = useAuth();
  const dashboard = useAsync(() => api.dashboard.get(), []);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("signals");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const data = dashboard.data;

  const notifications = useMemo<Notice[]>(() => {
    const list: Notice[] = [];
    if (!user?.verified) list.push({ id: "verify", title: "Verify your email", detail: "Some features stay limited until you do.", to: "/verify" });
    if (data && data.completeness < 0.5) {
      list.push({ id: "complete", title: "Finish your profile", detail: "Add more details for accurate answers.", to: "/onboarding" });
    }
    for (const w of data?.warnings ?? []) list.push({ id: `w-${w}`, title: w });
    return list;
  }, [user?.verified, data]);

  const signals = data?.insights ?? [];
  const attention = signals.filter((s) => s.tone === "attention").length;
  const count = notifications.length + attention;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-lg p-2 text-ink-300 hover:bg-surface-2"
        aria-label={count > 0 ? `Signals and notifications, ${count} need attention` : "Signals and notifications"}
        aria-expanded={open}
      >
        <IconBell className="h-5 w-5" />
        {count > 0 && (
          <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-amber-400 px-1 text-[10px] font-semibold text-canvas">
            {count}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
          <div className="grid grid-cols-2 border-b border-line text-sm font-medium">
            {(["signals", "notifications"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={cn("px-4 py-2.5 capitalize transition", tab === t ? "text-brand-300" : "text-ink-400 hover:text-ink-200")}
              >
                {t}
                {t === "notifications" && notifications.length > 0 && <span className="ml-1.5 text-xs text-amber-300">{notifications.length}</span>}
              </button>
            ))}
          </div>

          <div className="max-h-96 space-y-2 overflow-y-auto p-3">
            {dashboard.loading && <p className="p-2 text-sm text-ink-500">Loading…</p>}

            {!dashboard.loading && tab === "signals" && (
              <>
                {signals.length === 0 && <p className="p-2 text-sm text-ink-500">Nothing stands out. Add more data for richer signals.</p>}
                {signals.map((s) => (
                  <div key={s.id} className="rounded-xl border border-line bg-canvas/40 px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "h-2 w-2 shrink-0 rounded-full",
                          s.tone === "positive" && "bg-brand-400",
                          s.tone === "attention" && "bg-amber-400",
                          s.tone === "neutral" && "bg-sky-400",
                        )}
                      />
                      <p className="text-sm font-medium text-ink-100">{s.title}</p>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-ink-400">{s.detail}</p>
                  </div>
                ))}
              </>
            )}

            {!dashboard.loading && tab === "notifications" && (
              <>
                {notifications.length === 0 && <p className="p-2 text-sm text-ink-500">You're all caught up.</p>}
                {notifications.map((n) => {
                  const body = (
                    <div className="flex items-start gap-2.5 rounded-xl border border-line bg-canvas/40 px-3 py-2.5">
                      <IconAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                      <div>
                        <p className="text-sm font-medium text-ink-100">{n.title}</p>
                        {n.detail && <p className="mt-0.5 text-xs text-ink-400">{n.detail}</p>}
                      </div>
                    </div>
                  );
                  return n.to ? (
                    <Link key={n.id} to={n.to} onClick={() => setOpen(false)} className="block hover:opacity-90">
                      {body}
                    </Link>
                  ) : (
                    <div key={n.id}>{body}</div>
                  );
                })}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
