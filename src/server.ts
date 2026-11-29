import { createApp, onError, RouteError } from "@rest-rpc/server";

import { isOwner } from "./api/base.ts";
import { mcpRoute } from "./api/mcp.ts";
import { openApiRoute } from "./api/openapi.ts";
import { api } from "./api/router.ts";
import { buildAssets } from "./page/assets.ts";
import { pageRoutes } from "./page/routes.tsx";

const app = createApp(
  { ...api, page: pageRoutes(await buildAssets()), mcp: mcpRoute, openapi: openApiRoute },
  {
    interceptors: [
      onError((error) => {
        if (!(error instanceof RouteError && error.status < 500)) console.error(error);
      }),
    ],
    context: (request) => ({
      owner: isOwner(request.headers.get("authorization")),
      via: "api" as const,
      request,
    }),
    sse: { keepAlive: 20_000, initialComment: true },
  },
);

Bun.serve(app);
