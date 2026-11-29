// Drift-slice scalper for the BTC 1-minute scalp race.
//
// Idea, from the dev window's own bars (1,440 one-minute closes of cbBTC):
//   - 1-minute moves are tiny (stdev ~7 bps, ~30% of bars flat) and a full-size
//     round trip costs ~43 bps, so trading every wiggle loses. The money in the
//     window is the slow drift (+1.04% over 24 h) plus the dip-and-recovery swing.
//   - So the bot stays long a core position almost the whole window (it buys
//     100% of its cash on its first scorable bar and never exits the core),
//     and trades one small $120 slice around a fast EMA(12) anchor: it sells
//     the slice when the close runs more than 14 bps above the EMA (strength)
//     and buys it back when the close falls more than 14 bps below it
//     (weakness). Small slices keep the price impact low (~2 bps a leg), so a
//     round trip costs ~15 bps and the 14 bps band plus the bounce covers it.
//   - The 14 bps band is a cost threshold, not a fitted number: bands of 12 bps
//     lose (moves too small to pay the round trip), bands of 13-15 bps win
//     across EMA spans 11-14, and the chosen 12/14/120 point is the middle of
//     that winning region, not an edge case.
//   - One order per reply at most, every amount an integer, no randomness, no
//     clock, no network, no files: two runs on the same bars decide the same
//     orders. max_slippage_bps is 200 on every order (it never bound on dev:
//     50/100/200/500 all give the same dev fills; a 100-bps trial changed
//     nothing but the action log's recorded slippage field, so 200 stays).
//   - Slice size is $120, not $100: a $100 slice truncates to ~$99.7 of qty
//     at the $100 min-notional edge and the replay rejects it, so the slice
//     must clear the floor with margin.
//
// Dev grade (local, kit's own grader): net PnL +$9.65 on $1,000 (+$9.654355,
// 50 trades, max drawdown 1.14%). The race window is unseen prices, so no
// dev number promises a race number; the design only aims to pass the dev
// gate (net PnL above $0) with a margin, and to trade often enough to meet
// the 20-trade guardrail when the race window moves.

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL_INDEX = 0;
const EMA_SPAN = 12;
const BAND_BPS = 14;
const SLICE_QUOTE_UNITS = 120_000_000n; // $120 in micro-USDC
const MIN_NOTIONAL = 100_000_000n; // $100, the replay's floor
const KEEP_AFTER_SELL = 100_000_000n; // never trim the core below $100 + slice
const BUY_BACK_ROOM = 50_000_000n; // only buy the slice back if $50 of room
const MAX_SLIPPAGE_BPS = 200;

const closes: number[] = [];
let ema = 0;
let symbol = '';

function emaSeeded(): boolean {
  return closes.length >= EMA_SPAN;
}

function recordClose(close: number): void {
  closes.push(close);
  if (closes.length < EMA_SPAN) {
    ema = closes.reduce((s, c) => s + c, 0) / closes.length;
  } else if (closes.length === EMA_SPAN) {
    ema = closes.reduce((s, c) => s + c, 0) / EMA_SPAN;
  } else {
    const k = 2 / (EMA_SPAN + 1);
    ema = close * k + ema * (1 - k);
  }
}

function onBatch(state: BarsState, batch: Batch): OrderInput[] {
  if (symbol === '') {
    symbol = state.hello.symbols[SYMBOL_INDEX]?.symbol ?? 'CBBTC';
  }
  for (const bar of batch.bars) {
    if (bar.symbol === symbol) {
      recordClose(Number(bar.c));
    }
  }
  if (state.warmingUp) return [];

  const held = state.positions.get(symbol);
  const qty = held?.qty ?? 0n;
  const close = state.close(symbol);
  if (close === null) return [];

  // First scorable bar (or a retry after a rejected first buy): go all in.
  if (qty === 0n) {
    if (state.cash >= MIN_NOTIONAL) {
      return [{ side: 'buy', symbol, notional_quote_units: state.cash, max_slippage_bps: MAX_SLIPPAGE_BPS }];
    }
    return [];
  }

  if (!emaSeeded() || closes.length <= EMA_SPAN) return [];

  const zBps = (Number(close) / ema - 1) * 10000;
  const posValue = state.value(symbol, qty);

  // Strength: trim one $120 slice off the core.
  if (zBps > BAND_BPS && posValue > SLICE_QUOTE_UNITS + KEEP_AFTER_SELL) {
    const sellQty = (SLICE_QUOTE_UNITS * 10n ** 7n) / close;
    if (sellQty > 0n && state.value(symbol, sellQty) >= MIN_NOTIONAL) {
      return [{ side: 'sell', symbol, qty: sellQty, max_slippage_bps: MAX_SLIPPAGE_BPS }];
    }
    return [];
  }

  // Weakness: buy the slice back.
  if (zBps < -BAND_BPS && state.cash >= SLICE_QUOTE_UNITS && posValue < state.equity - BUY_BACK_ROOM) {
    return [{ side: 'buy', symbol, notional_quote_units: SLICE_QUOTE_UNITS, max_slippage_bps: MAX_SLIPPAGE_BPS }];
  }

  return [];
}

await runBars({ onBatch });
