// Which version of the app a build makes. Reasons in docs/adr/0004-platform-chosen-at-build-time.md.
// @ts-expect-error type error without @types/node package
import process from "node:process";

const value = process.env.PLATFORM ?? "desktop";

if (value !== "desktop" && value !== "web") {
  throw new Error(`PLATFORM must be "desktop" or "web", not "${value}".`);
}
// The Tauri CLI sets TAURI_ENV_PLATFORM for the commands it runs.
if (value === "web" && process.env.TAURI_ENV_PLATFORM) {
  throw new Error("The Tauri CLI cannot build the web version. Unset PLATFORM.");
}

/** @type {"desktop" | "web"} */
export const target = value;
