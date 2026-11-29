# Trivia

A turn-based trivia game for 2 to 4 players around one board. One developer, no users depending on it yet. Local data is disposable, breaking changes are fine. Prefer the simplest thing that works.

- `bun check` passing means done. Commit straight to `main`; no branches or pull requests.
- Pages render on the server. Only the game page hydrates (`src/page/client.tsx`); keep everything else free of client JavaScript.
- Game rules are pure functions in `src/game/rules.ts`, tested in `rules.test.ts`. `src/game/rooms.ts` stores each game as a locked Postgres row and pushes changes with `LISTEN/NOTIFY`, so any server instance can serve any player.
- rest-rpc is my own library: when it doesn't fit, change it upstream. Read `node_modules/@rest-rpc/server/README.md`.
- Card writes and `/mcp` need the owner token; everything else is public. A route's `.openAPI({ summary })` is also its MCP tool description.
- UI: don't show what the board already shows or implies. Prefer visual indicators to text, and initials plus seat colour to colour alone. When in doubt, remove it. Use only the tokens in `src/styles.css`.
- Don't add a library for what a few readable lines do.
- Everything is in English except the card content in `scripts/seed.json`, which is Finnish because the author is, and the Finnish UI strings. UI strings live in `src/i18n/messages.json` (English and Finnish); pages read them with `useMessages()` and every page path starts with its locale. Cards carry no language yet (TODO: make localization first class for cards).
- No comments, except marked ones (`TODO:`, `NOTE:`) when the user asks for them. Tests only when asked or when logic is easy to get wrong.
