import { BaseDirectory, mkdir, readTextFile, writeTextFile } from "@tauri-apps/plugin-fs";
import { path } from "@tauri-apps/api";
import { type SettingsFile, createSettingsStore } from "$lib/settings";

/** The only code that knows where the settings live on disk. */
function createTauriSettingsFile(): SettingsFile {
    const name = "settings.json";
    const baseDir = BaseDirectory.AppData;
    return {
        read() {
            return readTextFile(name, { baseDir });
        },
        async write(text) {
            // AppData may not exist yet on a first run.
            await mkdir(await path.appDataDir(), { recursive: true });
            await writeTextFile(name, text, { baseDir });
        },
    };
}

/** The app's settings. Creating them does no I/O. */
export const settings = createSettingsStore(createTauriSettingsFile());
