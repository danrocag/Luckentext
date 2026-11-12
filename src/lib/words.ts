import { z } from "zod";

export const HoleSchema = z
    .object({ full: z.string(), prefix: z.string() })
    .refine((hole) => hole.full.startsWith(hole.prefix), "the full word must start with its prefix");

export const WordSchema = z.union(
    [z.string(), HoleSchema],
    "a word must be text or a hole with a full word and a prefix",
);

export type Hole = z.infer<typeof HoleSchema>;
export type Word = z.infer<typeof WordSchema>;

export function isHole(x: unknown): x is Hole {
    return HoleSchema.safeParse(x).success;
}

export function isWord(x: unknown): x is Word {
    return WordSchema.safeParse(x).success;
}

export function isCorrectAnswer(hole: Hole, answer: string): boolean {
    return (hole.prefix + answer.trim()).toLowerCase() === hole.full.toLowerCase();
}
