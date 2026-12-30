import process from "node:process";

process.env.PLATFORM = "web";
await import("../node_modules/vite/bin/vite.js");
