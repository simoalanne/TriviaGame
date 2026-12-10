import { createContext, useContext } from "react";

import type { Rejection } from "../shared/game/rejections.ts";
import type { Locale } from "../shared/locales.ts";
import json from "./messages.json" with { type: "json" };

export type Messages = typeof json.en & { rejections: Record<Rejection, string> };

export const messages: Record<Locale, Messages> = json;

export const appName = "Trivia";

export const LocaleContext = createContext<Locale>("en");

export function useLocale() {
  return useContext(LocaleContext);
}

export function useMessages() {
  return messages[useLocale()];
}
