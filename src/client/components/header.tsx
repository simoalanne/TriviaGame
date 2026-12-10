import { GlobeIcon } from "lucide-react";
import type { ReactNode } from "react";

import { locales } from "../../shared/locales.ts";
import { messages, useLocale, useMessages } from "../messages.ts";

function LocaleSwitcher({ path = "" }: { path?: string }) {
  const current = useLocale();
  const t = useMessages();
  return (
    <>
      <button
        type="button"
        className="pill [anchor-name:--locale]"
        aria-label={t.language}
        popoverTarget="locale-menu"
      >
        <GlobeIcon />
      </button>
      <nav
        id="locale-menu"
        popover="auto"
        aria-label={t.language}
        className="inset-auto m-0 mt-2 min-w-32 rounded-2xl bg-board p-1 text-ink shadow-lg [position-anchor:--locale] [position-area:bottom_span-left]"
      >
        {locales.map((option) => (
          <a
            key={option}
            href={`/${option}${path}`}
            lang={option}
            aria-current={option === current ? "page" : undefined}
            className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-sm font-semibold hover:bg-ink/10 focus-visible:bg-ink/10 aria-[current=page]:bg-ink/10"
          >
            {messages[option].flag} {messages[option].languageName}
          </a>
        ))}
      </nav>
    </>
  );
}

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
