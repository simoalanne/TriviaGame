# Trivia

A turn-based trivia game for 1 to 4 players around one board. Host a game, share the code, and take turns revealing the answers around each question card. A right answer scores a point, a wrong one wipes your points for the round, and banking keeps them but sits you out until the next card.

```sh
cp .env.example .env.local   # DATABASE_URL, and OWNER_TOKEN to edit cards
docker compose up -d   # Postgres on port 5434
bun install
bun db:push            # applies src/server/db.ts to DATABASE_URL and creates the card_reader role
bun db:seed            # replaces the seed cards with scripts/seed.json
bun dev                # restarts on server changes; reload the page for client ones
```

`bun dev` serves `src/client/index.html` as a Bun HTML import. Vercel doesn't support HTML imports, so production serves a prebuilt copy instead: `bun run build` writes it to `dist/client`, and `bun start` serves it.

`DATABASE_URL` must be a direct connection, not a pooled one: game updates reach every server instance through Postgres `LISTEN/NOTIFY`.

Manage the cards with an agent over MCP:

```sh
claude mcp add --transport http trivia http://localhost:3000/mcp --header "Authorization: Bearer $OWNER_TOKEN"
```

The site is in English and Finnish (`/en`, `/fi`; `/` picks one from the browser). The seed cards are in English; each card records its language, and hosts can filter decks by it.

The API is described at `/api/openapi.json`. Playing and getting a card are public; writing cards and querying them with SQL need the owner token. Queries log in to the same database as the `card_reader` role, with the password from `DATABASE_URL`, and can only read `cards` and `collections`.
