import { createApp, onError, RouteError } from "@better-rest/server";
import type { HTMLBundle } from "bun";

import { isOwner } from "./api/base.ts";
import { mcp } from "./api/mcp.ts";
import { openApiDocument } from "./api/openapi.ts";
import { api } from "./api/router.ts";
import { pageRoutes } from "./page/routes.ts";

const app = createApp(api, {
  interceptors: [
    onError((error) => {
      if (!(error instanceof RouteError && error.status < 500)) console.error(error);
    }),
  ],
  context: (request) => ({
    owner: isOwner(request.headers.get("authorization")),
    via: "api" as const,
  }),
  sse: { keepAlive: 5_000, initialComment: true },
});

export function serve(
  page: HTMLBundle | Response,
  assets: Record<string, Response> = {},
  development = false,
) {
  return Bun.serve({
    ...app,
    routes: {
      ...app.routes,
      ...pageRoutes(page),
      ...assets,
      "/mcp": { POST: (request) => mcp.fetch(request) },
      "/api/openapi.json": Response.json(openApiDocument),
    },
    development: development && { hmr: true, console: true },
  });
}
