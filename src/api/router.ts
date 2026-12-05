import { cardRoutes } from "./cards.ts";
import { collectionRoutes } from "./collections.ts";
import { gameRoutes } from "./games.ts";
import { commonsRoutes, wikidataRoutes } from "./media.ts";

export const api = {
  cards: cardRoutes,
  collections: collectionRoutes,
  games: gameRoutes,
  commons: commonsRoutes,
  wikidata: wikidataRoutes,
};
