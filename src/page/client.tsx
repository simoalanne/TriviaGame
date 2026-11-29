import { hydrateRoot } from "react-dom/client";

import { isLocale } from "../i18n/locale.ts";
import { LocaleContext } from "../i18n/use-messages.ts";
import { GameRoot, type GameProps } from "./game.tsx";

const app = document.getElementById("app");
const props = document.getElementById("props")?.textContent;
const { lang } = document.documentElement;
if (app && props) {
  hydrateRoot(
    app,
    <LocaleContext value={isLocale(lang) ? lang : "en"}>
      <GameRoot {...(JSON.parse(props) as GameProps)} />
    </LocaleContext>,
  );
}
