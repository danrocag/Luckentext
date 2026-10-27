import { type Word, type Hole } from "$lib/words";

export type ExplanationEntry = {
    word: string,
    casus: string,
    genus: string,
    numerus: string,
    details: string
}

// THESE SHOULD BE RELOCATED TO THE SETTINGS
const url = "https://openrouter.ai/api/v1/chat/completions";
const key = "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";
let model = "anthropic/claude-haiku-5.5";

function headers(key: string) {
    return {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
    }
}

function prompt(sentence: Word[]): string {
    let joined = sentence.map(word => {
        if (typeof (word) === "string") {
            return word
        }
        else {
            return `[[${word.full}]]`
        }
    }).join(" ");
    return `The last sentence of this message, enclosed in quotes, is a German sentence with certain words enclosed in double square parentheses[[]]: for each of them, give the Casus, Genus and Numerus, and explain how to determine the Casus in the specific case. The explanation should be as concise as possible . Answer in German.
    "${joined}"`
}

const response_format = {
    type: 'json_schema',
    json_schema: {
        name: "declination_explanation",
        strict: true,
        schema: {
            type: "object",
            properties: {
                entries: {
                    type: "array",
                    items: {
                        type: "object",
                        properties: {
                            word: {
                                type: "string",
                                description: "Word whose declination is being explained",
                            },
                            casus: {
                                type: "string",
                                description: "Casus of the given word",
                            },
                            genus: {
                                type: "string",
                                description: "Genus of the given word",
                            },
                            numerus: {
                                type: "string",
                                description: "Numerus of the given word",
                            },
                            details: {
                                type: "string",
                                description: "Details on how the casus is determined.",
                            }
                        },
                        required: ["word", "casus", "genus", "numerus", "details"],
                        additionalProperties: false
                    }
                }
            },
            required: ["entries"],
            additionalProperties: false
        }
    }
}

function request(key: string, sentence: Word[]) {
    const req = {
        method: "POST",
        headers: headers(key),
        body: JSON.stringify({
            model: model,
            messages: [{
                role: "user",
                content: prompt(sentence)
            }],
            response_format: response_format,
            reasoning: {
                effort: "none"
            }
        })
    }
    return req;
}

export async function fetch_explanation(sentence: Word[]): Promise<ExplanationEntry[]> {
    // TODO make this typesafe
    const response = await fetch(url, request(key, sentence));
    if (response.status != 200) {
        const data = await response.json();
        throw (`Explanation request failed with code ${data.error?.code}: "${data.error?.message}"`)
    } else {
        const data = await response.json();
        const explanation = JSON.parse(data.choices[0].message.content).entries as ExplanationEntry[];
        return explanation;
    }
}