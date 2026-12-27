# Japan Trains

A map-first site for train disruption in Japan, covering every passenger railway line in the country: 608 lines, 176 operators and 9,038 stations.

- **Status:** what is disrupted now, what is closed long term, and which lines have no live feed
- **Lines, Stations, Operators:** searchable in English and Japanese
- **Route check:** a way between any two stations, with an alternative when a line on it is disrupted
- **Guide:** what Japanese service notices mean and what to do when a train stops

No framework and no runtime dependencies. See [docs/DESIGN.md](docs/DESIGN.md) for the design.

## Run it

```bash
npm run status
npm run serve
```

Then open http://localhost:8080. `npm test` runs the tests.

## Put it online

1. Merge to `main`.
2. In **Settings → Pages**, set the source to **GitHub Actions**.
3. For more live lines, get a free key from the [ODPT developer site](https://developer.odpt.org/) and save it as an Actions secret named `ODPT_KEY`.

`deploy.yml` then refreshes the status and redeploys about every 10 minutes. GitHub may run scheduled jobs late, and pauses them after 60 days without repository activity.

## Live status coverage

There is no free, open, nationwide status feed for Japanese railways. The site never guesses:

| Source | Covers | Needs |
|---|---|---|
| ODPT public endpoint | Toei subway and Nippori-Toneri Liner; Tokyo Sakura Tram | nothing |
| 27 operators' own status pages, read by `scripts/operator-pages.mjs` | about 60 lines, including JR Shikoku, Nankai and the Nagoya, Sapporo and Sendai subways | nothing |
| ODPT main endpoint | the operators that publish `TrainInformation` there, mostly Greater Tokyo | `ODPT_KEY` |
| `data-src/corrections.json` | sections closed long term, each with a source link | manual upkeep |

Every other line shows **No live feed** and a link to the operator. If a source fails, its lines go back to "No live feed" instead of staying "Normal". Full national coverage needs a commercial feed (Ekitan and Jorudan sell one); add it as another entry in `scripts/fetch-status.mjs`.

Yahoo! Transit is deliberately not scraped: its robots.txt bars AI agents and no licence for reuse was found.

## Data

| File | Built by | From |
|---|---|---|
| `site/data/base.json` | `npm run build:base` | MLIT N03 boundaries 2025 (CC BY 4.0), Natural Earth |
| `site/data/network.json`, `geo.json` | `npm run build:network` | MLIT N02 railways, 2025 edition (CC BY 4.0), plus `data-src/` |
| `data-src/station-names.json` | `extract-station-names.py`, then `match-station-names.mjs` | Overture Maps / OpenStreetMap (ODbL) |

To rebuild the network, unzip [N02-25_GML.zip](https://nlftp.mlit.go.jp/ksj/gml/data/N02/N02-25/N02-25_GML.zip) into `.cache/n02`, so that `.cache/n02/UTF-8/` exists.

Update `data-src/corrections.json` when a line opens, closes, is renamed or reopens. Each entry carries its source.
