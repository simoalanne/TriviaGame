import type { ReactNode } from "react";

import { LocaleSwitcher } from "../i18n/locale-switcher.tsx";
import { useMessages } from "../i18n/use-messages.ts";

export const appName = "Trivia";

export function Header({
  path,
  start,
  className = "",
  children,
}: {
  path?: string;
  start?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <header className={`flex min-h-9 flex-wrap items-center gap-2.5 ${className}`}>
      {start}
      <div className="flex-1" />
      <LocaleSwitcher path={path} />
      {children}
    </header>
  );
}

export function Footer() {
  const t = useMessages();
  return (
    <footer className="flex justify-center gap-3.5 pt-4.5 text-xs text-muted">
      <span>{appName}</span>
      <span>{t.players}</span>
    </footer>
  );
}
