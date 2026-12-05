import { cardRoutes } from "./cards.ts";
import { gameRoutes } from "./games.ts";
import { commonsRoutes, wikidataRoutes } from "./media.ts";

export const api = {
  cards: cardRoutes,
  games: gameRoutes,
  commons: commonsRoutes,
  wikidata: wikidataRoutes,
};
