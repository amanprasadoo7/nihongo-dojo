"use client";

import { forwardRef, type ReactNode } from "react";
import { motion, type HTMLMotionProps } from "framer-motion";

export type TactileVariant = "primary" | "vermilion" | "secondary" | "ghost";
export type TactileSize = "sm" | "md" | "lg";

interface TactileButtonProps extends Omit<HTMLMotionProps<"button">, "children"> {
  variant?: TactileVariant;
  size?: TactileSize;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<TactileVariant, string> = {
  primary:
    "bg-[#3E7B5A] text-white border border-[#2C5A41] border-b-[3px] active:border-b-[1px] hover:bg-[#356B4E]",
  vermilion:
    "bg-[#C9543F] text-white border border-[#9E3E2D] border-b-[3px] active:border-b-[1px] hover:bg-[#B84834]",
  secondary:
    "bg-white text-[#1E2421] border border-[#E6DFD3] border-b-[3px] active:border-b-[1px] hover:bg-[#F7F3EC]",
  ghost:
    "bg-transparent text-[#6A706C] border border-transparent hover:bg-[#F3EDE3] hover:text-[#1E2421]",
};

const SIZE_CLASSES: Record<TactileSize, string> = {
  sm: "px-3 py-1.5 text-xs rounded-xl min-h-[36px]",
  md: "px-4 py-2.5 text-sm rounded-2xl min-h-[44px]",
  lg: "px-6 py-3 text-base rounded-2xl min-h-[48px]",
};

export const TactileButton = forwardRef<HTMLButtonElement, TactileButtonProps>(
  function TactileButton(
    {
      variant = "primary",
      size = "md",
      className = "",
      disabled,
      children,
      type = "button",
      ...rest
    },
    ref
  ) {
    return (
      <motion.button
        ref={ref}
        type={type}
        disabled={disabled}
        whileTap={disabled ? undefined : { y: 2 }}
        transition={{ type: "spring", stiffness: 320, damping: 26 }}
        className={[
          "inline-flex items-center justify-center gap-2 font-semibold transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3E7B5A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2]",
          "disabled:opacity-45 disabled:pointer-events-none select-none",
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          className,
        ].join(" ")}
        {...rest}
      >
        {children}
      </motion.button>
    );
  }
);
