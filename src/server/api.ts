import { createOpenApiDocument } from "@better-rest/server";

import { cardRoutes, collectionRoutes } from "./cards/routes.ts";
import { gameRoutes } from "./games/routes.ts";
import { commonsRoutes, wikidataRoutes } from "./wikimedia/routes.ts";

export const api = {
  cards: cardRoutes,
  collections: collectionRoutes,
  games: gameRoutes,
  commons: commonsRoutes,
  wikidata: wikidataRoutes,
};

export const openApiDocument = createOpenApiDocument(api, {
  info: { title: "Trivia API", version: "1.0.0" },
});
