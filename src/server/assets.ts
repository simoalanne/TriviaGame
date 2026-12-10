const dir = "dist/client";
const immutable = "public, max-age=31536000, immutable";

export async function loadBuiltFrontend() {
  const assets: Record<string, Response> = {};
  let page: Response | undefined;
  for await (const path of new Bun.Glob("**/*").scan(dir)) {
    const file = Bun.file(`${dir}/${path}`);
    if (path === "index.html") {
      page = new Response(await file.text(), {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" },
      });
    } else {
      assets[`/assets/${path}`] = new Response(await file.bytes(), {
        headers: { "content-type": file.type, "cache-control": immutable },
      });
    }
  }
  if (!page) throw new Error(`No built client in ${dir}; run bun run build`);
  return { page, assets };
}
