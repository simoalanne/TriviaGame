import { createOpenApiDocument, route } from "@rest-rpc/server";
import * as z from "zod";

import { api } from "./router.ts";

const document = createOpenApiDocument(api, {
  info: { title: "Trivia API", version: "1.0.0" },
  schemaConverter: (schema, io) => z.toJSONSchema(schema as z.ZodType, { io }),
});

export const openApiRoute = route.get("/api/openapi.json").static(document);
