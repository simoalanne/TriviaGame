import { rm } from "node:fs/promises";

import tailwind from "bun-plugin-tailwind";

const outdir = `${import.meta.dir}/../dist/client`;
await rm(outdir, { recursive: true, force: true });

const result = await Bun.build({
  entrypoints: [`${import.meta.dir}/../src/client/index.html`],
  outdir,
  plugins: [tailwind],
  minify: true,
  publicPath: "/assets/",
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
});
if (!result.success) throw new AggregateError(result.logs, "Client build failed");
