// What the app tells and asks the learner. Each platform supplies its own
// Notices; the desktop one is in notices.tauri.ts.

export type Notices = {
    error(text: string): Promise<void>;
    confirm(text: string): Promise<boolean>;
};

/** What the learner is told about a failure. */
export function messageOf(error: unknown): string {
    if (error instanceof Error) return error.message;
    if (typeof error === "string") return error;
    return "Something went wrong.";
}
