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
    const today = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n` +
        `  <url>\n` +
        `    <loc>${origin}/</loc>\n` +
        `    <lastmod>${today}</lastmod>\n` +
        `    <changefreq>weekly</changefreq>\n` +
        `    <priority>1.0</priority>\n` +
        `    <image:image>\n` +
        `      <image:loc>${origin}/assets/aistudio/SonuPix_Camera_Wordmark_Logo_cec453f3.png</image:loc>\n` +
        `      <image:title>SonuPix Passport Photo Maker</image:title>\n` +
        `    </image:image>\n` +
        `  </url>\n` +
        `</urlset>\n`
    );
  });

  app.post("/api/remove-bg/modnet", async (req, res) => {
    try {
      const { imagePngBase64 } = req.body as { imagePngBase64?: string };
      if (!imagePngBase64 || typeof imagePngBase64 !== "string") {
        res.status(400).json({ error: "Missing PNG image payload." });
        return;
      }
      const maskPng = await runModnetMask(imagePngBase64);
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "no-store");
      res.send(maskPng);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "MODNet segmentation failed.";
      console.error("Error in /api/remove-bg/modnet:", message);
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/remove-bg/rmbg", async (req, res) => {
    try {
      const { imagePngBase64 } = req.body as { imagePngBase64?: string };
      if (!imagePngBase64 || typeof imagePngBase64 !== "string") {
        res.status(400).json({ error: "Missing PNG image payload." });
        return;
      }
      const maskPng = await runRmbgMask(imagePngBase64);
      res.setHeader("Content-Type", "image/png");
      res.setHeader("Cache-Control", "no-store");
      res.send(maskPng);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "RMBG-1.4 segmentation failed.";
      console.error("Error in /api/remove-bg/rmbg:", message);
      res.status(500).json({ error: message });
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
          "</head>",
          `  <link rel="canonical" href="${origin}/" />\n  </head>`
        )
        .replace('<meta property="og:url" content="/" />', `<meta property="og:url" content="${origin}/" />`)
        .replace(
          '<meta property="og:image" content="/assets/aistudio/SonuPix_Camera_Wordmark_Logo_cec453f3.png" />',
          `<meta property="og:image" content="${origin}/assets/aistudio/SonuPix_Camera_Wordmark_Logo_cec453f3.png" />`
        )
        .replace(
          '<meta name="twitter:image" content="/assets/aistudio/SonuPix_Camera_Wordmark_Logo_cec453f3.png" />',
          `<meta name="twitter:image" content="${origin}/assets/aistudio/SonuPix_Camera_Wordmark_Logo_cec453f3.png" />`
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
