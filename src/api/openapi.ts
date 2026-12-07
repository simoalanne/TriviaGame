import { createOpenApiDocument } from "@better-rest/server";

import { api } from "./router.ts";

export const openApiDocument = createOpenApiDocument(api, {
  info: { title: "Trivia API", version: "1.0.0" },
});
