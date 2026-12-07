import { createToolsFromRoutes } from "@better-rest/server";
import { createMcpHandler, fromJsonSchema, McpServer } from "@modelcontextprotocol/server";

import { isOwner } from "./base.ts";
import { cardRoutes } from "./cards.ts";
import { collectionRoutes } from "./collections.ts";
import { commonsRoutes, wikidataRoutes } from "./media.ts";

const tools = createToolsFromRoutes({
  cards: cardRoutes,
  collections: collectionRoutes,
  commons: commonsRoutes,
  wikidata: wikidataRoutes,
});

export const mcp = createMcpHandler(({ requestInfo }) => {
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
      (args, { mcpReq }) => call(args, { context: { owner, via: "mcp" }, signal: mcpReq.signal }),
    );
  }
  return server;
});
