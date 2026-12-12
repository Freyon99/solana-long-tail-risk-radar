# Solana Long-Tail Risk Radar

**Not "which token will pump?" — "how much can I safely put into this token?"**

Search any Solana token by name/symbol or paste its mint address and get:

1. **Risk score 0–100** with a fully transparent breakdown (liquidity depth, volume/liquidity
   churn, pool age, volatility, FDV-vs-liquidity stretch) — every component shows its inputs.
2. **Auditable red flags** derived from onchain data (thin liquidity, brand-new pool,
   wash-trading churn, paper FDV, sell-heavy flow, no CoinGecko listing).
3. **Position sizing calculator**: capital + risk % + stop distance → maximum sane position,
   hard-capped by pool liquidity (≤1% of reserve, tightened as risk rises), plus loss scenarios.
4. **Visual risk dashboard** — animated risk gauge, 5-factor radar chart, buy/sell flow
   donut (24h top-pool transactions), liquidity-by-pool bars, and a **price chart** from
   the top pool's OHLCV (USD): **Area / Line / Candles** × **1H / 24H / 7D / 30D**
   timeframes, hand-drawn SVG (no chart library) with a volume subplot, crosshair +
   OHLCV legend, last-price axis tag, high/low markers and subscript-zero price
   formatting for memecoin dust (`$0.0₅188`, never scientific notation); hover/touch
   supported, choice remembered in `localStorage`. The chart
   is hardened against empty/flat/single-candle history, NaN rows and extreme outliers
   (log scale beyond a 20× range) — a pool with no history shows an honest
   "chart unavailable" state and never breaks the scan.
5. **Top pools breakdown (up to 10)** — the token lookup's `include=top_pools` caps at 3
   pools, so the app also fetches the extended pool list and shows the **top 10 by
   liquidity** (pair, DEX name, liquidity + share of shown liquidity, 24h volume, pool
   age, 24h change, link out to the pool on GeckoTerminal) in the table and the
   liquidity bars, so concentration across DEXes is visible. If the extended call
   fails it falls back to the 3 included pools and says so. The token header also
   shows 1h / 6h / 24h price-change badges from the top pool, the stats grid adds
   5m / 15m / 30m momentum, 1h buy/sell flow with 24h unique traders, 1h / 6h volume,
   launchpad graduation status when present, and a link to the token's CoinGecko page
   when listed. Fields fetched but deliberately not displayed: raw total supply /
   normalized supply (RPC supply is shown instead), quote-token cross prices, and
   sub-hour transaction windows (noise for a sizing decision).
6. **Shareable verdict** — one click copies a plain-text summary (score, verdict, top red
   flags, max sane position, shareable `?mint=` link).
7. **Live trending ticker + rail** — trending Solana pools stream in a ticker strip and a
   right-rail board with token logos, prices and 24h change; click any pool to scan it.
   **Search by name/symbol** uses CoinGecko's onchain pool search (Solana-pinned), ranked
   exact-symbol + CoinGecko-listed first so impostor tokens don't win on liquidity alone.
8. **Mint authority & holder concentration** — read directly from Solana mainnet RPC
   (`getAccountInfo` jsonParsed + `getTokenLargestAccounts`): mint/freeze authority
   (renounced vs live, with plain-English consequences), decimals, supply, and top-1/top-10
   holder share of supply. Shown as auditable facts **outside** the 0–100 score — the model
   is unchanged, nothing is silently reweighted. The public RPC rate-limits
   `getTokenLargestAccounts`, so concentration may show as unavailable while authority
   facts remain exact.
9. **Compare mode** — scan a second mint and compare score, liquidity, volume, FDV, pool
   age and max sane position side by side at the same sizing inputs; the safer token is
   highlighted.
10. **Watchlist & scan history** — scanned tokens are remembered in `localStorage` (no
   account) with last score and timestamp; rescan fetches fresh data and shows the score
   delta vs the previous scan.
11. **Wallet portfolio risk (read-only)** — connect Phantom or paste any Solana wallet address:
   SOL balance and SPL holdings are read from Solana mainnet RPC and your top 5 holdings are
   auto-scanned with the same risk model, with USD allocation bars. No signing is ever requested.

Built for the CoinGecko × Superteam **Long Tail** hackathon (Trading & Financial Markets track).
Live app: https://solana-long-tail-risk-radar.vercel.app

