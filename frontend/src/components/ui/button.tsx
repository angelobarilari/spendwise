import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "outline" | "light";
  size?: "icon" | "sm" | "md" | "lg";
  children: ReactNode;
};

const variantClasses = {
  primary: "bg-emerald-800 text-white hover:bg-emerald-900",
  outline: "border border-emerald-800 bg-transparent text-emerald-900 hover:bg-emerald-50",
  light: "bg-white text-emerald-950 hover:bg-emerald-50",
};

const sizeClasses = {
  icon: "size-9 p-0",
  sm: "min-h-9 px-4 text-sm",
  md: "min-h-11 px-5 text-sm",
  lg: "min-h-12 px-6 text-base",
};

export function buttonClassNames(
  variant: NonNullable<ButtonProps["variant"]> = "primary",
  size: NonNullable<ButtonProps["size"]> = "md",
  className = "",
) {
  return `inline-flex items-center justify-center gap-2 rounded-xl font-bold transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 disabled:cursor-not-allowed disabled:opacity-50 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`;
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button className={buttonClassNames(variant, size, className)} {...props}>
      {children}
    </button>
  );
}
