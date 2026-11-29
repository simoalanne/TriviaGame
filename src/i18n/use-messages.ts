import { createContext, useContext } from "react";

import { messages, type Locale } from "./locale.ts";

export const LocaleContext = createContext<Locale>("en");

export function useLocale() {
  return useContext(LocaleContext);
}

export function useMessages() {
  return messages[useLocale()];
}
