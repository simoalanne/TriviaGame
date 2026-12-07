import { createApp, onError, RouteError } from "@better-rest/server";

import { isOwner } from "./api/base.ts";
import { mcp } from "./api/mcp.ts";
import { openApiDocument } from "./api/openapi.ts";
import { api } from "./api/router.ts";
import { buildAssets } from "./page/assets.ts";
import { pageRoutes } from "./page/routes.tsx";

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

Bun.serve({
  ...app,
  routes: {
    ...app.routes,
    ...pageRoutes(await buildAssets()),
    "/mcp": { POST: (request) => mcp.fetch(request) },
    "/api/openapi.json": Response.json(openApiDocument),
  },
});
