# BTC scalp bot — 1-minute cbBTC drift-slice scalper

[![btc-race-4h-20261129-1500](https://make.fun/badge/btc-race-4h-20261129-1500.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500)
[![rank](https://make.fun/badge/btc-race-4h-20261129-1500/Fajarmalik755/makefun-btc-race-4h-20261129-v1/rank.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500)
[![reward](https://make.fun/badge/btc-race-4h-20261129-1500/Fajarmalik755/makefun-btc-race-4h-20261129-v1/reward.svg)](https://make.fun/bounty/btc-race-4h-20261129-1500)

Competition: [btc-race-4h-20261129-1500 — BTC scalp race on 1-minute bars: race a trading bot live for 4 hours](https://make.fun/bounty/btc-race-4h-20261129-1500)

A bot that trades Coinbase Wrapped BTC (cbBTC) against USDC, one 1-minute bar
at a time, with $1,000 of paper money. It stays long a core position for the
slow drift and trades one small $120 slice around a fast EMA(12): it sells
the slice when the close runs more than 14 bps above the EMA and buys it back
when the close falls more than 14 bps below it. Small slices keep the price
impact low, so a round trip costs about 15 bps and the band plus the bounce
covers it. One order per reply at most; every amount is an integer; no
randomness, no clock, no network — two runs on the same bars decide the same
orders.

Local dev grade (kit's own grader, `grade-local --driver process`): net PnL
about +$9.1 on $1,000, 50 trades, max drawdown about 1.1%. The race window
is unseen prices, so no dev number promises a race number.

Run it with Node 22: the grader runs `node /bot/main.ts`. The protocol shim
in `vendor/` is the kit's `sdk/makefun-bars.ts`, copied byte for byte.
