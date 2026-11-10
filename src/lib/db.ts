import { type Word, type Hole } from "$lib/words";

import { readTextFile, BaseDirectory, mkdir, readDir, writeTextFile } from '@tauri-apps/plugin-fs';
import { path } from "@tauri-apps/api";
import { randint } from "$lib/utils";
import { parseDecl, type ArticleMetadata, type Decl } from "$lib/decl"

export async function open_decl(fpath : string): Promise<Decl> {
    const file = await readTextFile(fpath);
    const decl = parseDecl(file);
    if (decl === null) {
        throw("Failed to parse file")
    }
    return decl
}

async function ensure_db_exists() {
    await mkdir("db", { baseDir: BaseDirectory.AppData, recursive: true });
}

export async function add_to_db(title : string, decl : Decl) {
    ensure_db_exists();
    const file_path = await path.join("db", title);
    await writeTextFile(file_path, JSON.stringify(decl), { baseDir: BaseDirectory.AppData});
}

export type ArticleRef = string;
export type SentenceRef = {
    article: ArticleRef,
    index: number
}

async function get_decl(ref: ArticleRef) : Promise<Decl> {
    const file_path = await path.join("db", ref);
    const file_contents = await readTextFile(file_path, { baseDir: BaseDirectory.AppData });
    const decl = parseDecl(file_contents);
    if (decl === null) throw new Error(`Malformed decl file ${ref}`);
    return decl
}

export async function fetch_db(): Promise<Decl[]> {
    ensure_db_exists();
    const entries = await readDir("db", { baseDir: BaseDirectory.AppData });
    const results = await Promise.allSettled(
        entries
            .filter((entry) => entry.isFile && entry.name.endsWith(".decl"))
            .map((entry) => {return get_decl(entry.name)}),
    );
    return results
        .filter((settled) => settled.status === "fulfilled")
        .map((settled) => settled.value);
}

export async function fetch_db_metadata(): Promise<ArticleMetadata[]> {
    const db = await fetch_db();
    return db.map((decl) => {
        const completed = decl.content.map<number>((entry) => entry.completed ? 1 : 0).reduce((a, b) => a+b, 0)/decl.content.length

        return {
            title: decl.title,
            origin: decl.origin,
            completed: completed
        }
    })
}

async function writeDecl(ref: ArticleRef, decl: Decl){
    const file_path = await path.join("db", ref);
    await writeTextFile(file_path, JSON.stringify(decl), { baseDir: BaseDirectory.AppData});
}

export async function get_sentence(ref : SentenceRef) : Promise<Word[]> {
    const decl = await get_decl(ref.article);
    return decl.content[ref.index].sentence;
}

export async function mark_completed(ref : SentenceRef) {
    const decl = await get_decl(ref.article);
    decl.content[ref.index].completed = true;
    await writeDecl(ref.article, decl);
}

export async function random_sentence(): Promise<SentenceRef> {
    ensure_db_exists();
    const entries = await readDir("db", { baseDir: BaseDirectory.AppData });
    const name = entries[randint(0, entries.length-1)].name;
    const decl = await get_decl(name);
    return {
        article: name,
        index: randint(0, decl.content.length-1)
    }
}