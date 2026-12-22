import { createApp } from "./app.ts";

createApp().listen(Number(process.env.PORT ?? 8080), process.env.HOST ?? "0.0.0.0");
