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
 * - Desktop (sm+): crisp uniform inline action buttons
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
      {/* Desktop: crisp uniform inline action buttons */}
      <div className="hidden flex-nowrap items-center gap-1 sm:inline-flex">
        {onView && (
          <button type="button" onClick={onView} className="btn-action-view" title={tx("हेर्नुहोस्", "View")}>
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            {!compact && tx("हेर्नुहोस्", "View")}
          </button>
        )}
        {onEdit && (
          <button type="button" onClick={onEdit} className="btn-action-edit" title={tx("सम्पादन", "Edit")}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            {!compact && tx("सम्पादन", "Edit")}
          </button>
        )}
        {onToggleActive && (
          <button
            type="button"
            onClick={onToggleActive}
            className={`btn-action ${isActive ? "border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100" : "border-amber-200 bg-amber-50/70 text-amber-700 hover:bg-amber-100"}`}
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
            className="btn-action-delete"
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
