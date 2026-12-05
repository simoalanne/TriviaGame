import { createClient, route, routeError } from "@rest-rpc/server";
import * as z from "zod";

import { locales } from "../i18n/locale.ts";
import type { Media } from "../schemas.ts";
import { base } from "./base.ts";

const userAgent = process.env.USER_AGENT || "trivia-game";

const UpstreamError = routeError("UPSTREAM_ERROR", {
  status: 502,
  data: z.object({ status: z.int(), message: z.string() }),
});

const page = z.object({
  title: z.string(),
  index: z.number().optional(),
  missing: z.boolean().optional(),
  imageinfo: z
    .array(
      z.object({
        url: z.string(),
        thumburl: z.string().optional(),
        descriptionurl: z.string(),
        mediatype: z.string(),
        extmetadata: z.record(z.string(), z.object({ value: z.string().optional() })).optional(),
      }),
    )
    .optional(),
  videoinfo: z
    .array(
      z.object({
        derivatives: z.array(z.object({ src: z.string(), type: z.string() })).optional(),
      }),
    )
    .optional(),
});

type Page = z.infer<typeof page>;

const commonsQuery = z.object({
  action: z.literal("query"),
  format: z.literal("json"),
  formatversion: z.literal(2),
  prop: z.string(),
  iiprop: z.string(),
  iiurlwidth: z.number(),
  iiextmetadatafilter: z.string(),
  iiextmetadatalanguage: z.string(),
  viprop: z.string(),
  generator: z.literal("search").optional(),
  gsrnamespace: z.number().optional(),
  gsrsearch: z.string().optional(),
  gsrlimit: z.number().optional(),
  gsroffset: z.number().optional(),
  titles: z.string().optional(),
});

const commonsApi = {
  query: route
    .get("/w/api.php")
    .query(commonsQuery)
    .response(
      z.union([
        z.object({ error: z.object({ code: z.string(), info: z.string() }) }),
        z.object({
          query: z.object({ pages: z.array(page) }).optional(),
          continue: z.object({ gsroffset: z.number().optional() }).optional(),
        }),
      ]),
    ),
};

const binding = z.object({
  type: z.string(),
  value: z.string(),
  "xml:lang": z.string().optional(),
});

const wikidataApi = {
  sparql: route
    .get("/sparql")
    .query(z.object({ query: z.string(), format: z.literal("json") }))
    .response(
      z.object({
        head: z.object({ vars: z.array(z.string()) }),
        results: z.object({ bindings: z.array(z.record(z.string(), binding)) }),
      }),
    ),
};

const options = { headers: { "user-agent": userAgent }, validateResponses: true };
const commonsClient = createClient(commonsApi, {
  origin: "https://commons.wikimedia.org",
  ...options,
});
const wikidataClient = createClient(wikidataApi, {
  origin: "https://query.wikidata.org",
  ...options,
});

const fetchOptions = () => ({ signal: AbortSignal.timeout(20_000) });

async function upstream<T>(request: PromiseLike<{ body: T }>) {
  try {
    return (await request).body;
  } catch (error) {
    const cause: unknown = error instanceof Error ? error.cause : undefined;
    const status =
      cause && typeof cause === "object" && "status" in cause && typeof cause.status === "number"
        ? cause.status
        : 502;
    const detail =
      cause && typeof cause === "object" && "body" in cause ? cause.body : (cause ?? "");
    const message = `${String(error)} ${typeof detail === "string" ? detail : JSON.stringify(detail)}`;
    throw new UpstreamError({ data: { status, message: message.trim().slice(0, 2000) } });
  }
}

export async function probe({ kind, url }: Media) {
  try {
    const response = await fetch(url, {
      headers: { "user-agent": userAgent, range: "bytes=0-0" },
      signal: AbortSignal.timeout(8000),
    });
    await response.body?.cancel();
    if (response.status === 429) return null;
    if (!response.ok) return `The file answered HTTP ${response.status}`;
    const type = response.headers.get("content-type") ?? "";
    const fits =
      kind === "IMAGE"
        ? type.startsWith("image/")
        : type.startsWith("audio/") || type === "application/ogg";
    return fits ? null : `The file is served as ${type || "an unknown type"}, not ${kind}`;
  } catch (error) {
    return `The file could not be fetched: ${String(error)}`;
  }
}

async function commons(
  params: Pick<
    z.input<typeof commonsQuery>,
    | "iiextmetadatalanguage"
    | "generator"
    | "gsrnamespace"
    | "gsrsearch"
    | "gsrlimit"
    | "gsroffset"
    | "titles"
  >,
) {
  const body = await upstream(
    commonsClient.query({
      query: {
        action: "query",
        format: "json",
        formatversion: 2,
        prop: "imageinfo|videoinfo",
        iiprop: "url|mediatype|extmetadata",
        iiurlwidth: 960,
        iiextmetadatafilter: "ImageDescription|ObjectName|Artist|Credit|LicenseShortName",
        viprop: "derivatives",
        ...params,
      },
      fetchOptions: fetchOptions(),
    }),
  );
  if ("error" in body) {
    throw new UpstreamError({
      data: { status: 400, message: `${body.error.code}: ${body.error.info}` },
    });
  }
  return body;
}

