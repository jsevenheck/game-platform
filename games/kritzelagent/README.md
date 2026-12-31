# Kritzelagent

Kritzelagent is a real-time multiplayer drawing-and-deduction game for the
Game Platform. Everyone contributes short strokes to one shared canvas, but
one player receives only the category and must infer the secret topic.

## Quick reference

- **Players:** 5–12
- **Rounds:** 5 by default; the host can choose 1–12
- **Socket namespace:** `/g/kritzelagent`
- **Phases:** `lobby → drawing → voting → agentGuess → reveal → drawing`; after the last round, `ended`
- **Drawing:** one continuous stroke per turn; longer gestures are geometrically simplified to at most 80 transmitted points, retaining endpoints and meaningful excursions
- **Scoring:** the agent earns 2 points for avoiding the vote or guessing the topic after being caught; artists earn 1 point each when a caught agent misses

The platform remains authoritative for party membership, host state, replay,
and return-to-party behavior. Kritzelagent does not expose a standalone game
runtime.

## Round flow

1. The server selects a topic from `server/data/topics.<en|de>.csv` and assigns one
   player as the Kritzelagent.
2. Artists receive category plus topic through a private assignment. The agent
   receives the category only.
3. The server shuffles the connected players each round; that order repeats for
   the second drawing pass. A popup announces each own drawing turn. Accepted
   strokes are broadcast after validation; taps do not consume a turn.
4. After two scheduled slots per participant (including forfeited slots), connected
   eligible players vote for a suspect.
5. If the agent alone leads the vote, only that player receives the topic guess form.
   A tie at the top does not catch the agent.
6. The server reveals the agent, topic, vote counts, outcome, and score delta.

Round participation is frozen to the connected players at round start. Each
participant has two scheduled drawing slots; a slot skipped after ten seconds of
absence is forfeited, not replayed on resume. Drawing ends when that fixed
schedule is exhausted, even if someone submitted fewer than two strokes.
Accepted strokes remain visible. Rejoining with the platform token restores
identity and any remaining slots. Players absent at round start spectate until
the next round: no private topic, vote, vote-target eligibility, or artist
points for the current round. If a missing voter stays disconnected for ten
seconds, voting resolves from the remaining players. Disconnected participants
can still be voted for, so the agent cannot dodge the vote. With fewer than two
available round participants, it resolves automatically from existing ballots
because no further legal target exists. A caught agent who stays disconnected
for ten seconds before guessing is treated as having missed the topic.

The host can move on without an idle player: skip the current drawing slot, close the
vote once at least one vote is in, or skip the agent's guess, which then counts as missed.
A party does not get the same topic again until all were played.

## Development

Run from the repository root:

```bash
pnpm dev
pnpm test:kritzelagent
pnpm typecheck
pnpm lint
pnpm build
```

The production build copies `server/data/topics.<en|de>.csv` into the compiled server
asset directory. Restart the server after changing the CSV.

## Topic data

The CSV must contain a `category,topic` header followed by non-empty rows.
Quoted CSV fields and comment/empty lines are supported. The loader skips
malformed rows and falls back to the built-in defaults if no valid row remains.

## Related documentation

- `docs/api.md` — Socket.IO payloads and privacy contract
- `docs/architecture.md` — state machine, ownership, and broadcast boundaries
- `../../docs/adding-a-new-game.md` — platform integration contract
