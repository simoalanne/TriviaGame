import { createApp, onError, RouteError } from "@better-rest/server";

import { isOwner } from "./api/base.ts";
import { mcp } from "./api/mcp.ts";
import { openApiDocument } from "./api/openapi.ts";
import { api } from "./api/router.ts";
import { buildFrontend } from "./page/frontend.ts";
import { pageRoutes } from "./page/routes.ts";

const production = process.env.NODE_ENV === "production";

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

const frontend = production
  ? await buildFrontend()
  : { page: (await import("./page/index.html")).default, assets: {} };

Bun.serve({
  ...app,
  routes: {
    ...app.routes,
    ...pageRoutes(frontend.page),
    ...frontend.assets,
    "/mcp": { POST: (request) => mcp.fetch(request) },
    "/api/openapi.json": Response.json(openApiDocument),
  },
  development: !production && { hmr: true, console: true },
});
