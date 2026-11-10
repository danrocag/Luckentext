export type Hole = {full: string, prefix: string}
export type Word = string | Hole

export function isHole(x: unknown): x is Hole {
    if (typeof x !== "object" || x === null) return false;
    const { full, prefix } = x as Hole;
    return typeof full === "string" && typeof prefix === "string"
        && full.startsWith(prefix);
}

export function isWord(x: unknown): x is Word {
    return typeof x === "string" || isHole(x);
}

export function isCorrectAnswer(hole: Hole, answer: string): boolean {
    return (hole.prefix + answer.trim()).toLowerCase() === hole.full.toLowerCase();
}
