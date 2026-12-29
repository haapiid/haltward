# haltward

A signal board for tokenized-stock pools on [Robinhood Chain](https://docs.robinhood.com/chain/), in your terminal.

A stock can stop trading while its token keeps going. When the pool price goes stale, arbitrage bots take the difference from liquidity providers. Haltward compares the pool, the perp and the exchange, checks the Nasdaq halt list, and tells you when a pool price should not be trusted.

It only reads public data. It has no wallet, no contract, no token and no account.

## Use it

Needs Node.js 20 or newer. Nothing else to install.

```
npx haltward status
```

Or install it once:

```
npm install -g haltward
haltward watch NVDA TSLA
```

## Commands

| Command | What it does |
| --- | --- |
| `haltward status [SYMBOL...]` | One reading of every stock, or only the ones you name |
| `haltward watch [SYMBOL...]` | The same board, refreshed every 15 seconds. Ctrl+C stops it |
| `haltward halts` | Symbols on the Nasdaq halt list, with the reason |
| `haltward sim --jump 8` | What bots take from a pool after one 8% price jump |

| Option | Meaning |
| --- | --- |
| `--json` | Raw output for `status`, `halts` and `sim` |
| `--jump=-8` | `sim`: a fall instead of a rise (keep the `=`) |
| `--tvl 1000000` | `sim`: pool size in dollars |
| `--error 20` | `sim`: percent of the jump that the reference price misses |
| `--version`, `--help` | Version number, help |

Set `NO_COLOR=1` to turn colors off. `status` exits with code 1 when no stock has a signal, so scripts can detect an outage.

Covered: NVDA, TSLA, AAPL, GOOGL, AMZN, META, SPCX, ANT, MSTR, CRCL, COIN, AMD and MU. These are Robinhood Stock Tokens. Only stocks with a perp and a deep, active pool are listed.

Pool prices are shown per share. One token can stand for more than one share after a dividend or a split, so Haltward reads the current rate from Robinhood Chain and divides by it.

## Signals

| Signal | When |
| --- | --- |
| `CLEAR` | The pool is within 0.75% of the perp, and the perp is within 2% of the last exchange price |
| `WATCH` | One of those limits is crossed |
| `HALT` | The stock is on the Nasdaq halt list and has not resumed |
| `UNKNOWN` | A price or the halt list is missing or too old. It is never shown as clear |

Pools that charge more than 0.30% get a wider limit, because their price can sit further from the market without being wrong.

The `FEE` column is the fee a pool would need at that moment to protect its liquidity providers. It is a suggestion from the model. No pool charges it today.

## Limits

- The 0.75% and 2% limits are starting values, not tuned ones.
- The simulator models one sudden jump in a full-range pool. In a replay of 26 to 29 December 2026, a quiet holiday period, with one-minute perp prices, the same rules cut the bots' take by about 26%, far less than in the simulator.
- If the reference price arrives after the bots, the fee saves nothing.
- Token addresses were checked on chain in December 2026: they all run the same Robinhood token contract. The list is fixed, so new stocks appear only in new versions.
- A pool price is the last trade. In a quiet pool it can be minutes or hours old while the pool looks live.
- Nasdaq sometimes refuses the halt list for a moment. Haltward retries, and shows `UNKNOWN` if it still has no recent list.
- Exchange prices come from an unofficial Yahoo Finance endpoint that can change or stop at any time.

## Web board

The repository also has a web version of the board, with no build step:

```
git clone https://github.com/haapiid/haltward.git
cd haltward
npm start
```

It opens on http://localhost:8095. The npm package holds only the command line tool.

## Data

Pools: DexScreener and GeckoTerminal. Share rates: public Robinhood Chain RPCs. Perps: Hyperliquid. Exchange prices: Yahoo Finance. Halts: Nasdaq Trader. Your computer calls these services directly, and their terms apply.

Haltward is not affiliated with any of them, or with Robinhood. This is not financial advice.

## License

[MIT](LICENSE)
