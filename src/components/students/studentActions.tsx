import { Eye, Pencil, Star, KeyRound, Power, Trash2, type LucideIcon } from "lucide-react";
import type { StudentActionKey } from "./studentTypes";

/** action icon नक्सा (desktop र mobile दुवैमा प्रयोग) */
export const STUDENT_ICON: Record<StudentActionKey, LucideIcon> = {
  view: Eye,
  edit: Pencil,
  sqc: Star,
  login: KeyRound,
  toggle: Power,
  delete: Trash2,
};
