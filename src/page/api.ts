import { createClient } from "@rest-rpc/core";
import { createTanstackQueryUtils } from "@rest-rpc/tanstack-query";

import { getContract } from "./contract.ts" with { type: "macro" };

export const client = createClient(getContract());
export const queries = createTanstackQueryUtils(client);
