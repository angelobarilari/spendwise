import type { ReactNode } from "react";

export function DashboardStatusCard({
  label,
  value,
  emphasis = false,
}: {
  label: ReactNode;
  value: string;
  emphasis?: boolean;
}) {
  return (
    <article
      className={`rounded-2xl border p-4 ${emphasis ? "border-red-200 bg-red-50" : "border-slate-200 bg-white"}`}
    >
      <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">{label}</h2>
      <p
        className={`mt-2 text-xl font-extrabold ${emphasis ? "text-red-800" : "text-emerald-950"}`}
      >
        {value}
      </p>
    </article>
  );
}
