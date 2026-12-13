import express from "express";
import { DatabaseSync } from "node:sqlite";
import { schema, initial } from "../shared/model.ts";
export function createApp(path: string) {
  const db = new DatabaseSync(path);
  db.exec(
    "CREATE TABLE IF NOT EXISTS workflows(id TEXT PRIMARY KEY, version INTEGER, body TEXT)",
  );
  db.prepare("INSERT OR IGNORE INTO workflows VALUES (?,0,?)").run(
    "default",
    JSON.stringify(initial),
  );
  const read = db.prepare("SELECT body FROM workflows WHERE id=?");
  const write = db.prepare(
    "UPDATE workflows SET body=?,version=version+1 WHERE id=? AND version=?",
  );
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.get("/api/workflows/:id", (req, res) => {
    const row = read.get(req.params.id);
    if (!row) return res.sendStatus(404);
    res.type("json").send(row.body);
  });
  app.put("/api/workflows/:id", (req, res) => {
    const result = schema.safeParse(req.body);
    if (!result.success) return res.sendStatus(400);
    const next = { ...result.data, version: result.data.version + 1 };
    if (
      !write.run(JSON.stringify(next), req.params.id, result.data.version)
        .changes
    )
      return res.sendStatus(409);
    res.json(next);
  });
  app.use(express.static("dist"));
  return app;
}
