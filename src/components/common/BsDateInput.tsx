import DateField from "./DateField";

/** पुरानो नाम कायम: सबै मिति फिल्ड अब DateField (yy/mm/dd + क्यालेन्डर, BS/AD छनोट अनुसार) */

export interface BsDateInputProps {
  label: string;
  /** मान AD ISO (YYYY-MM-DD) मा; खाली भए अनिर्णीत */
  value: string;
  onChange: (iso: string) => void;
  /** खाली छोड्न मिल्ने हो कि होइन (DateField मा सधैँ खाली गर्न मिल्छ) */
  optional?: boolean;
}

export default function BsDateInput({ label, value, onChange }: BsDateInputProps) {
  return <DateField label={label} value={value} onChange={onChange} />;
}
