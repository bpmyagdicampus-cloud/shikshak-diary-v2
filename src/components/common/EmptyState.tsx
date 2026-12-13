import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";

/**
 * खाली अवस्थाको निर्देशन (UI_RULES §६): कुन कुरा खाली छ, किन, र अब के गर्ने।
 * compact=true: छोटो पङ्क्ति (सूची भित्र)
 */
interface Props {
  title: string;
  hint?: string;
  icon?: LucideIcon;
  action?: { label: string; onClick: () => void };
  compact?: boolean;
}

export default function EmptyState({ title, hint, icon: Icon = Inbox, action, compact = false }: Props) {
  if (compact) {
    return (
      <div className="flex items-start gap-2 py-2 text-sm">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-slate-600">{title}</p>
          {hint && <p className="helper mt-0.5">{hint}</p>}
        </div>
      </div>
    );
  }
  return (
    <div className="card flex flex-col items-center gap-3 py-10 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      <p className="card-title">{title}</p>
      {hint && <p className="helper max-w-md">{hint}</p>}
      {action && <button type="button" onClick={action.onClick} className="btn mt-1">{action.label}</button>}
    </div>
  );
}
