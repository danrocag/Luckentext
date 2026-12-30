// One-off: moves the `completed` indices in the Article files into Progress
// records. Spec section 4. Close the app first.
//
//   node migrate-progress.mjs <app data dir>
//
// Running it twice is harmless.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { originalText } from "../../src/lib/blanks.ts";

function fail(message) {
    console.error(message);
    process.exit(1);
}

const [dataDir] = process.argv.slice(2);
const db = dataDir && join(dataDir, "db");
if (!db || !existsSync(db)) {
    fail("Usage: node migrate-progress.mjs <app data dir>, the directory that holds db/");
}
const progressDir = join(dataDir, "progress");

// Before any change. mkdir refuses a directory that is already there, so an
// earlier backup is never written over; any error stops the script here.
const backup = join(dataDir, `db-backup-${new Date().toISOString().replace(/[:.]/g, "-")}`);
mkdirSync(backup);
cpSync(db, backup, { recursive: true });
console.log(`Backed up db/ to ${backup}`);

/** The texts in the record at `path`. A missing or damaged one holds none, as in the app. */
function readRecord(path) {
    let text;
    try {
        text = readFileSync(path, "utf8");
    } catch (e) {
        if (e.code === "ENOENT") return [];
        throw e;
    }
    try {
        const { version, completed } = JSON.parse(text);
        const valid = version === 1 && Array.isArray(completed) && completed.every((t) => typeof t === "string");
        return valid ? completed : [];
    } catch {
        return [];
    }
}

/** Atomic, so an interrupted run leaves the old file or the new one, never half of one. */
function writeWhole(path, text) {
    writeFileSync(`${path}.tmp`, text);
    renameSync(`${path}.tmp`, path);
}

const isPiece = (piece) => typeof piece === "string" || typeof piece?.observed === "string";

/** The Article in `text` with its Sentences' original texts, or the reason to leave the file alone. */
function load(text) {
    let article;
    try {
        article = JSON.parse(text);
    } catch {
        return { problem: "it is not valid JSON" };
    }
    const sentences = article?.sentences;
    if (!Array.isArray(sentences) || !sentences.every((s) => Array.isArray(s) && s.every(isPiece))) {
        return { problem: "its Sentences cannot be read" };
    }
    const { completed = [] } = article;
    const valid =
        Array.isArray(completed) &&
        completed.every((i) => Number.isInteger(i) && i >= 0 && i < sentences.length) &&
        new Set(completed).size === completed.length;
    if (!valid) return { problem: "`completed` is not a list of distinct Sentence indices" };
    return { article, texts: sentences.map(originalText), completed };
}

const names = readdirSync(db, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".decl"))
    .map((entry) => entry.name)
    .sort();

for (const name of names) {
    const articlePath = join(db, name);
    const { problem, article, texts, completed } = load(readFileSync(articlePath, "utf8"));
    if (problem) {
        console.warn(`Warning: left ${name} unchanged: ${problem}.`);
        process.exitCode = 1;
        continue;
    }

    const recordPath = join(progressDir, name.replace(/\.decl$/, ".json"));
    let recorded = readRecord(recordPath);
    // The record first: if the script stops between the two writes, the indices
    // are still in the Article for the next run.
    if (completed.length > 0) {
        recorded = [...new Set([...recorded, ...completed.map((i) => texts[i])])];
        mkdirSync(progressDir, { recursive: true });
        writeWhole(recordPath, JSON.stringify({ version: 1, completed: recorded }));
    }
    if ("completed" in article) {
        delete article.completed;
        writeWhole(articlePath, JSON.stringify(article));
    }

    const completedTexts = new Set(recorded);
    console.log(`${name}: ${texts.filter((t) => completedTexts.has(t)).length} of ${texts.length} Sentences completed`);
}
