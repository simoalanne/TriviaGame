import { createMcpHandler, fromJsonSchema, McpServer } from "@modelcontextprotocol/server";
import { createToolsFromRoutes, route } from "@rest-rpc/server";
import * as z from "zod";

import { isOwner } from "./base.ts";
import { cardRoutes } from "./cards.ts";
import { commonsRoutes, wikidataRoutes } from "./media.ts";

const tools = createToolsFromRoutes(
  { cards: cardRoutes, commons: commonsRoutes, wikidata: wikidataRoutes },
  { schemaConverter: (schema, io) => z.toJSONSchema(schema as z.ZodType, { io }) },
);

const mcp = createMcpHandler(({ requestInfo }) => {
  const owner = isOwner(requestInfo?.headers.get("authorization"));
  const server = new McpServer({ name: "trivia", version: "1.0.0" });
  for (const { definition, call } of tools) {
    const { name, inputSchema, outputSchema, ...config } = definition;
    server.registerTool(
      name,
      {
        ...config,
        inputSchema: fromJsonSchema<Record<string, unknown>>(inputSchema),
        ...(outputSchema && { outputSchema: fromJsonSchema(outputSchema) }),
      },
      (args) => call(args, { context: { owner, via: "mcp" } }),
    );
  }
  return server;
});

export const mcpRoute = route
  .$context<{ request: Request }>()
  .post("/mcp")
  .handler(({ context }) => mcp.fetch(context.request));
