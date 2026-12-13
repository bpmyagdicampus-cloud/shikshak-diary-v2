/** फिल्डमुनिको सानो निर्देशन (खाली वा नमुना उदाहरण सहित) */
export default function FieldHint({ text, id }: { text: string; id?: string }) {
  return <p id={id} className="helper mt-1.5 leading-relaxed">{text}</p>;
}
