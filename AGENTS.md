# Trivia

A turn-based trivia game for 1 to 4 players around one board. One developer, no users depending on it yet. Local data is disposable, breaking changes are fine. Prefer the simplest thing that works.

- `bun check` passing means done. Commit straight to `main`; no branches or pull requests.
- The UI is a client-rendered React app from one Bun HTML entry (`src/client/index.html`). The server serves the API, the game stream and static files. Moving between screens is a full page load. `src/server.ts` (production, the name Vercel looks for) and `src/dev.ts` are the entry points.
- Game rules are pure functions in `src/shared/game/`, tested next to them. `src/server/games/store.ts` stores each game as a locked Postgres row and pushes changes with `LISTEN/NOTIFY`, so any server instance can serve any player.
- better-rest is my own library: when it doesn't fit, change it upstream. Read `node_modules/@better-rest/server/README.md`.
- Card writes and `/mcp` need the owner token; everything else is public. A route's `.openAPI({ summary })` is also its MCP tool description.
- UI: don't show what the board already shows or implies. Prefer visual indicators to text, and initials plus seat colour to colour alone. When in doubt, remove it. Use only the tokens in `src/client/theme.css`.
- Don't add a library for what a few readable lines do.
- Everything is in English except the Finnish UI strings and Finnish cards. UI strings live in `src/client/messages.json` (English and Finnish); pages read them with `useMessages()` and every page path starts with its locale. Each card records its language.
- No comments, except marked ones (`TODO:`, `NOTE:`) when the user asks for them. Tests only when asked or when logic is easy to get wrong.

## Layout

- `src/shared/` is pure code both sides import: game state, rules, the player view, card schemas, locales. No database, DOM, `Bun` or `process.env`. Move something here only when both sides import it.
- `src/server/` and `src/client/` never import each other, except `client/contract.ts`, a build-time macro that types the client against the server's routes. Lint enforces these boundaries.
- Plumbing sits at the top of `server/` and `client/`. App logic is grouped by feature: `server/games/`, `server/cards/`, `client/pages/game/`. A new feature gets a folder on each side it touches.
- `client/components/` holds only what more than one page uses; everything else stays in its page's folder.
- One concept per file, named specifically for it within its folder (`games/store.ts`, never `utils.ts`). Tests sit next to the file they test.
- Styles: Tailwind utilities in the markup. Plain CSS only where utilities read worse (keyframes, the card flip, pseudo-elements, complex state selectors), in a `.css` file named after the component, next to it and imported by it (`board.tsx` imports `./board.css`). Not CSS modules: Bun's dev server drops their imports. Style state through data attributes (`data-phase`, `data-result`), and find elements from code by data attributes, not classes. `theme.css` holds only tokens, fonts, base styles and `@utility` primitives used by several components.
- Local development uses `.env.local` (the compose database). `.env` points at the hosted database: never run scripts against it unless asked.
