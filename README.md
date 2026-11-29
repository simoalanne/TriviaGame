# Ringside

A turn-based trivia game for 2 to 4 players around one board. Host a game, share the code, and take turns revealing the answers around each question card. A right answer scores a point, a wrong one wipes your points for the round, and banking keeps them but sits you out until the next card.

```sh
cp .env.example .env   # DATABASE_URL, and OWNER_TOKEN to edit cards
docker compose up -d   # Postgres on port 5434
bun install
bun db:push            # applies src/db/schema.ts to DATABASE_URL
bun db:seed            # resets the cards to scripts/seed.json
bun dev                # Bun, restarts on change
```

`bun start` runs the production server. It bundles the browser code and CSS on startup; `bun run build` writes them to `public/` and the server to `dist/`, as Vercel deploys it.

`DATABASE_URL` must be a direct connection, not a pooled one: game updates reach every server instance through Postgres `LISTEN/NOTIFY`.

Manage the cards with an agent over MCP:

```sh
claude mcp add --transport http trivia http://localhost:3000/mcp --header "Authorization: Bearer $OWNER_TOKEN"
```

The site is in English and Finnish (`/en`, `/fi`; `/` picks one from the browser). The seed cards are in Finnish, since the author is Finnish; cards carry no language yet, and making that first class is a TODO.

The API is described at `/api/openapi.json`. Reading cards and playing are public; writing cards needs the owner token.
