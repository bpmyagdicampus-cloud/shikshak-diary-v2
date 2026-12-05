import type { DiaryEntry } from "../../hooks/useDiary";

/** तालिका र कार्डका लागि एउटै पङ्क्ति रूप */
export interface DiaryRow {
  id: string;
  entryDate: string;
  bsYm: string;
  className: string;
  subjectName: string;
  classSubjectId: string;
  topic: string;
  lh: number;
  present: number;
  total: number;
  remarks: string;
  entry: DiaryEntry;
}
