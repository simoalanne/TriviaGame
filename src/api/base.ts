import { timingSafeEqual } from "node:crypto";

import { route } from "@rest-rpc/server";

export function isOwner(authorization: string | null | undefined) {
  const token = process.env.OWNER_TOKEN;
  if (!token || !authorization) return false;
  const expected = Buffer.from(`Bearer ${token}`);
  const actual = Buffer.from(authorization);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

declare module "@rest-rpc/server" {
  interface DefaultMeta {
    access: "public" | "owner";
  }
}

export type Via = "api" | "mcp";

export const root = route
  .$context<{ owner: boolean; via: Via }>()
  .error("UNAUTHORIZED", { status: 401 })
  .use(({ route, context, errors, next }) => {
    if (route.meta?.access === "owner" && !context.owner) throw errors.UNAUTHORIZED();
    return next();
  });

export const base = root.prefix("/api");
