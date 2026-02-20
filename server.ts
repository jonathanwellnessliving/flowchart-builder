import 'dotenv/config';
import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";
import multer from "multer";
import mammoth from "mammoth";
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse");
import { buildDiagramTree } from "./src/flowchart/buildDiagramTree.js";
import { layoutDiagram } from "./src/flowchart/layoutEngine.js";
import { buildShapePayloads, buildConnectorPayloads } from "./src/flowchart/miroExport.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("documents.db");

// Initialize database
db.exec(`
  CREATE TABLE IF NOT EXISTS documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size INTEGER NOT NULL,
    content BLOB NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Configure multer for memory storage
  const upload = multer({ storage: multer.memoryStorage() });

  app.use(express.json());

  // API Routes
  app.post("/api/upload", upload.single("file"), (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      const { originalname, mimetype, size, buffer } = req.file;

      const stmt = db.prepare(`
        INSERT INTO documents (name, mime_type, size, content)
        VALUES (?, ?, ?, ?)
      `);

      const info = stmt.run(originalname, mimetype, size, buffer);

      res.json({
        id: info.lastInsertRowid,
        name: originalname,
        size,
        created_at: new Date().toISOString()
      });
    } catch (error) {
      console.error("Upload error:", error);
      res.status(500).json({ error: "Failed to upload document" });
    }
  });

  app.post("/api/parse", upload.single("file"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      if (!process.env.N8N_PARSE_WEBHOOK_URL) {
        return res.status(500).json({ error: "N8N_PARSE_WEBHOOK_URL not configured" });
      }

      const { originalname, mimetype, buffer } = req.file;
      const ext = path.extname(originalname).toLowerCase();

      let textContent: string;

      if (ext === ".docx") {
        const result = await mammoth.extractRawText({ buffer });
        textContent = result.value;
      } else if (ext === ".pdf") {
        const result = await pdfParse(buffer);
        textContent = result.text;
      } else if ([".txt", ".md"].includes(ext)) {
        textContent = buffer.toString("utf-8");
      } else {
        return res.status(400).json({ error: `Unsupported file type: ${ext}. Use .txt, .md, .docx, or .pdf` });
      }

      const n8nResponse = await fetch(process.env.N8N_PARSE_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: originalname,
          text: textContent,
        }),
      });

      if (!n8nResponse.ok) {
        const errorText = await n8nResponse.text();
        console.error("n8n webhook error:", n8nResponse.status, errorText);
        return res.status(502).json({ error: `n8n webhook returned ${n8nResponse.status}: ${errorText}` });
      }

      const parsed = await n8nResponse.json();
      res.json(parsed);
    } catch (error) {
      console.error("Parse error:", error);
      res.status(500).json({ error: "Failed to parse document" });
    }
  });

  app.get("/api/documents", (req, res) => {
    try {
      // Filter for documents created in the last 7 days
      const stmt = db.prepare(`
        SELECT id, name, mime_type, size, created_at
        FROM documents
        WHERE created_at >= datetime('now', '-7 days')
        ORDER BY created_at DESC
      `);
      const documents = stmt.all();
      res.json(documents);
    } catch (error) {
      console.error("Fetch error:", error);
      res.status(500).json({ error: "Failed to fetch documents" });
    }
  });

  app.get("/api/documents/:id/download", (req, res) => {
    try {
      const stmt = db.prepare("SELECT name, mime_type, content FROM documents WHERE id = ?");
      const doc = stmt.get(req.params.id) as any;

      if (!doc) {
        return res.status(404).json({ error: "Document not found" });
      }

      res.setHeader("Content-Type", doc.mime_type);
      res.setHeader("Content-Disposition", `attachment; filename="${doc.name}"`);
      res.send(doc.content);
    } catch (error) {
      console.error("Download error:", error);
      res.status(500).json({ error: "Failed to download document" });
    }
  });

  app.delete("/api/documents/:id", (req, res) => {
    try {
      const stmt = db.prepare("DELETE FROM documents WHERE id = ?");
      stmt.run(req.params.id);
      res.json({ success: true });
    } catch (error) {
      console.error("Delete error:", error);
      res.status(500).json({ error: "Failed to delete document" });
    }
  });

  // Miro API helper
  async function miroPost(path: string, body: unknown) {
    const boardId = process.env.MIRO_BOARD_ID;
    const resp = await fetch(`https://api.miro.com/v2/boards/${boardId}${path}`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.MIRO_ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!resp.ok) {
      const errorText = await resp.text();
      throw new Error(`Miro API ${resp.status}: ${errorText}`);
    }
    return resp.json();
  }

  app.post("/api/miro/export", async (req, res) => {
    try {
      if (!process.env.MIRO_ACCESS_TOKEN || !process.env.MIRO_BOARD_ID) {
        return res.status(500).json({ error: "MIRO_ACCESS_TOKEN and MIRO_BOARD_ID must be configured" });
      }

      const { items, trigger, end } = req.body;
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: "Request body must include a non-empty items array" });
      }

      // Rebuild layout server-side
      const tree = buildDiagramTree(items, trigger || "", end || "");
      const layout = layoutDiagram(tree);

      // Create shapes and capture Miro IDs
      const shapePayloads = buildShapePayloads(layout);
      const idMap = new Map<string, string>();

      for (const { localId, payload } of shapePayloads) {
        const result = await miroPost("/shapes", payload);
        idMap.set(localId, result.id);
      }

      // Create connectors (non-fatal failures)
      const connectorPayloads = buildConnectorPayloads(layout, idMap);
      for (const payload of connectorPayloads) {
        try {
          await miroPost("/connectors", payload);
        } catch (err) {
          console.warn("Connector creation failed (non-fatal):", err);
        }
      }

      const boardUrl = `https://miro.com/app/board/${process.env.MIRO_BOARD_ID}/`;
      res.json({ success: true, boardUrl });
    } catch (error: any) {
      console.error("Miro export error:", error);
      const status = error.message?.includes("Miro API 401") || error.message?.includes("Miro API 403") ? 502 : 500;
      res.status(status).json({ error: error.message || "Failed to export to Miro" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
