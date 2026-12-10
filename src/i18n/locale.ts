import type { Rejection } from "../game/rules.ts";
import json from "./messages.json" with { type: "json" };

export type Locale = keyof typeof json;

export type Messages = typeof json.en & { rejections: Record<Rejection, string> };

export const messages: Record<Locale, Messages> = json;

export const locales = Object.keys(json) as Locale[];

export const isLocale = (value: unknown): value is Locale =>
  locales.some((locale) => locale === value);

const localeCookie = "locale";

export const localeCookieHeader = (locale: Locale) =>
  `${localeCookie}=${locale}; path=/; max-age=31536000; samesite=lax`;

export function requestLocale(
  cookie: string | undefined,
  acceptLanguage: string | undefined,
): Locale {
  const chosen = cookie?.match(new RegExp(`(?:^|;\\s*)${localeCookie}=([^;]+)`))?.[1];
  return isLocale(chosen) ? chosen : preferredLocale(acceptLanguage);
}

export function preferredLocale(acceptLanguage: string | undefined): Locale {
  const ranked = (acceptLanguage ?? "")
    .split(",")
    .map((part) => {
      const [tag = "", ...params] = part.trim().split(";");
      const q = params.find((p) => p.trim().startsWith("q="));
      return { language: tag.split("-")[0]?.toLowerCase(), q: q ? Number(q.trim().slice(2)) : 1 };
    })
    .filter(({ q }) => q > 0)
    .sort((a, b) => b.q - a.q);
  for (const { language } of ranked) {
    if (isLocale(language)) return language;
  }
  return "en";
}
