import { buildAssets } from "../src/page/assets.ts";

const assets = await buildAssets();

const result = await Bun.build({
  entrypoints: [`${import.meta.dir}/../src/server.ts`],
  outdir: `${import.meta.dir}/../dist`,
  target: "bun",
  packages: "external",
  plugins: [
    {
      name: "prebuilt-assets",
      setup(build) {
        build.onLoad({ filter: /\/src\/page\/assets\.ts$/ }, () => ({
          contents: `export const buildAssets = async () => (${JSON.stringify(assets)});`,
          loader: "ts",
        }));
      },
    },
  ],
});
if (!result.success) throw new AggregateError(result.logs, "Server build failed");
