# Team Maker

A balanced team builder for running community games on stream. Add the players, rate them, and it splits them into teams that are as even as possible. Then it reveals the teams one player at a time.

**Live:** https://teammaker.teammaker.workers.dev

It's a static page with no server and no accounts. Everything is saved in your browser.

## How balancing works

Each player has a **tier** and a **rating** from 1 (strongest) to 4 (weakest). Together they give a weight from 25 to 100:

```
weight = (5 - tier) × 20 + (5 - rating) × 5
```

| | Rating 1 | Rating 2 | Rating 3 | Rating 4 |
|---|---|---|---|---|
| **Tier 1** | 100 | 95 | 90 | 85 |
| **Tier 2** | 80 | 75 | 70 | 65 |
| **Tier 3** | 60 | 55 | 50 | 45 |
| **Tier 4** | 40 | 35 | 30 | 25 |

When you click **Start Team Building**, the app searches for the split where the strongest and weakest teams are closest in total weight. It shows the result when that split is the most even one possible.

- **Team sizes:** teams are always full (2, 3 or 4 players, 4 by default). Players who don't fit sit out, picked at random.
- **Speed:** up to about 35 players the search takes a few milliseconds. Bigger rosters can reach the 200 ms limit, and then the best split found so far is kept. That's at most 5–10 weight off the most even split.

## Features

- **Players:** add one at a time (name, optional real name for aliases, tier, rating) or import a JSON list. You can rename, re-rate, remove or sort players by weight.
- **"Not rated" marker:** imported players start as not rated until their tier or rating is changed or **Rated** is ticked. A counter and a **Show unrated only** filter show who's left.
- **Teams:** each team is named after its strongest player ("Team Bark"), and you can click a name to change it. Each card shows the total, the average and a strength bar. Click two players in different teams to swap them.
- **Undo:** the **Undo** button or Ctrl+Z reverses builds, swaps, renames, rating changes, imports and clears. The last 30 steps are kept, even after a reload.
- **Stream view:** a dark, large layout without the editor that fits 11–12 teams on a 1080p screen, plus **Fullscreen**.
- **Copy teams as text:** plain text for Discord.
- **Share link:** shares the teams, or the player list if there are no teams yet, inside the link itself. Opening one shows a read-only page. For a player list, **Use these players in my editor** copies them into the viewer's own editor.
- **Backup:** **Download backup** / **Load backup** move everything (players, teams, settings) to another browser or PC.

## Player JSON

Paste a list into **Import, export and backup**, then click **Add to list** or **Replace list**:

```json
[
  { "name": "Bark", "tier": 1, "rating": 2, "rated": true },
  { "name": "x", "realName": "y", "tier": 3, "rating": 3 }
]
```

- `name`, `tier` and `rating` are required. Names must be unique, ignoring capitals.
- `realName` is optional. It shows after the name, e.g. "x (y)".
- `rated` is optional and defaults to `false`.

**Copy list as JSON** gives the same format back.

## Where data is kept

Everything is stored in your browser's `localStorage` under keys starting with `teammaker.` (players, teams, sitting out, settings, undo history). It stays in that browser on that device. Use **Download backup** to move it, or a share link to show it to someone.

## Development

```sh
npm install
npm start          # dev server on http://localhost:3000
npm test           # tests (React Testing Library)
npm run build      # production build in build/
npm run deploy     # build, then upload build/ to Cloudflare (npx wrangler@4 deploy)
```

The deploy needs a Cloudflare login first (`npx wrangler@4 login`). Cloudflare settings are in `wrangler.jsonc`. To serve the production build yourself: `npm run build && node server.js` (needs `express`).

**Code layout** (`src/`):

| File | What it holds |
|---|---|
| `balance.js` | the team search |
| `App.js` | app state, Undo and backups |
| `TeamBuilder.js` | teams, reveal, copy, share and the shared page |
| `PlayerManager.js` | the player editor |
| `players.js`, `state.js` | data validation |
| `share.js` | share-link encoding |
