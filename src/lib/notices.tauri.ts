import { confirm, message } from "@tauri-apps/plugin-dialog";
import type { Notices } from "$lib/notices";

/** Native dialogs. */
export const notices: Notices = {
    async error(text) {
        await message(text);
    },
    confirm: (text) => confirm(text),
};
