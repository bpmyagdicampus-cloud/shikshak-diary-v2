import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useCloud } from "@/lib/cloud";
import {
  closeTabEntry,
  getPending,
  goTo,
  hydrateTabs,
  labelFor,
  openTabEntry,
  resolveTarget,
  useOpenTabs,
  type OpenTab,
} from "@/lib/open-tabs";
import { Icon, MENU_ITEMS } from "@/components/app/Shell";

/** Page + in-page tab currently on screen; refreshes when an in-page tab is clicked. */
export function useCurrentTarget() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const [ver, setVer] = useState(0);
  useEffect(() => {
    const f = () => setVer((v) => v + 1);
    window.addEventListener("shikshak-tab-changed", f);
    window.addEventListener("shikshak-select-tab", f);
    return () => {
      window.removeEventListener("shikshak-tab-changed", f);
      window.removeEventListener("shikshak-select-tab", f);
    };
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(
    () =>
      resolveTarget(
        MENU_ITEMS,
        path,
        typeof window === "undefined" ? "" : window.location.search,
        getPending(),
      ),
    [path, ver],
  );
}

/** Opened pages as tabs under the main menu. Every page you visit stays here until you close it. */
export function OpenTabsBar() {
  const c = useCloud();
  const nav = useNavigate();
  const tabs = useOpenTabs();
  const target = useCurrentTarget();
  const uid = c.userId ?? "local";

  useEffect(() => {
    hydrateTabs(uid);
    if (target.to === "/login" || target.to === "/") return;
    openTabEntry({
      key: target.key,
      to: target.to,
      tab: target.tab,
      label: labelFor(MENU_ITEMS, target.to, target.tab),
    });
  }, [uid, target.key, target.to, target.tab]);

  const go = (t: Pick<OpenTab, "to" | "tab">) =>
    goTo((o) => nav({ to: o.to as never }), t.to, t.tab);
  const close = (t: OpenTab) => {
    const next = closeTabEntry(t.key, target.key);
    if (next) go(next);
  };

  return (
    <div className="hidden border-b border-indigo-200/70 bg-gradient-to-r from-indigo-50 via-card to-sky-50 px-2.5 pt-1 md:block lg:px-4 dark:border-border dark:from-card dark:via-card dark:to-card">
      <div
        className="flex items-end gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Open pages"
        role="tablist"
      >
        {tabs.map((t) => {
          const on = t.key === target.key;
          return (
            <div
              key={t.key}
              onAuxClick={(e) => {
                if (e.button === 1 && t.key !== "/") {
                  e.preventDefault();
                  close(t);
                }
              }}
              className={`-mb-px flex shrink-0 items-center rounded-t-md border text-[13px] font-medium transition-colors ${
                on
                  ? "border-indigo-200 border-t-[3px] border-t-indigo-500 border-b-background bg-background font-semibold text-indigo-700 shadow-[0_-3px_8px_-3px_rgba(79,70,229,0.25)] dark:border-border dark:border-t-indigo-400 dark:text-indigo-300"
                  : "border-transparent bg-white/70 text-slate-600 hover:bg-white hover:text-indigo-700 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={on}
                title={t.label}
                onClick={() => go(t)}
                className={`max-w-52 truncate py-1 pl-3 ${t.key === "/" ? "pr-3" : "pr-1.5"}`}
              >
                {t.label}
              </button>
              {t.key !== "/" && (
                <button
                  type="button"
                  aria-label={`Close ${t.label}`}
                  title="Close"
                  onClick={() => close(t)}
                  className="mr-1.5 rounded p-0.5 text-slate-400 transition-colors hover:bg-indigo-100 hover:text-indigo-700 dark:hover:bg-white/10"
                >
                  <Icon n="x" size={12} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
