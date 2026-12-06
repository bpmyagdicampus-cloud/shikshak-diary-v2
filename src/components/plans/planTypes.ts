import type { PlanStatus } from "../../hooks/usePlanning";

/** योजना UI का साझा प्रकार (Logic होइन, केवल प्रदर्शन) */
export type PlanActionKey = "view" | "edit" | "submit" | "delete" | "approve";

export interface PlanAction {
  key: PlanActionKey;
  label: string;
  onClick: () => void;
  danger?: boolean;
}

export interface PlanRow {
  id: string;
  kind: "unit" | "lesson";
  title: string;
  dateLabel: string;
  lh: number;
  status: PlanStatus;
  actions: PlanAction[];
}

/** Database स्थिति → UI लेबल/रङ (प्रदर्शन मात्र; database मान परिवर्तन हुँदैन) */
export const STATUS_TONE: Record<PlanStatus, "neutral" | "warning" | "success"> = {
  draft: "neutral",
  submitted: "warning",
  approved: "success",
};
