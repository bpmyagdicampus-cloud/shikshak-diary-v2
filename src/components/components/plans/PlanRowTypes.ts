import type { PlanStatus } from "../../hooks/usePlanning";

/** तालिका र कार्डका लागि एउटै पङ्क्ति रूप (एकाइ वा पाठ) */
export type PlanKind = "unit" | "lesson";

export interface PlanAction {
  key: string;
  label: string;
  icon: "view" | "edit" | "submit" | "delete" | "approve";
  danger?: boolean;
  onClick: () => void;
}

export interface PlanRow {
  id: string;
  kind: PlanKind;
  no: string;
  title: string;
  date: string;
  lh: number;
  status: PlanStatus;
  actions: PlanAction[];
}
