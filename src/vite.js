// Base Vite config of the generators; `extra` is merged on top.
export function generatorConfig(extra = {}) {
  return {
    // relative paths: works on https://<user>.github.io/<repo>/ and locally
    base: "./",
    ...extra,
    // one copy of three.js, also when this package is linked from a folder next door
    resolve: { ...extra.resolve, dedupe: ["three", ...(extra.resolve?.dedupe ?? [])] },
    build: { target: "es2022", chunkSizeWarningLimit: 1000, ...extra.build },
  };
}
