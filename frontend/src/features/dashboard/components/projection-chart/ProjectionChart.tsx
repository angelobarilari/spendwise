import { Trans } from "@lingui/react/macro";
import type { CashflowProjectionPoint } from "@spendwise/domain";
import { formatMoney } from "../../../../lib/money";

export function ProjectionChart({
  points,
  currency,
}: {
  points: readonly CashflowProjectionPoint[];
  currency: "BRL" | "USD" | "EUR" | "GBP";
}) {
  if (points.length < 2) return null;
  const firstPoint = points[0];
  const lastPoint = points[points.length - 1];
  if (!firstPoint || !lastPoint) return null;
  const balances = points.map((point) => point.balanceMinor);
  const minimum = Math.min(0, ...balances);
  const maximum = Math.max(0, ...balances);
  const range = maximum - minimum || 1;
  const plotPoints = points.map((point, index) => {
    const x = (index / (points.length - 1)) * 100;
    const y = 90 - ((point.balanceMinor - minimum) / range) * 80;
    return `${x},${y}`;
  });
  const locale = document.documentElement.lang;
  const firstDate = new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
    new Date(`${firstPoint.date}T12:00:00Z`),
  );
  const lastDate = new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
    new Date(`${lastPoint.date}T12:00:00Z`),
  );

  return (
    <figure className="rounded-2xl bg-white p-4 sm:p-5">
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-emerald-950">
          <Trans>Projected balance</Trans>
        </span>
        <span className="text-xs text-slate-500">
          {firstDate} — {lastDate}
        </span>
      </figcaption>
      <svg
        role="img"
        aria-label={
          `${points.length} ` +
          (document.documentElement.lang === "pt-BR"
            ? "pontos diários de saldo projetado"
            : "daily projected balance points")
        }
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="mt-4 h-40 w-full overflow-visible"
      >
        <line
          x1="0"
          x2="100"
          y1={90 - ((0 - minimum) / range) * 80}
          y2={90 - ((0 - minimum) / range) * 80}
          stroke="#cbd5e1"
          strokeDasharray="2 2"
          vectorEffect="non-scaling-stroke"
        />
        <polyline
          fill="none"
          stroke="#047857"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          points={plotPoints.join(" ")}
        />
      </svg>
      <div className="mt-2 flex justify-between text-xs text-slate-500">
        <span>{formatMoney(firstPoint.balanceMinor, currency, locale)}</span>
        <span>{formatMoney(lastPoint.balanceMinor, currency, locale)}</span>
      </div>
    </figure>
  );
}
