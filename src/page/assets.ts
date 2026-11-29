import { rm } from "node:fs/promises";
import { relative } from "node:path";

import bricolage from "@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2" with { type: "file" };
import instrument from "@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2" with { type: "file" };
import tailwind from "bun-plugin-tailwind";

const publicDir = `${import.meta.dir}/../../public`;
const fonts = { "/fonts/bricolage.woff2": bricolage, "/fonts/instrument.woff2": instrument };

export async function buildAssets() {
  await rm(`${publicDir}/assets`, { recursive: true, force: true });
  const result = await Bun.build({
    entrypoints: [`${import.meta.dir}/client.tsx`, `${import.meta.dir}/../styles.css`],
    outdir: `${publicDir}/assets`,
    target: "browser",
    splitting: true,
    minify: process.env.NODE_ENV === "production",
    naming: "[name]-[hash].[ext]",
    publicPath: "/assets/",
    plugins: [tailwind],
    external: Object.keys(fonts),
  });
  if (!result.success) throw new AggregateError(result.logs, "Client build failed");
  await Promise.all(
    Object.entries(fonts).map(([path, file]) => Bun.write(`${publicDir}${path}`, Bun.file(file))),
  );

  const paths: `/${string}`[] = [
    ...result.outputs.map((file) => `/${relative(publicDir, file.path)}` as const),
    ...(Object.keys(fonts) as `/${string}`[]),
  ];
  const url = (name: string) => {
    const path = paths.find((key) => key.startsWith(`/assets/${name}-`));
    if (!path) throw new Error(`Client build has no ${name} output`);
    return path;
  };
  return { paths, script: url("client"), stylesheet: url("styles"), fonts: Object.keys(fonts) };
}

export type Assets = Awaited<ReturnType<typeof buildAssets>>;
