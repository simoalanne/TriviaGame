import type { ReactNode } from "react";

import { LocaleSwitcher } from "../i18n/locale-switcher.tsx";
import { messages, type Locale } from "../i18n/locale.ts";
import { LocaleContext, useLocale, useMessages } from "../i18n/use-messages.ts";
import type { Assets } from "./assets.ts";

export function Document({
  assets,
  locale,
  title = "Ringside",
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
        Ringside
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
      <span>Ringside</span>
      <span>{t.players}</span>
    </footer>
  );
}
