import { extractContract } from "@rest-rpc/core";

import { gameRoutes } from "../api/games.ts";

export function getContract() {
  return extractContract({ games: gameRoutes });
}
