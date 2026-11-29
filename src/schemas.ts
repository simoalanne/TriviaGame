import * as z from "zod";

const text = (max: number) => z.string().trim().min(1).max(max);
const unique = (items: string[]) =>
  new Set(items.map((item) => item.toLowerCase())).size === items.length;

// TODO: Cards carry no language. Add localization metadata (at least the card's language) so
// games can be played in one language and cards can later have translations.
export const cardInput = z
  .object({
    prompt: text(100),
    difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),
    tags: z.array(text(30)).max(5).refine(unique, "Tags must be unique").default([]),
    answerMode: z.enum(["TEXT", "CHOICES"]),
    entries: z
      .array(z.object({ text: text(60), answer: text(30) }))
      .min(2)
      .max(10),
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
    if (card.answerMode === "TEXT") {
      if (card.choices)
        ctx.addIssue({ code: "custom", message: "TEXT cards have no choices", path: ["choices"] });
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
    if (card.choicesAreUnique) {
      if (choices.length !== card.entries.length) {
        ctx.addIssue({
          code: "custom",
          message: "Unique choices need one choice per entry",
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

export const turnSeconds = z.union([z.literal(0), z.literal(20), z.literal(40), z.literal(60)]);

export const gameCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6}$/);
