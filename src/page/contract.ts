import { extractContract } from "@better-rest/core";

import { gameRoutes } from "../api/games.ts";

export function getContract() {
  return extractContract({ games: gameRoutes });
}
