# Solana Long-Tail Risk Radar

**Not "which token will pump?" — "how much can I safely put into this token?"**

Paste any Solana token mint address and get:

1. **Risk score 0–100** with a fully transparent breakdown (liquidity depth, volume/liquidity
   churn, pool age, volatility, FDV-vs-liquidity stretch) — every component shows its inputs.
2. **Auditable red flags** derived from onchain data (thin liquidity, brand-new pool,
   wash-trading churn, paper FDV, sell-heavy flow, no CoinGecko listing).
3. **Position sizing calculator**: capital + risk % + stop distance → maximum sane position,
   hard-capped by pool liquidity (≤1% of reserve, tightened as risk rises), plus loss scenarios.
4. **Trending Solana pools** board — click any pool to scan its base token.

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

### Architecture: key stays server-side

```
Browser (index.html) ──▶ /api/onchain?path=… (Vercel serverless proxy)
                              │  adds x-cg-pro-api-key from env vars,
                              │  allowlists Solana endpoints only
                              ▼
                         pro-api.coingecko.com/api/v3/onchain/…
```

- `api/onchain.js` is a dependency-free Node serverless function. It reads
  `COINGECKO_API_KEY` and `COINGECKO_API_MODE` (`pro` default, or `demo`) from environment
  variables, so **the API key never reaches the browser, the repo, or any response**.
  Pro/Analyst keys go to `pro-api.coingecko.com` with `x-cg-pro-api-key`; Demo keys to
  `api.coingecko.com` with `x-cg-demo-api-key`.
- The proxy only forwards two allowlisted Solana endpoints (token lookup and trending pools,
  with a small set of validated query params) and rejects everything else with `400`.
  Successful responses carry a short CDN cache (`s-maxage=30, stale-while-revalidate=60`);
  upstream error statuses (401/429/…) pass through.
- If no key is configured, the proxy returns `501 { "error": "no_key" }` and the frontend
  falls back automatically: first to a browser-stored key sent straight to CoinGecko (local
  use), otherwise to GeckoTerminal's public API — CoinGecko's onchain DEX data source, same
  response schema — so the demo works for anyone, key or not, including as a plain static file.

Attribution ("Data provided by CoinGecko") is shown in the UI footer.

## How Solana is used

The product is Solana-native: it analyzes Solana SPL token mints against live Solana DEX pools
(Raydium, Orca, Meteora, Pump.fun, …) via the `solana` network in CoinGecko's onchain API.
Mint addresses are validated as base58 Solana addresses before scanning.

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
