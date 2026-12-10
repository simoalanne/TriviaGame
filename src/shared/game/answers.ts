const slug = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");

const hasLetter = (word = "") => /\p{L}/u.test(word);

export const matches = (expected: string, given: string) => {
  const want = slug(expected);
  const words = slug(given).split("-");
  return (
    words.join("-") === want ||
    (words.slice(1).join("-") === want && hasLetter(words[0])) ||
    (words.slice(0, -1).join("-") === want && hasLetter(words.at(-1)))
  );
};
