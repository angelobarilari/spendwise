import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

const linkClassName =
  "inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 sm:px-3 sm:text-sm";

export type AccountNavLinkProps = {
  to: "/app/dashboard" | "/app/transactions" | "/app/calendar" | "/app/settings";
  icon: ReactNode;
  label: ReactNode;
};

export function AccountNavLink({ to, icon, label }: AccountNavLinkProps) {
  const content = (
    <>
      {icon}
      <span className="sr-only sm:not-sr-only">{label}</span>
    </>
  );

  if (to === "/app/dashboard") {
    return (
      <Link
        to={to}
        search={(previous) => ({ targetDate: previous.targetDate })}
        className={linkClassName}
        activeProps={{ className: "bg-emerald-50 text-emerald-900" }}
      >
        {content}
      </Link>
    );
  }

  return (
    <Link
      to={to}
      className={linkClassName}
      activeProps={{ className: "bg-emerald-50 text-emerald-900" }}
    >
      {content}
    </Link>
  );
}
