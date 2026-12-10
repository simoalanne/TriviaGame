import { describe, expect, it } from "bun:test";

import { preferredLocale, requestLocale } from "./locales.ts";

describe("preferredLocale", () => {
  it("picks the first supported language by quality", () => {
    expect(preferredLocale("de-DE,fi;q=0.8,en;q=0.5")).toBe("fi");
    expect(preferredLocale("en;q=0.3,fi-FI;q=0.9")).toBe("fi");
    expect(preferredLocale("en-GB,fi")).toBe("en");
  });

  it("falls back to English", () => {
    expect(preferredLocale(undefined)).toBe("en");
    expect(preferredLocale("de,sv")).toBe("en");
    expect(preferredLocale("fi;q=0")).toBe("en");
  });
});

describe("requestLocale", () => {
  it("prefers the chosen language over the browser's", () => {
    expect(requestLocale("a=1; locale=fi", "en")).toBe("fi");
  });

  it("ignores an unsupported cookie value", () => {
    expect(requestLocale("locale=sv", "fi")).toBe("fi");
  });
});
