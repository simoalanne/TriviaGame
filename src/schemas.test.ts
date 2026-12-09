import { describe, expect, test } from "bun:test";

import { cardInput } from "./schemas.ts";

const entries = (answers: string[]) =>
  answers.map((answer, index) => ({ text: `Entry ${index + 1}`, answer }));

const card = (overrides: object) => ({
  prompt: "Prompt",
  language: "fi",
  difficulty: "MEDIUM",
  kind: "OPEN",
  ...overrides,
});

const messages = (input: object) =>
  cardInput.safeParse(input).error?.issues.map((issue) => issue.message) ?? [];

const ranks = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"];
const yesNo = ["Kyllä", "Ei"];

describe("cardInput", () => {
  test("accepts an order card ranked 1 to 10", () => {
    expect(messages(card({ kind: "ORDER", entries: entries(ranks.toReversed()) }))).toEqual([]);
  });

  test("rejects order cards that skip or repeat a rank", () => {
    const repeated = [...ranks.slice(0, 9), "9"];
    expect(messages(card({ kind: "ORDER", entries: entries(repeated) }))).toHaveLength(1);
  });

  test("needs exactly 10 entries", () => {
    expect(messages(card({ entries: entries(ranks.slice(0, 9)) }))).toEqual([
      "A card has exactly 10 entries",
    ]);
  });

  test("needs every choice to answer at least 2 entries", () => {
    const balanced = [...Array(8).fill("Kyllä"), "Ei", "Ei"];
    const lopsided = [...Array(9).fill("Kyllä"), "Ei"];
    expect(messages(card({ kind: "CHOICES", choices: yesNo, entries: entries(balanced) }))).toEqual(
      [],
    );
    expect(
      messages(card({ kind: "CHOICES", choices: yesNo, entries: entries(lopsided) })),
    ).toHaveLength(1);
  });

  test("rejects choices answers outside the choices", () => {
    const answers = [...Array(8).fill("Kyllä"), "Ei", "Ehkä"];
    expect(
      messages(card({ kind: "CHOICES", choices: yesNo, entries: entries(answers) })),
    ).toContain("Answer must be one of the choices");
  });

  test("takes notes on every entry or none, and only with a digit", () => {
    const noted = entries(ranks).map((entry, index) => ({ ...entry, note: `${index * 3} kpl` }));
    expect(messages(card({ entries: noted }))).toEqual([]);
    expect(
      messages(card({ entries: [...noted.slice(0, 9), { text: "Entry 10", answer: "10" }] })),
    ).toEqual(["Give every entry a note or none"]);
    expect(
      messages(card({ entries: [...noted.slice(0, 9), { ...noted[9], note: "keksitty" }] })),
    ).toHaveLength(1);
  });

  test("rejects repeated entries", () => {
    const repeated = entries(ranks).map((entry) => ({ ...entry, text: "Same" }));
    expect(messages(card({ entries: repeated }))).toEqual(["Entries must be unique"]);
  });

  test("takes either text or media in each entry", () => {
    const media = (index: number) => ({
      kind: "IMAGE",
      url: `https://upload.wikimedia.org/${index}.jpg`,
      alt: `Picture ${index}`,
    });
    const pictures = ranks.map((answer, index) => ({ media: media(index), answer }));
    expect(messages(card({ entries: pictures }))).toEqual([]);
    expect(messages(card({ entries: [{ answer: "1" }, ...pictures.slice(1)] }))).toContain(
      "An entry has either text or media",
    );
    expect(
      messages(card({ entries: [{ ...pictures[0], text: "Entry" }, ...pictures.slice(1)] })),
    ).toContain("An entry has either text or media");
    expect(messages(card({ entries: [pictures[1], ...pictures.slice(1)] }))).toContain(
      "Entries must be unique",
    );
  });
});
