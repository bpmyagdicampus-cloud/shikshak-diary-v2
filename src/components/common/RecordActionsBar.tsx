import { Eye, Pencil, Power, Trash2 } from "lucide-react";
import { useT } from "../../lib/i18n";
import ItemMenu, { type ItemAction } from "../ItemMenu";

export interface RecordActionsProps {
  onView?: () => void;
  onEdit?: () => void;
  onToggleActive?: () => void;
  isActive?: boolean;
  onDelete?: () => void;
  compact?: boolean;
}

/**
 * Standard reusable action bar for authorized View / Edit / Active-Inactive / Delete.
 * - Desktop (sm+): inline buttons/icons
 * - Mobile (< sm): collapsed into right-side ⋮ portal menu (never clipped)
 */
export default function RecordActionsBar({
  onView,
  onEdit,
  onToggleActive,
  isActive = true,
  onDelete,
  compact = false,
}: RecordActionsProps) {
  const { tx } = useT();
  const btn = compact
    ? "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium transition hover:bg-slate-100 dark:hover:bg-slate-800"
    : "btn-ghost text-xs";

  const mobileActions: ItemAction[] = [];
  if (onView) mobileActions.push({ label: tx("हेर्नुहोस्", "View"), onClick: onView });
  if (onEdit) mobileActions.push({ label: tx("सम्पादन", "Edit"), onClick: onEdit });
  if (onToggleActive) {
    mobileActions.push({
      label: isActive ? tx("निष्क्रिय गर्नुहोस्", "Deactivate") : tx("सक्रिय गर्नुहोस्", "Activate"),
      onClick: onToggleActive,
    });
  }
  if (onDelete) mobileActions.push({ label: tx("मेटाउनुहोस्", "Delete"), onClick: onDelete, danger: true });

  if (!mobileActions.length) return null;

  return (
    <>
      {/* Desktop: inline action buttons */}
      <div className="hidden flex-wrap items-center gap-1 sm:inline-flex">
        {onView && (
          <button type="button" onClick={onView} className={btn} title={tx("हेर्नुहोस्", "View")}>
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            {!compact && tx("हेर्नुहोस्", "View")}
          </button>
        )}
        {onEdit && (
          <button type="button" onClick={onEdit} className={btn} title={tx("सम्पादन", "Edit")}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            {!compact && tx("सम्पादन", "Edit")}
          </button>
        )}
        {onToggleActive && (
          <button
            type="button"
            onClick={onToggleActive}
            className={`${btn} ${isActive ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}`}
            title={isActive ? tx("निष्क्रिय गर्नुहोस्", "Deactivate") : tx("सक्रिय गर्नुहोस्", "Activate")}
          >
            <Power className="h-3.5 w-3.5" aria-hidden="true" />
            {!compact && (isActive ? tx("सक्रिय", "Active") : tx("निष्क्रिय", "Inactive"))}
          </button>
        )}
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            className={`${btn} text-rose-700 dark:text-rose-400`}
            title={tx("मेटाउनुहोस्", "Delete")}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            {!compact && tx("मेटाउनुहोस्", "Delete")}
          </button>
        )}
      </div>

      {/* Mobile: clean right-side ⋮ portal menu */}
      <div className="inline-flex sm:hidden">
        <ItemMenu actions={mobileActions} />
      </div>
    </>
  );
}
