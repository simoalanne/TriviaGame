import * as z from "zod";

import { locales } from "./i18n/locale.ts";

const text = (max: number) => z.string().trim().min(1).max(max);
const unique = (items: string[]) =>
  new Set(items.map((item) => item.toLowerCase())).size === items.length;

const media = z.object({
  kind: z.enum(["IMAGE", "AUDIO"]),
  url: z
    .url({ protocol: /^https$/ })
    .describe("The file itself on a public CDN, like upload.wikimedia.org"),
  alt: text(200).describe(
    "What the file shows or sounds like, in the card's language. Players see it only once the entry is answered, so it may name the answer",
  ),
  credit: z
    .object({
      author: text(100),
      license: text(40).describe('Like "CC BY-SA 4.0" or "CC0"'),
      sourceUrl: z.url().describe("The page that credits the file, like its Commons file page"),
    })
    .optional()
    .describe("Leave out only for public domain and CC0 files"),
});

export type Media = z.infer<typeof media>;

const entryKey = (entry: { text?: string; media?: Media }) => entry.text ?? entry.media?.url ?? "";

// TODO: Let games filter cards by language, and let cards carry translations.
const difficulty = z.enum(["EASY", "MEDIUM", "HARD"]);

export const cardInput = z
  .object({
    prompt: text(100),
    language: z.enum(locales).describe("The language the card is written in"),
    collection: text(60)
      .optional()
      .describe(
        "Optional free-text label grouping cards written together, like a session or theme",
      ),
    difficulty,
    tags: z
      .array(text(30))
      .max(5)
      .refine(unique, "Tags must be unique")
      .default([])
      .describe(
        "The first tag is the card's main topic, which hosts pick decks by; the rest narrow it down",
      ),
    answerMode: z.enum(["TEXT", "CHOICES"]),
    entries: z
      .array(
        z.object({
          text: text(60).optional().describe("What players answer; leave out for media entries"),
          media: media
            .optional()
            .describe("An image or sound players answer from, in place of text"),
          answer: text(30),
        }),
      )
      .min(6, "A card needs at least 6 entries so players can choose when to stop")
      .max(10)
      .refine((entries) => unique(entries.map(entryKey)), "Entries must be unique"),
    choices: z
      .array(text(30))
      .min(2)
      .max(10)
      .refine(unique, "Choices must be unique")
      .optional()
      .describe("CHOICES cards only: the answers players pick from"),
    choicesAreUnique: z
      .boolean()
      .optional()
      .describe("CHOICES cards only: each choice answers exactly one entry"),
  })
  .superRefine((card, ctx) => {
    card.entries.forEach((entry, index) => {
      if (!entry.text === !entry.media) {
        ctx.addIssue({
          code: "custom",
          message: "An entry has either text or media",
          path: ["entries", index],
        });
      }
    });
    if (card.answerMode === "TEXT") {
      if (card.choices)
        ctx.addIssue({ code: "custom", message: "TEXT cards have no choices", path: ["choices"] });
      card.entries.forEach((entry, index) => {
        if (/\s/.test(entry.answer)) {
          ctx.addIssue({
            code: "custom",
            message:
              "TEXT answers are matched exactly, so they must be one word or number; use CHOICES for longer answers",
            path: ["entries", index, "answer"],
          });
        }
      });
      return;
    }
    if (!card.choices) {
      ctx.addIssue({ code: "custom", message: "CHOICES cards need choices", path: ["choices"] });
      return;
    }
    const { choices } = card;
    card.entries.forEach((entry, index) => {
      if (!choices.includes(entry.answer)) {
        ctx.addIssue({
          code: "custom",
          message: "Answer must be one of the choices",
          path: ["entries", index, "answer"],
        });
      }
    });
    const isOrdering = choices.every((choice) => /^\d+$/.test(choice));
    if (
      isOrdering &&
      (!card.choicesAreUnique ||
        choices.some((choice, index) => choice !== String(index + 1)) ||
        choices.length !== card.entries.length)
    ) {
      ctx.addIssue({
        code: "custom",
        message: 'Ordering cards need choices "1" to N, one per entry, with choicesAreUnique true',
        path: ["choices"],
      });
    }
    const used = card.entries.map((entry) => entry.answer);
    const leastUsed = Math.min(
      ...choices.map((choice) => used.filter((answer) => answer === choice).length),
    );
    if (choices.length === 2 && leastUsed < 2) {
      ctx.addIssue({
        code: "custom",
        message: "Two-choice cards (like true/false) need each choice as the answer at least twice",
        path: ["entries"],
      });
    }
    if (!card.choicesAreUnique && choices.length > 2 && new Set(used).size < 3) {
      ctx.addIssue({
        code: "custom",
        message: "Matching cards need at least 3 different answers",
        path: ["entries"],
      });
    }
    if (card.choicesAreUnique) {
      if (choices.length !== card.entries.length) {
        ctx.addIssue({
          code: "custom",
          message:
            "Unique choices need one choice per entry; set choicesAreUnique false to keep extra choices as distractors",
          path: ["choices"],
        });
      }
      if (!unique(card.entries.map((entry) => entry.answer))) {
        ctx.addIssue({
          code: "custom",
          message: "Each answer can be used only once",
          path: ["entries"],
        });
      }
    }
  });

export type CardInput = z.infer<typeof cardInput>;

export const playerName = z.string().trim().min(1).max(20);

export const settings = z.object({
  turnSeconds: z.int().min(0).max(120),
  targetScore: z.int().min(0).max(100),
  revealSeconds: z.int().min(2).max(60),
});

export type Settings = z.infer<typeof settings>;

export const gameCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6}$/);

export const formats = ["TEXT", "TRUE_FALSE", "ORDERING", "MATCHING"] as const;
export const mediaKinds = ["TEXT", "IMAGE", "AUDIO"] as const;

export const deck = z.object({
  tags: z.array(text(30)).max(20),
  difficulties: z.array(difficulty),
  languages: z.array(z.enum(locales)),
  formats: z.array(z.enum(formats)),
  media: z.array(z.enum(mediaKinds)),
  rounds: z.int().min(1).max(1000).nullable(),
});

export type Deck = z.infer<typeof deck>;
