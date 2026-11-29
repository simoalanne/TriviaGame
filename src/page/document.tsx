import type { ReactNode } from "react";

import type { Assets } from "./assets.ts";

export function Document({
  assets,
  title = "Ringside",
  island,
  children,
}: {
  assets: Assets;
  title?: string;
  island?: unknown;
  children: ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#0d1f1d" />
        <title>{title}</title>
        <meta name="description" content="Trivia around one board, for 2 to 4 players." />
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
            dangerouslySetInnerHTML={{ __html: JSON.stringify(island).replaceAll("<", "\\u003c") }}
          />
        )}
      </body>
    </html>
  );
}

export function Header({ children }: { children?: ReactNode }) {
  return (
    <header className="flex min-h-9 items-center gap-2.5">
      <a href="/" className="font-display text-xl font-extrabold tracking-tight">
        Ringside
      </a>
      <div className="flex-1" />
      {children}
    </header>
  );
}

export function Footer() {
  return (
    <footer className="flex justify-center gap-3.5 pt-4.5 text-xs text-muted">
      <span>Ringside</span>
      <span>2–4 players</span>
    </footer>
  );
}
