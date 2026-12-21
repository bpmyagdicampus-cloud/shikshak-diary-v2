import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { NotebookPen } from "lucide-react";
import { useT } from "../../lib/i18n";

const STORAGE_KEY = "sd_fab_diary_pos_v1";
const MARGIN = 12;

interface Pos {
  x: number;
  y: number;
}

function clampPos(x: number, y: number, w: number, h: number): Pos {
  const bottomSafe = window.innerWidth < 1024 ? 82 : MARGIN;
  const maxX = Math.max(MARGIN, window.innerWidth - w - MARGIN);
  const maxY = Math.max(MARGIN, window.innerHeight - h - bottomSafe);
  return {
    x: Math.min(Math.max(MARGIN, x), maxX),
    y: Math.min(Math.max(MARGIN, y), maxY),
  };
}

/**
 * जुनसुकै मेनुमा जाँदा पनि बाहिरै देखिने र स्क्रिनमा जता पनि सार्न (drag) मिल्ने सानो "नयाँ डायरी" बटन
 */
export default function FloatingDiaryButton() {
  const { tx } = useT();
  const navigate = useNavigate();
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const [pos, setPos] = useState<Pos | null>(null);
  const [dragging, setDragging] = useState(false);

  // सुरुवाती स्थान लोड गर्ने र स्क्रिन रिसाइजमा सुरक्षित सीमाभित्र राख्ने
  useEffect(() => {
    const init = () => {
      const w = btnRef.current?.offsetWidth || 124;
      const h = btnRef.current?.offsetHeight || 42;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as Partial<Pos>;
          if (typeof saved.x === "number" && typeof saved.y === "number") {
            setPos(clampPos(saved.x, saved.y, w, h));
            return;
          }
        }
      } catch {
        /* ignore storage error */
      }
      setPos(clampPos(window.innerWidth - w - 16, window.innerHeight - h - (window.innerWidth < 1024 ? 86 : 20), w, h));
    };

    init();
    const onResize = () => {
      const w = btnRef.current?.offsetWidth || 124;
      const h = btnRef.current?.offsetHeight || 42;
      setPos((cur) => (cur ? clampPos(cur.x, cur.y, w, h) : cur));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!pos) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) >= 6) {
      d.moved = true;
      setDragging(true);
    }
    if (d.moved) {
      const w = btnRef.current?.offsetWidth || 124;
      const h = btnRef.current?.offsetHeight || 42;
      setPos(clampPos(d.origX + dx, d.origY + dy, w, h));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    dragRef.current = null;
    setDragging(false);

    if (d.moved) {
      if (pos) {
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(pos));
        } catch {
          /* ignore */
        }
      }
      return;
    }

    // क्लिक / ट्याप गर्दा सीधै दैनिक डायरी खोलेर नयाँ फारम देखाउने
    navigate("/diary");
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent("sd:open-new-diary"));
    }, 60);
  };

  return (
    <button
      ref={btnRef}
      type="button"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        dragRef.current = null;
        setDragging(false);
      }}
      style={
        pos
          ? { left: `${pos.x}px`, top: `${pos.y}px` }
          : { right: "16px", bottom: "20px" }
      }
      title={tx("नयाँ डायरी (तानेर स्क्रिनमा जता पनि सार्न मिल्छ)", "New diary (drag to move anywhere on screen)")}
      aria-label={tx("नयाँ डायरी", "New diary")}
      className={`fixed z-40 inline-flex h-10 select-none touch-none items-center gap-1.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 text-xs font-semibold text-white shadow-lg shadow-indigo-600/30 ring-2 ring-white/85 transition-shadow hover:brightness-105 dark:ring-slate-900 print:hidden ${
        dragging ? "cursor-grabbing scale-105 shadow-xl" : "cursor-grab"
      }`}
    >
      <NotebookPen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{tx("नयाँ डायरी", "New Diary")}</span>
    </button>
  );
}