## Screenshots

**Home — trending Solana pools board (live CoinGecko onchain data)**

![Home with trending Solana pools](docs/screenshot-home.png)

**Scanning USDC — low risk score with gauge, radar breakdown, red flags, and position sizing (scores move with live data)**

![USDC scan result](docs/screenshot-usdc.png)

**Scanning BONK — an established memecoin scores low; deep liquidity and an old top pool keep every component down**

![BONK scan result](docs/screenshot-bonk.png)

## How CoinGecko API is used

CoinGecko onchain data is the core of the product — every number on screen comes from it:

- `GET /onchain/networks/solana/tokens/{mint}?include=top_pools` — token price, total reserve
  (liquidity), 24h volume, FDV, market cap, top pools (age, price change, buy/sell flow).
- `GET /onchain/networks/solana/tokens/{mint}/pools?include=dex&page=1` — extended pool
  list (20 per page) behind the top-10 pools breakdown and liquidity bars.
- `GET /onchain/networks/solana/trending_pools?include=base_token` — trending ticker + rail.
- `GET /onchain/search/pools?query={name}&network=solana&include=base_token` — search by
  name/symbol with token logos; results are ranked exact-symbol + CoinGecko-listed first.
- `GET /onchain/networks/solana/pools/{pool}/ohlcv/{minute|hour|day}?aggregate=N&limit=M&currency=usd&token=base|quote`
  — top-pool OHLCV behind the price chart (1H = 60×1m, 24H = 24×1h, 7D = 42×4h,
  30D = 30×1d; all four shapes verified against the live proxy).

### Architecture: Frontend + Backend + Blockchain

```
┌─ Frontend ──────────────┐   ┌─ Backend ───────────────────────┐   ┌─ Data / Blockchain ──────────────┐
│ index.html              │   │ api/onchain.js                  │   │ CoinGecko onchain API (solana)   │
│ search, risk dashboard, │──▶│ Vercel serverless proxy:        │──▶│ tokens · pools · trending ·      │
│ gauge/radar/charts,     │   │ key from env vars, Solana-only  │   │ search · pool OHLCV              │
│                         │   │ endpoint allowlist, CDN cache   │   │                                  │
│ Phantom connect         │   └─────────────────────────────────┘   │ Solana mainnet RPC (read-only)   │
│ (read-only, no signing) │────────────────────────────────────────▶│ getBalance · getAccountInfo ·    │
└─────────────────────────┘                                         │ getTokenAccountsByOwner          │
                                                                    └──────────────────────────────────┘
```

