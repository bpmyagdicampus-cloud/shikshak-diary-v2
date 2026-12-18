import { Eye, Pencil, Send, Trash2, CheckCircle2 } from "lucide-react";
import type { PlanAction } from "./PlanRowTypes";

/** action icon: नाम र icon को नक्सा (Lucide, UI_RULES §५) */
export default function PlanIcon({ name }: { name: PlanAction["icon"] }) {
  const cls = "h-4 w-4";
  switch (name) {
    case "view": return <Eye className={cls} aria-hidden="true" />;
    case "edit": return <Pencil className={cls} aria-hidden="true" />;
    case "submit": return <Send className={cls} aria-hidden="true" />;
    case "delete": return <Trash2 className={cls} aria-hidden="true" />;
    case "approve": return <CheckCircle2 className={cls} aria-hidden="true" />;
  }
}
