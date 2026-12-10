import { extractContract } from "@better-rest/core";

import { gameRoutes } from "../server/games/routes.ts";

export function getContract() {
  return extractContract({ games: gameRoutes });
}
