// Vercel serverless proxy for CoinGecko onchain data (Solana only).
//
// The CoinGecko API key lives ONLY in server-side environment variables
// (COINGECKO_API_KEY, COINGECKO_API_MODE=demo|pro) and is never sent to the
// browser, logged, or included in any response.
//
// Only five Solana endpoint shapes are allowlisted; everything else is rejected
// with 400 before any upstream call is made. When no key is configured the
// proxy returns 501 { error: "no_key" } so the frontend can fall back to
// its browser-key / GeckoTerminal public data path.

const BASE58_MINT = "[1-9A-HJ-NP-Za-km-z]{32,44}";
const TOKEN_PATH = new RegExp(`^/networks/solana/tokens/${BASE58_MINT}$`);
const TOKEN_POOLS_PATH = new RegExp(`^/networks/solana/tokens/${BASE58_MINT}/pools$`);
const TRENDING_PATH = /^\/networks\/solana\/trending_pools$/;
const OHLCV_PATH = new RegExp(`^/networks/solana/pools/${BASE58_MINT}/ohlcv/(day|hour|minute)$`);
const SEARCH_PATH = /^\/search\/pools$/;

// Validate the requested upstream path + query against the allowlist.
// Returns a normalized "pathname?query" string, or null if not allowed.
function validatePath(raw) {
  if (typeof raw !== "string" || !(raw.startsWith("/networks/solana/") || raw.startsWith("/search/pools"))) return null;
  if (/(\.\.|%2e|\\|\/\/)/i.test(raw)) return null; // no dot-segments / tricks
  let url;
  try {
    url = new URL(raw, "https://placeholder.invalid");
  } catch {
    return null;
  }
  // No credentials, fragments, or sneaky host tricks.
  if (url.username || url.password || url.hash) return null;

  const params = [...url.searchParams.entries()];
  const seen = new Set();
  for (const [name] of params) {
    if (seen.has(name)) return null; // no duplicate params
    seen.add(name);
  }
  const get = (name) => url.searchParams.get(name);

  if (TOKEN_PATH.test(url.pathname)) {
    // Only ?include=top_pools is allowed.
    if (params.length > 1) return null;
    if (params.length === 1 && !(get("include") === "top_pools")) return null;
    return url.pathname + (params.length ? "?include=top_pools" : "");
  }

  if (TOKEN_POOLS_PATH.test(url.pathname)) {
    // Extended pool list for one token (include=top_pools caps at 3).
    // Only ?include=dex|base_token|quote_token (comma list) and ?page=1..99.
    const out = new URLSearchParams();
    for (const [name, value] of params) {
      if (name === "include") {
        const parts = value.split(",");
        if (!parts.every((p) => ["dex", "base_token", "quote_token"].includes(p))) return null;
        out.set("include", parts.join(","));
      } else if (name === "page") {
        if (!/^[1-9]\d?$/.test(value)) return null;
        out.set("page", value);
      } else {
        return null;
      }
    }
    const qs = out.toString();
    return url.pathname + (qs ? `?${qs}` : "");
  }

  if (TRENDING_PATH.test(url.pathname)) {
    // Only ?include=base_token|quote_token|dex (comma list) and ?page=N.
    const out = new URLSearchParams();
    for (const [name, value] of params) {
      if (name === "include") {
        const parts = value.split(",");
        if (!parts.every((p) => ["base_token", "quote_token", "dex"].includes(p))) return null;
        out.set("include", parts.join(","));
      } else if (name === "page") {
        if (!/^[1-9]\d{0,2}$/.test(value)) return null;
        out.set("page", value);
      } else {
        return null;
      }
    }
    const qs = out.toString();
    return url.pathname + (qs ? `?${qs}` : "");
  }

  if (OHLCV_PATH.test(url.pathname)) {
    // Pool OHLCV for the price sparkline. Bounded params only:
    // aggregate (1..30), limit (1..100), currency=usd, token=base|quote.
    const out = new URLSearchParams();
    for (const [name, value] of params) {
      if (name === "aggregate") {
        if (!/^([1-9]|[12]\d|30)$/.test(value)) return null;
        out.set("aggregate", value);
      } else if (name === "limit") {
        if (!/^([1-9]\d?|100)$/.test(value)) return null;
        out.set("limit", value);
      } else if (name === "currency") {
        if (value !== "usd") return null;
        out.set("currency", value);
      } else if (name === "token") {
        if (value !== "base" && value !== "quote") return null;
        out.set("token", value);
      } else {
        return null;
      }
    }
    const qs = out.toString();
    return url.pathname + (qs ? `?${qs}` : "");
  }

  if (SEARCH_PATH.test(url.pathname)) {
    // Token search by name/symbol, pinned to Solana. Bounded query only:
    // letters/digits/space/dot/dash/underscore, 1..64 chars. network is
    // forced to solana in the output regardless of what was requested.
    const q = get("query");
    if (!q || !/^[A-Za-z0-9 ._-]{1,64}$/.test(q.trim())) return null;
    const out = new URLSearchParams();
    out.set("query", q.trim());
    out.set("network", "solana");
    for (const [name, value] of params) {
      if (name === "query" || name === "network") {
        if (name === "network" && value !== "solana") return null;
      } else if (name === "include") {
        if (value !== "base_token") return null;
        out.set("include", value);
      } else if (name === "page") {
        if (!/^[1-9]\d{0,2}$/.test(value)) return null;
        out.set("page", value);
      } else {
        return null;
      }
    }
    return url.pathname + "?" + out.toString();
  }

  return null;
}

function sendJson(res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  res.end(body);
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return sendJson(res, 400, { error: "method_not_allowed" });
  }

  // Vercel parses req.query; fall back to parsing req.url (plain Node).
  let rawPath = req.query && req.query.path;
  if (rawPath === undefined && req.url) {
    try {
      rawPath = new URL(req.url, "https://placeholder.invalid").searchParams.get("path");
    } catch {
      rawPath = null;
    }
  }

  const upstreamPath = validatePath(rawPath);
  if (!upstreamPath) {
    return sendJson(res, 400, { error: "path_not_allowed" });
  }

  const key = process.env.COINGECKO_API_KEY;
  if (!key) {
    // Frontend treats 501 as "no server key" and falls back gracefully.
    return sendJson(res, 501, { error: "no_key" });
  }

  const mode = (process.env.COINGECKO_API_MODE || "pro").toLowerCase();
  const isDemo = mode === "demo";
  const base = isDemo
    ? "https://api.coingecko.com/api/v3/onchain"
    : "https://pro-api.coingecko.com/api/v3/onchain";
  const headers = {
    Accept: "application/json",
    [isDemo ? "x-cg-demo-api-key" : "x-cg-pro-api-key"]: key,
  };

  let upstream;
  try {
    upstream = await fetch(base + upstreamPath, { headers });
  } catch {
    return sendJson(res, 502, { error: "upstream_unreachable" });
  }

  const body = await upstream.text();
  res.statusCode = upstream.status; // pass upstream status through (401/429/…)
  res.setHeader("Content-Type", upstream.headers.get("content-type") || "application/json; charset=utf-8");
  if (upstream.ok) {
    res.setHeader("Cache-Control", "public, s-maxage=30, stale-while-revalidate=60");
  } else {
    res.setHeader("Cache-Control", "no-store");
  }
  res.end(body);
};

// Exported for unit tests.
module.exports.validatePath = validatePath;
