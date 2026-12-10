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
});

export type Media = z.infer<typeof media>;

const entryKey = (entry: { text?: string; media?: Media }) => entry.text ?? entry.media?.url ?? "";

// TODO: Let cards carry translations.
export const difficulties = ["EASY", "MEDIUM", "HARD"] as const;
const difficulty = z.enum(difficulties);

const ENTRIES = 10;

const entries = z
  .array(
    z.object({
      text: text(60).optional().describe("What players answer; leave out for media entries"),
      media: media.optional().describe("An image or sound players answer from, in place of text"),
      answer: text(30),
      note: text(20)
        .regex(/\d/, "A note is a value like a count, amount or year, so it contains a digit")
        .optional()
        .describe(
          "Only when a real value stands behind the answer, like a count, amount or year. Players see it once the entry is answered. Give every entry a note or none",
        ),
    }),
  )
  .length(ENTRIES, `A card has exactly ${ENTRIES} entries`)
  .refine((entries) => unique(entries.map(entryKey)), "Entries must be unique");

const shared = {
  prompt: text(100),
  language: z.enum(locales).describe("The language the card is written in"),
  entries,
};

const deckFields = {
  difficulty,
  tags: z
    .array(text(30))
    .max(5)
    .refine(unique, "Tags must be unique")
    .default([])
    .describe(
      "The first tag is the card's main topic, which hosts pick decks by; the rest narrow it down",
    ),
};

export const cardKinds = ["ORDER", "CHOICES", "OPEN"] as const;

export type CardKind = (typeof cardKinds)[number];

const order = z.object({
  kind: z
    .literal("ORDER")
    .describe(
      "The question asks players to rank the entries, like (1=most). Answers are the ranks 1 to 10, each once; put the value behind a rank in note",
    ),
  ...shared,
});

const choices = z.object({
  kind: z
    .literal("CHOICES")
    .describe(
      "The question itself limits the answers to a few options, by naming them or by being a yes/no statement. Each option answers several entries",
    ),
  ...shared,
  choices: z
    .array(text(30))
    .min(2)
    .max(4)
    .refine(unique, "Choices must be unique")
    .describe('The options the question gives, in the order it gives them, like ["Yes", "No"]'),
});

const open = z.object({
  kind: z
    .literal("OPEN")
    .describe(
      "Any answer is possible, like song to artist or a year. The game decides whether players pick from the answers or type them",
    ),
  ...shared,
});

export type CardContent = z.infer<typeof order> | z.infer<typeof choices> | z.infer<typeof open>;

const cardFields = z.discriminatedUnion("kind", [
  order.extend(deckFields),
  choices.extend(deckFields),
  open.extend(deckFields),
]);

function checkCard(card: z.infer<typeof cardFields>, ctx: z.RefinementCtx) {
  card.entries.forEach((entry, index) => {
    if (!entry.text === !entry.media) {
      ctx.addIssue({
        code: "custom",
        message: "An entry has either text or media",
        path: ["entries", index],
      });
    }
  });
  const noted = card.entries.filter((entry) => entry.note).length;
  if (noted && noted !== card.entries.length) {
    ctx.addIssue({
      code: "custom",
      message: "Give every entry a note or none",
      path: ["entries"],
    });
  }
  const answers = card.entries.map((entry) => entry.answer);
  if (card.kind === "ORDER") {
    const ranks = answers.map(Number).sort((a, b) => a - b);
    if (answers.some((answer) => !/^\d+$/.test(answer)) || ranks.some((n, i) => n !== i + 1)) {
      ctx.addIssue({
        code: "custom",
        message: `Order cards rank the entries 1 to ${card.entries.length}, each number once`,
        path: ["entries"],
      });
    }
  }
  if (card.kind === "CHOICES") {
    answers.forEach((answer, index) => {
      if (!card.choices.includes(answer)) {
        ctx.addIssue({
          code: "custom",
          message: "Answer must be one of the choices",
          path: ["entries", index, "answer"],
        });
      }
    });
    if (card.choices.some((choice) => answers.filter((a) => a === choice).length < 2)) {
      ctx.addIssue({
        code: "custom",
        message:
          "Each choice answers at least 2 entries; when each option fits one entry, use OPEN",
        path: ["choices"],
      });
    }
  }
}

export const cardInput = cardFields.superRefine(checkCard);

const collectionId = {
  collectionId: z
    .int()
    .optional()
    .describe(
      "The collection the card belongs to: one made with collections_create, or found with cards_query",
    ),
};

export const cardBody = z
  .discriminatedUnion("kind", [
    order.extend({ ...deckFields, ...collectionId }),
    choices.extend({ ...deckFields, ...collectionId }),
    open.extend({ ...deckFields, ...collectionId }),
  ])
  .superRefine(checkCard);

export type CardInput = z.infer<typeof cardInput>;

export const playerName = z.string().trim().min(1).max(20);

const openPlays = ["MATCH", "TYPE"] as const;

export const settings = z.object({
  turnSeconds: z.int().min(0).max(120),
  targetScore: z.int().min(0).max(100),
  revealSeconds: z.int().min(2).max(60),
  openPlay: z.enum(openPlays),
});

export type Settings = z.infer<typeof settings>;

export const gameCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6}$/);

export const mediaKinds = ["TEXT", "IMAGE", "AUDIO"] as const;

export type MediaKind = (typeof mediaKinds)[number];

export const deck = z.object({
  tags: z.array(text(30)).max(20),
  difficulties: z.array(difficulty),
  languages: z.array(z.enum(locales)),
  kinds: z.array(z.enum(cardKinds)),
  media: z.array(z.enum(mediaKinds)),
  collections: z.array(z.int()),
  rounds: z.int().min(1).max(1000).nullable(),
});

export type Deck = z.infer<typeof deck>;
