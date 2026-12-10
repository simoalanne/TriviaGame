# Trivia

A turn-based trivia game for 1 to 4 players around one board. One developer, no users depending on it yet. Local data is disposable, breaking changes are fine.

- `bun check` for verification. Commit straight to `main` unless asked otherwise.
- better-rest is my own library: Docs in `node_modules/@better-rest/server/README.md`.
- Game rules are pure functions shared by server and client, tested next to them.
- A route's `.openAPI({ summary })` is also its MCP tool description: write it for an agent.
- Let React own the DOM when it can do so.
- Styles: Tailwind utilities, and CSS only when tailwind can't do it.
- UI: visual indicators over prose. Prose only when someone would actually read it.
- Comments only to say why. Tests only when asked or when logic is easy to get wrong.
