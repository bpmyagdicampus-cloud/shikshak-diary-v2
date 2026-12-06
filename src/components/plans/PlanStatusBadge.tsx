import { useT } from "../../lib/i18n";
import type { PlanStatus } from "../../hooks/usePlanning";
import { STATUS_TONE } from "./planTypes";

/** स्थिति badge: मस्यौदा (Slate), पेश गरिएको (Amber), स्वीकृत (Emerald) */
export default function PlanStatusBadge({ status }: { status: PlanStatus }) {
  const { tx } = useT();
  const label: Record<PlanStatus, string> = {
    draft: tx("मस्यौदा", "Draft"),
    submitted: tx("पेश गरिएको", "Submitted"),
    approved: tx("स्वीकृत", "Approved"),
  };
  const cls = {
    neutral: "badge-neutral",
    warning: "badge-warning",
    success: "badge-success",
  }[STATUS_TONE[status]];
  return <span className={`badge ${cls}`}>{label[status]}</span>;
}
