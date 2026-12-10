import type { HTMLBundle } from "bun";

import { requestLocale } from "../i18n/locale.ts";
import llms from "./llms.txt" with { type: "text" };
import robots from "./robots.txt" with { type: "text" };

const text = (body: string, type = "text/plain") =>
  new Response(body, {
    headers: { "content-type": `${type}; charset=utf-8`, "cache-control": "public, max-age=3600" },
  });

const preference = (request: Request, path = "") =>
  new Response(null, {
    status: 302,
    headers: {
      location: `/${requestLocale(
        request.headers.get("cookie") ?? undefined,
        request.headers.get("accept-language") ?? undefined,
      )}${path}`,
      vary: "accept-language, cookie",
    },
  });

export function pageRoutes(page: HTMLBundle | Response) {
  return {
    "/robots.txt": text(robots),
    "/llms.txt": text(llms, "text/markdown"),
    "/": (request: Request) => preference(request),
    "/g/:code": (request: Bun.BunRequest<"/g/:code">) =>
      preference(request, `/g/${request.params.code}`),
    "/:locale": page,
    "/:locale/g/:code": page,
  };
}
