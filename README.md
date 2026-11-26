# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/xixiz2005-blip/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/xixiz2005-blip/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: it reads a sealed snapshot of every protocol DefiLlama tracks, ranks the ones that record no token by what their launch would be worth, and gives each a farm plan. A static dashboard shows the board, a detail view for each protocol, and a filter.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>

## Model (radar-2)

Implied value follows only from the snapshot's own figures, never from a
hardcoded list of names:

```
logTvl     = log10(1 + tvl_usd / 10^7)                        (diminishing returns in TVL)
base       = 0.25 x $1,000,000,000 x logTvl
growth     = clamp(change_7d, -60, 120) per cent
slope      = 0.5 when growth >= 0, 0.5 x 2 when growth < 0    (losses hurt more than gains help)
growthMult = max(0.1, 1 + (growth / 100) x slope)
chainMult  = 1 + 0.05 x min(chains - 1, 10)                   (breadth of distribution, capped)
maturity   = 0.6 + min(age_days, 1095) / 1095 x 0.4           (age_days unknown: 365)
implied    = max(1, round(base x growthMult x chainMult x maturity))
```

A $2.75B protocol's base is about 1.4x a $0.5B one's, not 5.5x. The board
covers the snapshot's 40-protocol watchlist plus 160 pre-token protocols
below the floor, and the live-token protocols are set aside with their market
caps shown.

## Layout

- `main.ts` — the program: snapshot in, board + dashboard + dossier out.
- `lib/model.ts` — the model: ranking, implied value, farm plans, dossier data.
- `vendor/makefun-board.ts` — the vendored make.fun board library.
- `dashboard/` — the static page (index.html, app.css, app.js).
- `screenshots/` — the board, a protocol's detail view, and a filtered view.

## License

MIT. The snapshot is DefiLlama's public protocol index, fetched once by the
house; implied values are this entry's own claim, never a promise.
