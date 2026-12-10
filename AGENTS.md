# Trivia

A turn-based trivia game for 1 to 4 players around one board. One developer, no users depending on it yet. Local data is disposable, breaking changes are fine. Prefer the simplest thing that works.

- `bun check` passing means done. Commit straight to `main`; no branches or pull requests.
- better-rest is my own library: when it doesn't fit, change it upstream. Read `node_modules/@better-rest/server/README.md`.
- Use the standard library for a solved problem (icons, date pickers, …); don't add one for what a few readable lines do.
- Game rules are pure functions shared by server and client, tested next to them.
- A route's `.openAPI({ summary })` is also its MCP tool description: write it for an agent.
- Let React own the DOM: refs instead of selectors, state instead of created elements.
- Styles: Tailwind utilities, and a `.css` file next to the component for what utilities can't express. Not CSS modules: Bun 1.4.5's dev server leaves their import out of the hot-reload graph, so the class map is undefined (builds are fine); try again on a newer Bun. Only tokens from `theme.css`.
- Name a file for what it holds. A file that needs "and" to describe is two files.
- UI: don't show what the board already shows or implies. Prefer visual indicators to text, and initials plus seat colour to colour alone. When in doubt, remove it.
- UI strings are in English and Finnish in `messages.json`; every page path starts with its locale. Everything else is in English, except Finnish cards.
- Comments only to say why. Tests only when asked or when logic is easy to get wrong.
- `.env` points at the hosted database: never run scripts against it unless asked. Local development uses `.env.local`.
