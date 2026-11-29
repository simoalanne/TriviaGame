import type { ReactNode } from "react";

import { LocaleSwitcher } from "../i18n/locale-switcher.tsx";
import { messages, type Locale } from "../i18n/locale.ts";
import { LocaleContext, useLocale, useMessages } from "../i18n/use-messages.ts";
import type { Assets } from "./assets.ts";

export const appName = "Trivia";

const favicon = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="1" y="4" width="30" height="24" rx="8" fill="#dfa458"/><path d="M12 13a4 4 0 1 1 5.6 3.7c-1 .5-1.6 1.2-1.6 2.3v.5" fill="none" stroke="#2b1c08" stroke-width="3" stroke-linecap="round"/><circle cx="16" cy="23.5" r="1.8" fill="#2b1c08"/></svg>',
)}`;

export function Document({
  assets,
  locale,
  title = appName,
  island,
  children,
}: {
  assets: Assets;
  locale: Locale;
  title?: string;
  island?: unknown;
  children: ReactNode;
}) {
  return (
    <LocaleContext value={locale}>
      <html lang={locale}>
        <head>
          <meta charSet="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
          <meta name="theme-color" content="#0d1f1d" />
          <title>{title}</title>
          <link rel="icon" href={favicon} />
          <meta name="description" content={messages[locale].description} />
          {assets.fonts.map((font) => (
            <link key={font} rel="preload" href={font} as="font" type="font/woff2" crossOrigin="" />
          ))}
          <link rel="stylesheet" href={assets.stylesheet} />
          {island !== undefined && <script type="module" src={assets.script} />}
        </head>
        <body>
          <div id="app">{children}</div>
          {island !== undefined && (
            <script
              id="props"
              type="application/json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify(island).replaceAll("<", "\\u003c"),
              }}
            />
          )}
        </body>
      </html>
    </LocaleContext>
  );
}

export function Header({ path, children }: { path?: string; children?: ReactNode }) {
  return (
    <header className="flex min-h-9 items-center gap-2.5">
      <a href={`/${useLocale()}`} className="font-display text-xl font-extrabold tracking-tight">
        {appName}
      </a>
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