- **Frontend** (`index.html`, zero dependencies): terminal-style dashboard — sticky app shell
  with live trending ticker, search-by-name with logo dropdown, animated risk gauge,
  5-factor radar chart, OHLCV price chart (area/line/candles × 1H/24H/7D/30D),
  buy/sell donut, liquidity bars, sizing sliders,
  compare, watchlist, wallet portfolio with allocation bars. Solana gradient
  (#9945FF → #14F195) identity with CoinGecko green (#8DC63F) reserved for data attribution.
- **Backend** (`api/onchain.js`, dependency-free Node serverless function): holds the
  CoinGecko key server-side, allowlists five Solana endpoint shapes (token lookup, token
  pool list, trending pools, pool OHLCV, name search pinned to Solana) with bounded query params, rejects everything else with `400`, and adds
  a short CDN cache. **The API key never reaches the browser, the repo, or any response.**
- **Blockchain** (Solana): Phantom wallet connect (connect only — the app never requests a
  transaction or message signature) or paste-any-address, read via public Solana mainnet RPC;
  plus CoinGecko's `solana` onchain network for DEX pool data.

- The proxy reads `COINGECKO_API_KEY` and `COINGECKO_API_MODE` (`pro` default, or `demo`)
  from environment variables. Pro/Analyst keys go to `pro-api.coingecko.com` with
  `x-cg-pro-api-key`; Demo keys to `api.coingecko.com` with `x-cg-demo-api-key`.
- The proxy only forwards the five allowlisted Solana endpoint shapes above, with a small
  set of validated, bounded query params, and rejects everything else with `400`.
  Successful responses carry a short CDN cache (`s-maxage=30, stale-while-revalidate=60`);
  upstream error statuses (401/429/…) pass through.
- **Bring your own key (optional, works on the deployed site too):** if a visitor saves their
  own CoinGecko key in **API key settings**, requests go browser-direct to CoinGecko on their
  quota (source label: `CoinGecko API (your key)`). The key lives only in that browser's
  localStorage, is sent only to CoinGecko in a header, and never touches our server. If it
  fails (401/403/429/network), the app notes it in settings, falls back to the server proxy,
  and does not retry the direct path again that session. Clearing the key returns to the proxy.
- If no server key is configured, the proxy returns `501 { "error": "no_key" }` and the frontend
  falls back to GeckoTerminal's public API — CoinGecko's onchain DEX data source, same
  response schema — so the demo works for anyone, key or not, including as a plain static file.

Attribution ("Data by CoinGecko API", linked to coingecko.com) is shown close to the data —
under the scan result, trending board and compare table — and in the footer, per the
CoinGecko attribution guide / Long Tail Builder Kit. No endorsement is implied.

## How Solana is used

The product is Solana-native, in two ways:

1. **Onchain market data**: it analyzes Solana SPL token mints against live Solana DEX pools
   (Raydium, Orca, Meteora, Pump.fun, …) via the `solana` network in CoinGecko's onchain API.
   Mint addresses are validated as base58 Solana addresses before scanning.
2. **Wallet connect (read-only)**: connect Phantom via the injected provider
   (`window.phantom.solana` / `window.solana`) — connect only, the app **never** requests
   signing a transaction or a message — or paste any wallet address. SOL balance
   (`getBalance`) and SPL token holdings (`getTokenAccountsByOwner` with the SPL Token
   program, `jsonParsed`) are read from public Solana mainnet RPC
   (`api.mainnet-beta.solana.com`, no key). The top 5 non-zero holdings are auto-scanned
   sequentially through the same CoinGecko-backed risk model (results cached per mint).
   Limits: Token-2022 holdings are not included, allocation bars price the top 5 holdings
   via CoinGecko (unpriced holdings show as such), and the public RPC is rate-limited — the UI surfaces that error clearly instead
   of failing silently.
3. **Mint authority & holders**: every scan also reads the mint account itself via
   `getAccountInfo` (mint/freeze authority, decimals, supply) and attempts
   `getTokenLargestAccounts` for top-holder concentration (BigInt share-of-supply math).
   Token-2022 mints or RPC rate limits degrade to a clearly-labeled "unavailable" state —
   the scan never breaks. These facts are displayed next to the score, not folded into it.

## Run it

No build step, no dependencies: `index.html` plus one serverless function (`api/onchain.js`).

```bash
# Full stack locally (frontend + proxy), with your key in .env.local:
cp .env.example .env.local   # then fill in COINGECKO_API_KEY
npx vercel dev

# Or frontend only — the proxy call fails over to the public fallback:
npx serve .
# or just open index.html in a browser
```

Optional anywhere: click **API key settings** and paste your own CoinGecko key to run on your
own quota browser-direct (stored only in your browser's localStorage, never sent anywhere
except CoinGecko). Without one, the deployed site's server proxy serves you.

## Deploy (Vercel)

1. Push this folder to a public GitHub repo (`.env*` real files are gitignored; only
   `.env.example` with empty values is committed — never commit a real key).
2. In Vercel, **Add New → Project** and import the repo. Framework preset: **Other**;
   no build command or output directory needed — Vercel serves `index.html` statically and
   turns `api/onchain.js` into a serverless function automatically.
3. In **Settings → Environment Variables**, add:
   - `COINGECKO_API_KEY` = your CoinGecko key (Analyst/Pro or Demo)
   - `COINGECKO_API_MODE` = `pro` (Analyst/Pro) or `demo`
4. Deploy. Open the site: the status line under a scan should read
   `Source: CoinGecko API (server proxy)`, confirming the key is being used server-side.

Any static-only host (GitHub Pages, Netlify static, …) also works without the proxy — the app
then runs on the browser-key / GeckoTerminal public fallback — but Vercel with the proxy is
the recommended deployment so the Analyst key powers the demo without being exposed.

## Disclaimer

Risk scores are a transparent heuristic over public onchain data, not financial advice.
Always verify the mint address before trading.
