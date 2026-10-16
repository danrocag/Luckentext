import { type Word, type Hole } from "$lib/words"
import { readTextFile, BaseDirectory, writeTextFile } from '@tauri-apps/plugin-fs';

export type DeclEntry = {
    sentence: Word[],
    completed?: boolean
}

export type Decl = DeclEntry[]

function isHole(x: unknown): x is Hole {
    return typeof x === "object" && x !== null
        && typeof (x as Hole).full === "string"
        && typeof (x as Hole).prefix === "string";
}

function isWord(x: unknown): x is Word {
    return typeof x === "string" || isHole(x);
}

function isDeclEntry(x: unknown): x is DeclEntry {
    if (typeof x !== "object" || x === null) return false;
    const e = x as DeclEntry;
    return Array.isArray(e.sentence) && e.sentence.every(isWord)
        && (e.completed === undefined || typeof e.completed === "boolean");
}

function parseDeclEntry(s: string): DeclEntry | null {
    try {
        const json: unknown = JSON.parse(s);
        return isDeclEntry(json) ? json : null;
    } catch {
        return null;
    }
}

export async function readDeclFile(path: string): Promise<Decl> {
    const file = await readTextFile(path);
    const lines = file.split(/\r?\n/);
    const parsed = lines.map(parseDeclEntry)
    return parsed.filter((e): e is DeclEntry => e !== null);
}

export async function writeDeclFile(decl: Decl, path: string) {
    const contents = decl
        .map(entry => JSON.stringify(entry))
        .join("\n")
    writeTextFile(path, contents)
}