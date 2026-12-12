# Solana Long-Tail Risk Radar

**Not "which token will pump?" — "how much can I safely put into this token?"**

Paste any Solana token mint address and get:

1. **Risk score 0–100** with a fully transparent breakdown (liquidity depth, volume/liquidity
   churn, pool age, volatility, FDV-vs-liquidity stretch) — every component shows its inputs.
2. **Auditable red flags** derived from onchain data (thin liquidity, brand-new pool,
   wash-trading churn, paper FDV, sell-heavy flow, no CoinGecko listing).
3. **Position sizing calculator**: capital + risk % + stop distance → maximum sane position,
   hard-capped by pool liquidity (≤1% of reserve, tightened as risk rises), plus loss scenarios.
4. **Top pools breakdown** — every top pool for the token (pair, DEX, liquidity, 24h volume,
   pool age, 24h change), so liquidity concentration across DEXes is visible, plus a
   **30-day price sparkline** from the top pool's daily OHLCV closes (USD).
5. **Shareable verdict** — one click copies a plain-text summary (score, verdict, top red
   flags, max sane position, shareable `?mint=` link).
6. **Trending Solana pools** board — click any pool to scan its base token.
7. **Wallet portfolio risk (read-only)** — connect Phantom or paste any Solana wallet address:
   SOL balance and SPL holdings are read from Solana mainnet RPC and your top 5 holdings are
   auto-scanned with the same risk model. No signing is ever requested.

Built for the CoinGecko × Superteam **Long Tail** hackathon (Trading & Financial Markets track).
Live app: https://solana-long-tail-risk-radar.vercel.app

## Screenshots

**Home — trending Solana pools board (live CoinGecko onchain data)**

![Home with trending Solana pools](docs/screenshot-home.png)

**Scanning USDC — risk score 19/100 with transparent component breakdown, red flags, and position sizing**

![USDC scan result](docs/screenshot-usdc.png)

**Scanning BONK — an established memecoin scores 7/100; deep liquidity and an old top pool keep every component low**

![BONK scan result](docs/screenshot-bonk.png)

## How CoinGecko is used

CoinGecko onchain data is the core of the product — every number on screen comes from it:

- `GET /onchain/networks/solana/tokens/{mint}?include=top_pools` — token price, total reserve
  (liquidity), 24h volume, FDV, market cap, top pools (age, price change, buy/sell flow).
- `GET /onchain/networks/solana/trending_pools?include=base_token` — trending Solana pools board.
- `GET /onchain/networks/solana/pools/{pool}/ohlcv/day?aggregate=1&limit=30&currency=usd&token=base|quote`
  — top-pool daily OHLCV behind the price sparkline.

### Architecture: Frontend + Backend + Blockchain

```
┌─ Frontend ──────────────┐   ┌─ Backend ───────────────────────┐   ┌─ Data / Blockchain ──────────────┐
│ index.html              │   │ api/onchain.js                  │   │ CoinGecko onchain API (solana)   │
│ risk model, sizing,     │──▶│ Vercel serverless proxy:        │──▶│ tokens · top pools · trending ·  │
│ sparkline, wallet UI    │   │ key from env vars, Solana-only  │   │ pool OHLCV                       │
│                         │   │ endpoint allowlist, CDN cache   │   │                                  │
│ Phantom connect         │   └─────────────────────────────────┘   │ Solana mainnet RPC (read-only)   │
│ (read-only, no signing) │────────────────────────────────────────▶│ getBalance ·                     │
└─────────────────────────┘                                         │ getTokenAccountsByOwner          │
                                                                    └──────────────────────────────────┘
```

- **Frontend** (`index.html`, zero dependencies): transparent risk model, position sizing,
  top-pools table, OHLCV sparkline, copy-verdict, trending board, wallet portfolio view.
- **Backend** (`api/onchain.js`, dependency-free Node serverless function): holds the
  CoinGecko key server-side, allowlists three Solana endpoint shapes (token lookup, trending
  pools, pool OHLCV) with bounded query params, rejects everything else with `400`, and adds
  a short CDN cache. **The API key never reaches the browser, the repo, or any response.**
- **Blockchain** (Solana): Phantom wallet connect (connect only — the app never requests a
  transaction or message signature) or paste-any-address, read via public Solana mainnet RPC;
  plus CoinGecko's `solana` onchain network for DEX pool data.

- The proxy reads `COINGECKO_API_KEY` and `COINGECKO_API_MODE` (`pro` default, or `demo`)
  from environment variables. Pro/Analyst keys go to `pro-api.coingecko.com` with
  `x-cg-pro-api-key`; Demo keys to `api.coingecko.com` with `x-cg-demo-api-key`.
- The proxy only forwards the three allowlisted Solana endpoint shapes above, with a small
  set of validated, bounded query params, and rejects everything else with `400`.
  Successful responses carry a short CDN cache (`s-maxage=30, stale-while-revalidate=60`);
  upstream error statuses (401/429/…) pass through.
- If no key is configured, the proxy returns `501 { "error": "no_key" }` and the frontend
  falls back automatically: first to a browser-stored key sent straight to CoinGecko (local
  use), otherwise to GeckoTerminal's public API — CoinGecko's onchain DEX data source, same
  response schema — so the demo works for anyone, key or not, including as a plain static file.

Attribution ("Data provided by CoinGecko") is shown in the UI footer.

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
   Limits: Token-2022 holdings are not included, holding amounts are token units (not USD
   value), and the public RPC is rate-limited — the UI surfaces that error clearly instead
   of failing silently.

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

Optional for local use: click **CoinGecko API key** in the UI and paste your key (stored only
in your browser's localStorage, never sent anywhere except CoinGecko). On the deployed site
this is unnecessary — the proxy holds the key server-side.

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
