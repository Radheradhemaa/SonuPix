import express from "express";
import dotenv from "dotenv";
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

async function startServer() {
  const app = express();

  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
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
    app.use(express.static(distPath));
    app.get("/{*path}", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SonuPix Passport Photo Maker server running on http://0.0.0.0:${PORT}`);
    warmupSegmentationModels();
  });
}

startServer();
