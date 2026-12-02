import * as RadixLabel from "@radix-ui/react-label";
import type { ComponentProps } from "react";

export function Label({ className = "", ...props }: ComponentProps<typeof RadixLabel.Root>) {
  return (
    <RadixLabel.Root className={`text-sm font-semibold text-slate-800 ${className}`} {...props} />
  );
}
