import { describe, expect, test } from "bun:test";

import { cardInput } from "./schemas.ts";

const entries = (answers: string[]) =>
  answers.map((answer, index) => ({ text: `Entry ${index + 1}`, answer }));

const card = (overrides: object) => ({
  prompt: "Prompt",
  language: "fi",
  difficulty: "MEDIUM",
  answerMode: "CHOICES",
  ...overrides,
});

const messages = (input: object) =>
  cardInput.safeParse(input).error?.issues.map((issue) => issue.message) ?? [];

const numbers = ["1", "2", "3", "4", "5", "6"];

describe("cardInput", () => {
  test("accepts a well-formed ordering card", () => {
    expect(
      messages(card({ choices: numbers, choicesAreUnique: true, entries: entries(numbers) })),
    ).toEqual([]);
  });

  test("rejects cards with too few entries", () => {
    expect(
      messages(
        card({
          choices: ["1", "2"],
          choicesAreUnique: true,
          entries: entries(["1", "2"]),
        }),
      ),
    ).toContain("A card needs at least 6 entries so players can choose when to stop");
  });

  test("rejects ordering cards that skip a number or allow repeats", () => {
    const skipped = ["1", "2", "3", "4", "5", "7"];
    expect(
      messages(card({ choices: skipped, choicesAreUnique: true, entries: entries(skipped) })),
    ).toHaveLength(1);
    expect(messages(card({ choices: numbers, entries: entries(numbers) }))).toHaveLength(1);
  });

  test("needs both answers of a true/false card at least twice", () => {
    const choices = ["Tosi", "Epätosi"];
    const lopsided = ["Tosi", "Tosi", "Tosi", "Tosi", "Tosi", "Epätosi"];
    const balanced = ["Tosi", "Tosi", "Tosi", "Tosi", "Epätosi", "Epätosi"];
    expect(messages(card({ choices, entries: entries(lopsided) }))).toHaveLength(1);
    expect(messages(card({ choices, entries: entries(balanced) }))).toEqual([]);
  });

  test("keeps unused choices as distractors only on non-unique cards", () => {
    const choices = ["A", "B", "C", "D", "E", "F", "G", "H"];
    const answers = ["A", "B", "C", "D", "E", "F"];
    expect(messages(card({ choices, entries: entries(answers) }))).toEqual([]);
    expect(
      messages(card({ choices, choicesAreUnique: true, entries: entries(answers) })),
    ).toHaveLength(1);
  });

  test("rejects matching cards that use fewer than 3 answers", () => {
    expect(
      messages(
        card({
          choices: ["A", "B", "C"],
          entries: entries(["A", "A", "A", "B", "B", "B"]),
        }),
      ),
    ).toEqual(["Matching cards need at least 3 different answers"]);
  });

  test("allows TEXT answers of up to 3 words", () => {
    const answers = ["1917", "Fe", "Hämeenlinna", "6", "C-vitamiini", "Vincent van Gogh"];
    expect(messages(card({ answerMode: "TEXT", entries: entries(answers) }))).toEqual([]);
    expect(
      messages(
        card({
          answerMode: "TEXT",
          entries: entries([...answers.slice(0, 5), "Kuningas Kustaa Aadolf Suuri"]),
        }),
      ),
    ).toHaveLength(1);
  });

  test("rejects repeated entries", () => {
    const repeated = entries(numbers).map((entry) => ({ ...entry, text: "Same" }));
    expect(messages(card({ choices: numbers, choicesAreUnique: true, entries: repeated }))).toEqual(
      ["Entries must be unique"],
    );
  });

  test("takes either text or media in each entry", () => {
    const media = (index: number) => ({
      kind: "IMAGE",
      url: `https://upload.wikimedia.org/${index}.jpg`,
      alt: `Picture ${index}`,
    });
    const pictures = numbers.map((answer, index) => ({ media: media(index), answer }));
    const ordering = { choices: numbers, choicesAreUnique: true };
    expect(messages(card({ ...ordering, entries: pictures }))).toEqual([]);
    expect(
      messages(card({ ...ordering, entries: [{ answer: "1" }, ...pictures.slice(1)] })),
    ).toContain("An entry has either text or media");
    expect(
      messages(
        card({ ...ordering, entries: [{ ...pictures[0], text: "Entry" }, ...pictures.slice(1)] }),
      ),
    ).toContain("An entry has either text or media");
    expect(messages(card({ ...ordering, entries: [pictures[1], ...pictures.slice(1)] }))).toContain(
      "Entries must be unique",
    );
  });
});
