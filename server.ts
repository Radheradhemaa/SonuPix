import express from "express";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  runModnetMask,
  runRmbgMask,
  warmupSegmentationModels,
} from "./server/segmentation.ts";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.DEFAULT_APP_PORT) || 3000;
const MAX_BASE64_LENGTH = 14 * 1024 * 1024;

function extractValidImagePayload(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const payload = (body as { imagePngBase64?: unknown }).imagePngBase64;
  if (typeof payload !== "string") return null;
  const trimmed = payload.trim();
  if (!trimmed || trimmed.length > MAX_BASE64_LENGTH) return null;
  if (
    trimmed.startsWith("data:") &&
    !/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(trimmed)
  ) {
    return null;
  }
  return trimmed;
}

function resolvePublicOrigin(req: express.Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  const forwardedProto = req.headers["x-forwarded-proto"];
  const proto =
    typeof forwardedProto === "string"
      ? forwardedProto.split(",")[0].trim()
      : req.protocol || "https";
  const host = req.get("host") || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: "15mb" }));

  // Prevent search engines from indexing internal API endpoints
  app.use("/api", (_req, res, next) => {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.get("/robots.txt", (req, res) => {
    const origin = resolvePublicOrigin(req);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(
      `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`
    );
  });

  app.get("/sitemap.xml", (req, res) => {
    const origin = resolvePublicOrigin(req);
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
        `  <url>\n` +
        `    <loc>${origin}/</loc>\n` +
        `    <changefreq>weekly</changefreq>\n` +
        `    <priority>1.0</priority>\n` +
        `  </url>\n` +
        `</urlset>\n`
    );
  });

  app.post("/api/remove-bg/warmup", (_req, res) => {
    warmupSegmentationModels();
    res.json({ ok: true });
  });

  app.post("/api/remove-bg/modnet", async (req, res) => {
    try {
      const imagePngBase64 = extractValidImagePayload(req.body);
      if (!imagePngBase64) {
        res.status(400).json({ error: "Missing or invalid PNG image payload." });
        return;
      }
      const maskPng = await runModnetMask(imagePngBase64);
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "no-store");
      res.send(maskPng);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "MODNet segmentation failed.";
      const status =
        message.includes("Empty PNG") ||
        message.includes("Invalid PNG") ||
        message.includes("dimensions") ||
        message.includes("PNG")
          ? 400
          : 500;
      console.error("Error in /api/remove-bg/modnet:", message);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/remove-bg/rmbg", async (req, res) => {
    try {
      const imagePngBase64 = extractValidImagePayload(req.body);
      if (!imagePngBase64) {
        res.status(400).json({ error: "Missing or invalid PNG image payload." });
        return;
      }
      const maskPng = await runRmbgMask(imagePngBase64);
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "no-store");
      res.send(maskPng);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "RMBG-1.4 segmentation failed.";
      const status =
        message.includes("Empty PNG") ||
        message.includes("Invalid PNG") ||
        message.includes("dimensions") ||
        message.includes("PNG")
          ? 400
          : 500;
      console.error("Error in /api/remove-bg/rmbg:", message);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    const rawHtml = fs.existsSync(path.join(distPath, "index.html"))
      ? fs.readFileSync(path.join(distPath, "index.html"), "utf-8")
      : null;

    app.use(express.static(distPath, { index: false }));
    app.get("/{*path}", (req, res) => {
      res.setHeader("X-Robots-Tag", "index, follow, max-image-preview:large");
      if (!rawHtml) {
        res.sendFile(path.join(distPath, "index.html"));
        return;
      }
      const origin = resolvePublicOrigin(req);
      const rendered = rawHtml
        .replace(
          /<link\s+rel="canonical"[^>]*>/i,
          `<link rel="canonical" id="canonical-link" href="${origin}/" />`
        )
        .replace(
          /<meta\s+property="og:url"[^>]*>/i,
          `<meta property="og:url" id="og-url-meta" content="${origin}/" />`
        )
        .replace(
          /content="https:\/\/www\.sonupix\.com\/assets\/aistudio\/SonuPix_Camera_Wordmark_Logo_cec453f3\.png"/g,
          `content="${origin}/assets/aistudio/SonuPix_Camera_Wordmark_Logo_cec453f3.png"`
        );
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.send(rendered);
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SonuPix Passport Photo Maker server running on http://0.0.0.0:${PORT}`);
    warmupSegmentationModels();
  });
}

startServer();
