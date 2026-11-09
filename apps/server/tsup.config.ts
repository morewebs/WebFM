import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"],
  platform: "node",
  target: "node20",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  // Workspace packages export TypeScript source; bundle them into the server.
  noExternal: [/^@webfm\//],
  // React and react-dom/server must stay external. Bundling their CommonJS
  // builds into the ESM server turns require("util") into a runtime failure.
  external: [/^react(\/|$)/, /^react-dom(\/|$)/],
});
