import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRoot, type Root } from "react-dom/client";

import { isLocale, localeCookieHeader } from "../shared/locales.ts";
import { LocaleContext } from "./messages.ts";
import { GamePage } from "./pages/game/game.tsx";
import { codePattern, Home } from "./pages/landing/landing.tsx";

const [, locale, segment, rawCode] = location.pathname.split("/");
const code = segment === "g" && rawCode ? rawCode.toUpperCase() : null;

if (!isLocale(locale)) {
  location.replace("/");
} else if (code && !codePattern.test(code)) {
  location.replace(`/${locale}?error=GAME_NOT_FOUND`);
} else {
  document.documentElement.lang = locale;
  document.cookie = localeCookieHeader(locale);
  if (code && code !== rawCode) history.replaceState(null, "", `/${locale}/g/${code}`);

  type HotData = { root?: Root; queryClient?: QueryClient };
  const hot = import.meta.hot.data as HotData;
  hot.queryClient ??= new QueryClient();
  hot.root ??= createRoot(document.getElementById("app") as HTMLElement);
  hot.root.render(
    <LocaleContext value={locale}>
      <QueryClientProvider client={hot.queryClient}>
        {code ? <GamePage code={code} /> : <Home />}
      </QueryClientProvider>
    </LocaleContext>,
  );
}
