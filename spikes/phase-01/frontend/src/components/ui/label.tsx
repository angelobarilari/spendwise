import * as LabelPrimitive from "@radix-ui/react-label";
import type { ComponentProps } from "react";

type LabelProps = ComponentProps<typeof LabelPrimitive.Root>;

export function Label({ className = "", ...props }: LabelProps) {
  return (
    <LabelPrimitive.Root className={`text-sm font-medium text-slate-800 ${className}`} {...props} />
  );
}
