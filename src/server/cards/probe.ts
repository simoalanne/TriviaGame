import type { Media } from "../../shared/cards.ts";

const userAgent = process.env.USER_AGENT || "trivia-game";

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
