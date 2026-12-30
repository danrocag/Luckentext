import { toast } from "svelte-sonner";
import type { Notices } from "$lib/notices";

/** Toasts, shown by the <Toaster> in the layout. */
export const notices: Notices = {
    async error(text) {
        toast.error(text);
    },
    // Nothing on the web asks the learner anything yet.
    confirm: async (text) => window.confirm(text),
};
