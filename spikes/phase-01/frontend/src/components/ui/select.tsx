import type { ComponentProps } from "react";

type SelectProps = ComponentProps<"select">;

export function Select({ className = "", ...props }: SelectProps) {
  return (
    <select
      className={`min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-950 shadow-sm focus-visible:border-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 aria-invalid:border-red-700 ${className}`}
      {...props}
    />
  );
}
