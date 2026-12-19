import { useT } from "../../lib/i18n";
import BsDateInput from "../common/BsDateInput";
import PlanField from "../plans/PlanField";
import { ACTION_LIST } from "./auditLabels";
import type { AuditFilterState } from "../../hooks/useAuditLogs";
import type { AuditAction } from "../../lib/audit";

/** Audit फिल्टर: मिति दायरा (BS) र कार्य प्रकार */

interface Props {
  filter: AuditFilterState;
  onChange: (f: AuditFilterState) => void;
}

export function actionLabel(a: AuditAction, tx: (ne: string, en: string) => string): string {
  const map: Record<AuditAction, string> = {
    create: tx("थपियो", "Created"),
    update: tx("सम्पादन", "Updated"),
    delete: tx("मेटाइयो", "Deleted"),
    submit: tx("पेश गरियो", "Submitted"),
    approve: tx("स्वीकृत", "Approved"),
    import: tx("Import", "Import"),
    sqc_set: tx("SQC प्रतिनिधि", "SQC rep"),
    login_request: tx("लगइन माग", "Login request"),
    password_reset: tx("पासवर्ड रिसेट", "Password reset"),
    resolve: tx("समाधान गरियो", "Resolved"),
    status_change: tx("स्थिति परिवर्तन", "Status changed"),
  };
  return map[a];
}

export default function AuditFilters({ filter, onChange }: Props) {
  const { tx } = useT();
  return (
    <div className="card grid grid-cols-1 gap-4 sm:grid-cols-3">
      <BsDateInput label={tx("देखि", "From")} optional value={filter.from} onChange={(iso) => onChange({ ...filter, from: iso })} />
      <BsDateInput label={tx("सम्म", "To")} optional value={filter.to} onChange={(iso) => onChange({ ...filter, to: iso })} />
      <PlanField label={tx("कार्य प्रकार", "Action type")}>
        <select className="field text-base md:text-sm" value={filter.action} onChange={(e) => onChange({ ...filter, action: e.target.value as AuditFilterState["action"] })}>
          <option value="">{tx("सबै", "All")}</option>
          {ACTION_LIST.map((a) => <option key={a} value={a}>{actionLabel(a, tx)}</option>)}
        </select>
      </PlanField>
    </div>
  );
}
