import { loadConfig } from "./config.js";
import { createApp } from "./server.js";

const cfg = loadConfig();
createApp(cfg).listen(cfg.port, "0.0.0.0", () => console.log(`[hub] escuchando en :${cfg.port}`));
