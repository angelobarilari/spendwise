import { ChevronDown } from "lucide-react";
import type { SelectHTMLAttributes } from "react";

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  containerClassName?: string;
};

export function Select({
  className = "",
  containerClassName = "w-full",
  children,
  ...selectProps
}: SelectProps) {
  return (
    <div className={`relative ${containerClassName}`}>
      <select
        className={`h-11 w-full appearance-none rounded-xl border border-slate-300 bg-white px-3 pr-9 text-slate-900 outline-none focus-visible:border-emerald-700 focus-visible:ring-2 focus-visible:ring-emerald-700/20 ${className}`}
        {...selectProps}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2 text-slate-900"
      />
    </div>
  );
}
