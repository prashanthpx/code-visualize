import react from "@vitejs/plugin-react";
import { copyFileSync, watchFile } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const tracerSrc = resolve(here, "../../packages/tracer/codeanima_tracer/tracer.py");
const tracerDst = resolve(here, "public/codeanima_tracer.py");

/** Dev only: copy the tracer into public/ when it changes, then reload the page. */
function syncTracer(): Plugin {
  return {
    name: "codeanima-sync-tracer",
    apply: "serve",
    configureServer(server) {
      watchFile(tracerSrc, { interval: 500 }, () => {
        copyFileSync(tracerSrc, tracerDst);
        server.config.logger.info("codeanima: tracer changed, page reload");
        server.ws.send({ type: "full-reload" });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), syncTracer()],
  server: {
    // Vite blocks unknown Host headers (DNS rebinding guard). Allow the e2e container
    // ("web") and the host machine names that the Makefile passes in.
    allowedHosts: ["web", "localhost", ...(process.env.CODEANIMA_ALLOWED_HOSTS ?? "").split(",").filter(Boolean)],
    // The repo is bind-mounted into the container; polling makes file watching reliable.
    watch: { usePolling: true, interval: 300 },
  },
});
