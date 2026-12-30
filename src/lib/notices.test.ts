import { describe, expect, it } from "vitest";
import { messageOf } from "$lib/notices";

describe("messageOf", () => {
    it.each([
        ["an Error", new Error("disk is full"), "disk is full"],
        ["a string", "forbidden path", "forbidden path"],
        ["anything else", { code: 1 }, "Something went wrong."],
        ["nothing", undefined, "Something went wrong."],
    ])("reads %s", (_, error, expected) => {
        expect(messageOf(error)).toBe(expected);
    });
});
