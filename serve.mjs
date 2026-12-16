import http from "http";
import { readFile, stat } from "fs/promises";
import { join, extname, resolve } from "path";

const PORT = Number(process.env.PORT || 4040);
const DIST_DIR = resolve("./dist");

const MIME = {
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".html": "text/html; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
};

const server = http.createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Cache-Control", "no-store");

    if (req.method === "OPTIONS") {
        res.writeHead(204);
        res.end();
        return;
    }

    const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
    let filePath = resolve(DIST_DIR, "." + urlPath);

    if (!filePath.startsWith(DIST_DIR)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
    }

    try {
        const info = await stat(filePath);
        if (info.isDirectory()) {
            filePath = join(filePath, "manifest.json");
        }
        const data = await readFile(filePath);
        const type = MIME[extname(filePath)] || "application/octet-stream";
        res.writeHead(200, { "Content-Type": type });
        res.end(data);
        console.log(`[200] ${req.method} ${urlPath}`);
    } catch {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Not Found");
        console.log(`[404] ${req.method} ${urlPath}`);
    }
});

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Plugin server listening on http://127.0.0.1:${PORT}/chat-translator/`);
});
