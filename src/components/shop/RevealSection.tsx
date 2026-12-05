import type { ReactNode } from "react";

interface RevealSectionProps {
  children: ReactNode;
  className?: string;
}

export function RevealSection({ children, className }: RevealSectionProps) {
  return <div className={className}>{children}</div>;
}
