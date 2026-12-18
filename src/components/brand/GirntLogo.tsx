import React from "react";

export const GIRNT_MARK_PATH =
  "M0 0H1000V380H884.2A402.5 402.5 0 1 0 884.81 618H500V500H1000V1000H0Z";

export interface GirntMarkProps {
  size?: number;
  color?: string;
  className?: string;
}

export function GirntMark({
  size = 26,
  color = "currentColor",
  className = "",
}: GirntMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1000 1000"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d={GIRNT_MARK_PATH} fill={color} />
    </svg>
  );
}

export interface GirntWordmarkProps {
  markSize?: number;
  variant?: "dark-bg" | "light-bg" | "cobalt";
  className?: string;
}

export function GirntWordmark({
  markSize = 26,
  variant = "light-bg",
  className = "",
}: GirntWordmarkProps) {
  const markColor =
    variant === "dark-bg"
      ? "#F4F8FF"
      : variant === "cobalt"
        ? "#2449F5"
        : "#10172B";

  const textClass =
    variant === "dark-bg" ? "text-[#F4F8FF]" : "text-[#10172B]";

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <GirntMark size={markSize} color={markColor} />
      <span
        className={`text-[21px] font-medium tracking-[-0.04em] leading-none ${textClass}`}
      >
        girnt
      </span>
    </span>
  );
}
