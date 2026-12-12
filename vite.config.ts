import packageManifest from "./package.json" with { type: "json" };
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { cpSync, mkdirSync, writeFileSync, readdirSync } from "node:fs";
let voiceWorker = "";
export default defineConfig({
  define: { PACKAGE_VERSION: JSON.stringify(packageManifest.version) },
  base: "./",
  worker: { format: "es" },
  plugins: [
    {
      name: "isolated-offline-speech",
      enforce: "pre",
      transform(code, id) {
        if (!id.replace(/\\/g, "/").endsWith("/vosk-browser/dist/vosk.js"))
          return;
        const match = code.match(
          /var WorkerFactory = createBase64WorkerFactory\('([^']+)'[^;]*;/,
        );
        if (!match) throw new Error("Vosk worker could not be isolated");
        const source = Buffer.from(match[1], "base64").toString("utf8");
        voiceWorker = source
          .substring(source.indexOf("\n", 10) + 1)
          .replace("this.Vosk.FS.mount(this.Vosk.IDBFS, {}, storagePath);", "")
          .replace(
            /return this\.Vosk\.syncFilesystem\((true|false)\);/g,
            "return Promise.resolve();",
          )
          .replace("this.model.delete();", "if(this.model)this.model.delete();")
          .replace(
            /(this\.recognizers\.set\(recognizerId,\s*\{[\s\S]*?\}\);)/,
            '$1\npostMessage({event:"ready",recognizerId});',
          );
        return code.replace(
          match[0],
          `var WorkerFactory = function(options) { return new Worker(new URL('/runtime/vosk-worker.js', location.href).href, options); };`,
        );
      },
    },
    react(),
    {
      name: "local-pdf-assets",
      closeBundle() {
        for (const dir of ["cmaps", "standard_fonts", "wasm"])
          cpSync(`node_modules/pdfjs-dist/${dir}`, `dist/${dir}`, {
            recursive: true,
          });
        mkdirSync("dist/runtime", { recursive: true });
        if (voiceWorker)
          writeFileSync("dist/runtime/vosk-worker.js", voiceWorker);
        for (const name of ["ort-wasm-simd-threaded.mjs"])
          cpSync(
            `node_modules/onnxruntime-web/dist/${name}`,
            `dist/runtime/${name}`,
          );
        cpSync(
          "node_modules/tesseract.js/dist/worker.min.js",
          "dist/runtime/ocr-worker.js",
        );
        mkdirSync("dist/runtime/tesseract", { recursive: true });
        for (const name of readdirSync("node_modules/tesseract.js-core").filter(
          (n) => n.includes("-lstm."),
        ))
          cpSync(
            `node_modules/tesseract.js-core/${name}`,
            `dist/runtime/tesseract/${name}`,
          );
      },
    },
  ],
  build: { chunkSizeWarningLimit: 1800 },
});
