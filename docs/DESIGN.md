# Design

## Idea

The map fills the page, and one floating card answers the question. On a phone the card becomes a sheet at the bottom that pulls up over the map. The map centres places in the part the card leaves clear.

The status page puts today's affected lines first, under a search box for lines and stations, so they show on the first screen even on a phone.

```
┌ Japan Trains ─ Status  Lines  Stations  Route check  Operators  Guide ── checked 20:01 JST ┐
├──────────────────────────────┬─────────────────────────────────────────────────────────────┤
│ 3 lines disrupted today      │ [Japan][Hokkaido][Tohoku][Kanto][Chubu][Kansai]…            │
│ ▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇▇ status bar  │                                                             │
│ ✕ Suspended 2   ▲ Partly 11  │        Japan at true scale, no inset boxes                  │
│ ◆ Delayed 0     ■ Notice 0   │        lines coloured by status                             │
│ ● Normal 4      ○ No feed    │        dashed red = closed long term                        │
│ My lines · by region         │                                                    [+][−]   │
│ Closed long term             │ 200 km                                       map credits    │
└──────────────────────────────┴─────────────────────────────────────────────────────────────┘
```

The site follows each visitor's device setting:

- **Light: Woodblock.** Soft teal sea, paper-coloured land, Prussian blue band and one vermilion square, after Hiroshige's travel prints. Headings use Zen Old Mincho.
- **Dark: Night platform.** Near-black with green lines when a feed says "Normal", after a station departure board. Headings use Zen Kaku Gothic New.

Both keep the band and square of a Japanese station sign under the site name. The palettes are interpretations, not exact historical colours. All tokens are at the top of `site/css/app.css`; `test/theme.test.mjs` checks their contrast.

## Status levels

Each level has its own shape and label as well as a colour.

| Level | Meaning |
|---|---|
| Suspended | No trains on all or most of the line |
| Partly cancelled | Some trains or sections not running, or through service stopped |
| Delayed | Running late |
| Notice | Information or a planned change |
| Normal | The operator's feed reports no disruption |
| No live feed | No open source covers the line |

Rules: "Normal" appears only when a source says so. Status older than 90 minutes is marked out of date. The original Japanese notice is shown under the English summary.

## Map

Lambert conformal conic, standard parallels 33°N and 44°N, centred on 137°E. Web Mercator would draw Hokkaido at a scale about 17% larger than Kyushu. Here the measured scale error is under 0.4% from Kagoshima to Wakkanai and 1.8% at Naha, which is in its real position. Coastlines and track are simplified to about 80 m and 20 m.

## What counts as a line

- **Registered lines** come from MLIT's national dataset, one per operator and official line name. Pieces that passengers know as one line (Meijo, Blue Line, Seishin-Yamate) are merged.
- **Services** are names passengers use that run over registered lines, such as the Keihin-Tohoku, Saikyo and JR Kobe lines. They are marked in the data with `svc` and draw their path from the registered track. There are 21.
- Changes after the dataset's cut-off (31 December 2025) are applied from `corrections.json`.

## Limits

- Route times are estimates from distance, not a timetable. Limited expresses are not modelled.
- Service lists cover the main urban JR services, not every named train.

## Operator status pages

Some operators publish status on their website but not as an open feed. `scripts/operator-pages.mjs` reads a page only when all of these held on 27 December 2026:

- the page answers automated requests, and robots.txt allows it
- neither the status page nor the site's terms, where we found them, bar reuse of the status itself (many bar copying text and images, which we do not do)

We keep the level, our own English wording and a link. The operator's text is never stored or shown. A page we cannot recognise gives "No live feed", never "Normal". This is our reading of each site, not legal advice; if an operator objects, delete its entry.

Left out:

| Reason | Operators |
|---|---|
| Status page or terms bar republishing or reusing the information | JR West, JR Central, JR Hokkaido, Osaka Metro, Fukuoka subway, Seibu, Keisei, Kintetsu, Keio, Odakyu, Keikyu, Meitetsu, Tsukuba Express, Yurikamome, Sanyo, Shintetsu, Nose, Eizan, Shizuoka Railway, Shonan Monorail, Aonami Line, Utsunomiya Light Rail, Joshin |
| Refuses automated requests | JR East, JR Kyushu, Tokyo Metro, Tokyu, Keihan, Kobe subway, Aoimori Railway |
| Site rules bar this kind of tool | Yahoo! Transit, tetsudo.com, Tosa Kuroshio Railway |

Several of these publish through ODPT, so the `ODPT_KEY` may cover them properly.