const entities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
  nbsp: " ",
};

const plain = (html = "") =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => entities[name] ?? "")
    .replace(/\s+/g, " ")
    .trim();

const clip = (value: string, max: number) =>
  value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;

const withoutQuery = (url: string) => url.split("?")[0] ?? url;

function toResult(page: Page) {
  const info = page.imageinfo?.[0];
  const kind =
    info?.mediatype === "AUDIO"
      ? "AUDIO"
      : info?.mediatype === "BITMAP" || info?.mediatype === "DRAWING"
        ? "IMAGE"
        : null;
  if (!info || !kind) return [];
  const meta = (key: string) => plain(info.extmetadata?.[key]?.value);
  const mp3 = page.videoinfo?.[0]?.derivatives?.find((d) => d.type === "audio/mpeg")?.src;
  const description = meta("ImageDescription");
  const author = meta("Artist") || meta("Credit").split(". ")[0] || "Unknown";
  const license = meta("LicenseShortName");
  const media: Media = {
    kind,
    url: withoutQuery((kind === "IMAGE" ? info.thumburl : mp3) ?? info.url),
    alt: clip(description || meta("ObjectName") || page.title.replace(/^File:/, ""), 200),
    ...(license && {
      credit: {
        author: clip(author, 100),
        license: clip(license, 40),
        sourceUrl: info.descriptionurl,
      },
    }),
  };
  return [{ title: page.title, description: clip(description, 1000), media }];
}

function fileTitle(name: string) {
  const path = name.split("Special:FilePath/")[1];
  const file = path ? decodeURIComponent(path) : name;
  return file.startsWith("File:") ? file : `File:${file}`;
}

const language = z
  .enum(locales)
  .default("fi")
  .describe("The language to prefer for descriptions, when a file has several");

const owner = base.meta({ access: "owner" }).error(UpstreamError);

export const commonsRoutes = {
  search: owner
    .get("/commons/search")
    .query(
      z.object({
        query: z
          .string()
          .trim()
          .min(1)
          .describe(
            "Wikimedia Commons search syntax, passed on as is: words, quoted phrases, -exclusions, incategory:, filetype:bitmap or filetype:audio, haswbstatement:P180=Q… for files that depict a Wikidata item",
          ),
        limit: z.coerce.number<number>().int().min(1).max(50).default(10),
        offset: z.coerce.number<number>().int().min(0).default(0),
        language,
      }),
    )
    .openAPI({
      summary:
        "Search Wikimedia Commons for images and sounds. Each result's media is ready to use as a card entry's media; rewrite its alt in the card's language. Videos, PDFs and other files are left out.",
    })
    .handler(async ({ query }) => {
      const json = await commons({
        generator: "search",
        gsrnamespace: 6,
        gsrsearch: query.query,
        gsrlimit: query.limit,
        gsroffset: query.offset,
        iiextmetadatalanguage: query.language,
      });
      const pages = (json.query?.pages ?? []).toSorted((a, b) => (a.index ?? 0) - (b.index ?? 0));
      return { results: pages.flatMap(toResult), nextOffset: json.continue?.gsroffset ?? null };
    }),
  files: owner
    .post("/commons/files")
    .body(
      z.object({
        titles: z
          .array(z.string().trim().min(1))
          .min(1)
          .max(50)
          .describe(
            'Commons file names, with or without "File:", or the Special:FilePath URLs Wikidata gives for image (P18) and audio (P51) statements',
          ),
        language,
      }),
    )
    .openAPI({
      summary:
        "Get Wikimedia Commons files by name, each ready to use as a card entry's media, however they were found",
    })
    .handler(async ({ body }) => {
      const json = await commons({
        titles: body.titles.map(fileTitle).join("|"),
        iiextmetadatalanguage: body.language,
      });
      const pages = json.query?.pages ?? [];
      return {
        results: pages.flatMap(toResult),
        missing: pages.filter((page) => page.missing).map((page) => page.title),
      };
    }),
};

export const wikidataRoutes = {
  sparql: owner
    .post("/wikidata/sparql")
    .body(z.object({ query: z.string().trim().min(1) }))
    .openAPI({
      summary:
        "Run a read-only SPARQL query on the Wikidata Query Service and get its JSON results as they are. Use it to find subjects, their Finnish labels and their media, like image (P18) or audio (P51).",
    })
    .handler(async ({ body }) => {
      return upstream(
        wikidataClient.sparql({
          query: { query: body.query, format: "json" },
          fetchOptions: fetchOptions(),
        }),
      );
    }),
};
