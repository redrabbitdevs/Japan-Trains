# Design

## Idea

One map that is always on screen, and one panel beside it that answers the question. On a phone the map sits above the panel.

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

The look comes from the Japanese station sign: a white plate, an indigo band and one red square. The sea takes the indigo and the land takes the white, so the only strong colours on the map are disruptions.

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
