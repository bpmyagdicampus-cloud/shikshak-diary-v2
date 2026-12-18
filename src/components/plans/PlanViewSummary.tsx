/** View मोडलको सारांश: लेबल/मान जोडी (पढ्ने मात्र) */
export function PlanViewSummary({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="helper">{k}</dt>
          <dd className="body-text whitespace-pre-wrap">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
