// Runs the demo café on this computer at http://127.0.0.1:3100. Start it with: npm run cafe
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "site"),
  port = Number(process.env.CAFE_PORT || 3100);
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".json": "application/json",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".hocon": "text/plain",
  ".txt": "text/plain",
  ".md": "text/plain",
};

// Other agent websites read these files from their own pages, so they must be open to everyone.
const OPEN =
  /^\/(agent-manifest|tinleaf_cafe\.network|links|agent-mcp|\.well-known\/nsdeploy(-agent)?)\.json$/;
createServer(async (req, res) => {
  try {
    const asked = new URL(req.url, "http://x"),
      url = decodeURIComponent(asked.pathname),
      film = asked.searchParams.has("film") && url === "/",
      file =
        url === "/film.js"
          ? path.join(root, "..", "film.js")
          : path.join(root, url === "/" ? "index.html" : url);
    if (!file.startsWith(root + path.sep) && url !== "/film.js") throw new Error();
    let body = await readFile(file);
    if (film) body = String(body).replace("<head>", '<head><script src="/film.js"></script>');
    res.writeHead(200, {
      "Content-Type": `${TYPES[path.extname(file)] ?? "application/octet-stream"}; charset=utf-8`,
      "Cache-Control": "no-store",
      ...(OPEN.test(url) && { "Access-Control-Allow-Origin": "*" }),
      ...(url === "/runtime/sandbox-worker.js" && {
        "Content-Security-Policy":
          "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'",
      }),
    });
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain", "Access-Control-Allow-Origin": "*" });
    res.end("Not found");
  }
})
  .listen(port, "127.0.0.1", () => console.log(`Tinleaf Café is open at http://127.0.0.1:${port}`))
  .on("error", (e) => {
    console.error(
      e.code === "EADDRINUSE"
        ? `Something is already running on port ${port}. The café may be open already.`
        : e.message,
    );
    process.exit(1);
  });
