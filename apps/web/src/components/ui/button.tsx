import React from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold select-none border " +
  "transition-[background-color,border-color,color,transform,box-shadow] duration-150 " +
  "active:translate-y-px disabled:pointer-events-none disabled:opacity-50 " +
  "[&_svg]:shrink-0";

const variants: Record<Variant, string> = {
  primary:
    "border-accent bg-accent text-accent-ink hover:border-accent-strong hover:bg-accent-strong shadow-[0_1px_2px_rgb(0_0_0/0.18)]",
  secondary:
    "border-line-strong bg-raised text-fg hover:border-white/30 hover:bg-white/[0.09]",
  ghost: "border-transparent text-muted hover:text-fg hover:bg-white/[0.07]"
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-[13px] rounded-lg",
  md: "h-10 px-4 text-sm rounded-lg",
  lg: "h-12 px-5 text-[15px] rounded-xl"
};

/** Class string for anything that should look like a button (links included). */
export function buttonStyles({
  variant = "primary",
  size = "md",
  className
}: {
  variant?: Variant;
  size?: Size;
  className?: string;
} = {}): string {
  return cn(base, variants[variant], sizes[size], className);
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonStyles({ variant, size, className })} {...props} />;
}
