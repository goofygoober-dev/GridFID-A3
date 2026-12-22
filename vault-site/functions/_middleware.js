// Runs on every request (page and API). Cloudflare Access with Google sign-in sits in front of
// the whole site; this checks Access's signed token again, so a request that skips Access
// (for example via the *.pages.dev preview address) still gets nothing.

let certCache = { at: 0, keys: [] };

function b64urlToBytes(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}
const decodeJson = part => JSON.parse(new TextDecoder().decode(b64urlToBytes(part)));

async function accessKeys(team) {
  if (Date.now() - certCache.at < 10 * 60 * 1000 && certCache.keys.length) return certCache.keys;
  const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error("certs " + res.status);
  const { keys } = await res.json();
  certCache = { at: Date.now(), keys };
  return keys;
}

export async function verifyAccessJwt(token, env) {
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) throw new Error("malformed");
  const header = decodeJson(h);
  const payload = decodeJson(p);
  if (header.alg !== "RS256") throw new Error("alg");
  const jwk = (await accessKeys(env.ACCESS_TEAM_DOMAIN)).find(k => k.kid === header.kid);
  if (!jwk) throw new Error("kid");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlToBytes(s), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) throw new Error("signature");
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp && payload.exp < now) throw new Error("expired");
  if (payload.nbf && payload.nbf > now + 60) throw new Error("not yet valid");
  if (payload.iss !== `https://${env.ACCESS_TEAM_DOMAIN}`) throw new Error("issuer");
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(env.ACCESS_AUD)) throw new Error("audience");
  return payload;
}

const deny = (msg, status = 403) =>
  new Response(msg, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

export async function onRequest(ctx) {
  const { request, env } = ctx;

  // Local development only: `wrangler pages dev` with DEV_NO_AUTH=true in .dev.vars.
  const host = new URL(request.url).hostname;
  if (env.DEV_NO_AUTH === "true" && (host === "localhost" || host === "127.0.0.1")) {
    ctx.data.email = "dev@localhost";
    return ctx.next();
  }

  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD || env.ACCESS_AUD.startsWith("REPLACE") || !env.ALLOWED_EMAILS) {
    return deny("Locked: Cloudflare Access isn't configured yet. See the README.", 503);
  }
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (!token) return deny("Sign in through Cloudflare Access to open this page.", 401);

  let payload;
  try { payload = await verifyAccessJwt(token, env); }
  catch { return deny("Your sign-in couldn't be verified. Reload to sign in again.", 401); }

  const allowed = env.ALLOWED_EMAILS.split(",").map(e => e.trim().toLowerCase()).filter(Boolean);
  const email = String(payload.email || "").toLowerCase();
  if (!email || !allowed.includes(email)) return deny("This Google account doesn't have access.");

  ctx.data.email = email;
  const res = await ctx.next();
  const out = new Response(res.body, res);
  out.headers.set("cache-control", "no-store");
  out.headers.set("x-frame-options", "DENY");
  out.headers.set("referrer-policy", "no-referrer");
  out.headers.set("x-content-type-options", "nosniff");
  return out;
}
