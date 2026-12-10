import { createClient } from "@better-rest/core";
import { createTanstackQueryUtils } from "@better-rest/tanstack-query";

import { getContract } from "./contract.ts" with { type: "macro" };

export const client = createClient(getContract());
export const queries = createTanstackQueryUtils(client);
