import tailwind from "bun-plugin-tailwind";

export async function buildFrontend() {
  const result = await Bun.build({
    entrypoints: [`${import.meta.dir}/index.html`],
    plugins: [tailwind],
    minify: true,
    publicPath: "/assets/",
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
  });
  if (!result.success) throw new AggregateError(result.logs, "Client build failed");
  const assets: Record<string, Response> = {};
  let page: Response | undefined;
  for (const output of result.outputs) {
    if (output.path.endsWith(".html")) {
      page = new Response(output, { headers: { "cache-control": "no-cache" } });
    } else {
      assets[`/assets/${output.path.replace(/^\.\//, "")}`] = new Response(output, {
        headers: { "cache-control": "public, max-age=31536000, immutable" },
      });
    }
  }
  if (!page) throw new Error("Client build has no HTML output");
  return { page, assets };
}
