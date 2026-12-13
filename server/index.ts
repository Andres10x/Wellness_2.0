import { createApp } from "./app.ts";
createApp(process.env.DB_PATH ?? "wellness.sqlite").listen(
  Number(process.env.PORT ?? 3000),
  "127.0.0.1",
);
