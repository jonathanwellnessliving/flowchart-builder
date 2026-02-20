import 'dotenv/config';
import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import Database from "better-sqlite3";
import multer from "multer";
import { GoogleGenAI } from "@google/genai";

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

      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "GEMINI_API_KEY not configured" });
      }

      const { mimetype, buffer } = req.file;
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

      const prompt = `You are a process analyst. Extract flowchart information from the provided document and return ONLY a valid JSON object with this exact structure:
{
  "roles": "comma-separated list of job roles or actors involved in the process",
  "trigger": "what starts or triggers this process",
  "steps": [
    { "action": "what happens in this step", "actor": "who performs this step" }
  ],
  "end": "what concludes or ends the process"
}

Return only the JSON object with no markdown fences, no explanation.`;

      const isText = mimetype.startsWith("text/") || mimetype === "application/json";

      const parts = isText
        ? [{ text: buffer.toString("utf-8") + "\n\n" + prompt }]
        : [{ inlineData: { mimeType: mimetype, data: buffer.toString("base64") } }, { text: prompt }];

      const response = await ai.models.generateContent({
        model: "gemini-2.0-flash",
        contents: [{ role: "user", parts }],
      });

      const raw = response.text ?? "";
      const cleaned = raw.replace(/^```json\s*/m, "").replace(/^```\s*/m, "").replace(/\s*```$/m, "").trim();
      const parsed = JSON.parse(cleaned);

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
