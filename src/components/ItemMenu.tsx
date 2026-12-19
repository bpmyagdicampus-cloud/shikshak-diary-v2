import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useT } from "../lib/i18n";

export type ItemAction = { label: string; onClick: () => void; danger?: boolean };

/** हरेक सूचीको पंक्तिमा ⋮ मेनु: Portal मार्फत खुल्ने भएकाले table/overflow भित्र कहिल्यै काटिँदैन। */
export default function ItemMenu({ actions }: { actions: ItemAction[] }) {
  const { tx } = useT();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; placeAbove: boolean }>({ top: 0, left: 0, placeAbove: false });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const computePos = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const menuWidth = 188;
    const estHeight = Math.min(320, actions.length * 40 + 12);
    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < estHeight + 12 && rect.top > estHeight;
    const top = placeAbove ? Math.max(8, rect.top - 6) : Math.min(window.innerHeight - 12, rect.bottom + 6);
    const rawLeft = rect.right - menuWidth;
    const left = Math.max(8, Math.min(rawLeft, window.innerWidth - menuWidth - 8));
    setPos({ top, left, placeAbove });
  }, [actions.length]);

  useEffect(() => {
    if (!open) return;
    computePos();
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (btnRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onScrollOrResize = () => setOpen(false);

    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEsc);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEsc);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [open, computePos]);

  if (!actions.length) return null;

  return (
    <div className="relative inline-block shrink-0">
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={tx("विकल्पहरू", "Options")}
        className="btn-ghost inline-flex h-8 w-8 items-center justify-center rounded-lg p-0 text-lg leading-none"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
      >
        ⋮
      </button>
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: "fixed",
              top: pos.top,
              left: pos.left,
              width: 188,
              transform: pos.placeAbove ? "translateY(-100%)" : undefined,
              zIndex: 9999,
            }}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-2xl ring-1 ring-slate-900/5 dark:border-slate-700 dark:bg-slate-900 dark:ring-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            {actions.map((a, i) => (
              <button
                key={i}
                role="menuitem"
                type="button"
                className={`block w-full px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 ${
                  a.danger ? "text-rose-600 dark:text-rose-400" : "text-slate-700 dark:text-slate-200"
                }`}
                onClick={() => {
                  setOpen(false);
                  a.onClick();
                }}
              >
                {a.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}

/** Archive गरिएका रेकर्ड देखाउने/नदेखाउने टगल */
export function ArchivedToggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const { tx } = useT();
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      {tx("Archive गरिएका पनि देखाउनुहोस्", "Show archived items")}
    </label>
  );
}
