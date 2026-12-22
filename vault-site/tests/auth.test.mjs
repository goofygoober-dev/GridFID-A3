// Checks the Access token check with a locally generated key: valid token passes, tampered/wrong-aud/expired fail,
// and the middleware rejects an allowed-looking token for an email that isn't on the list.
import test from "node:test";
import assert from "node:assert/strict";
import { verifyAccessJwt, onRequest } from "../functions/_middleware.js";

const env = { ACCESS_TEAM_DOMAIN: "team.cloudflareaccess.com", ACCESS_AUD: "aud123", ALLOWED_EMAILS: "me@example.com" };
const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1,0,1]), hash: "SHA-256" }, true, ["sign","verify"]);
const jwk = { ...(await crypto.subtle.exportKey("jwk", publicKey)), kid: "k1" };
globalThis.fetch = async () => new Response(JSON.stringify({ keys: [jwk] }));
const b64 = o => Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
async function sign(payload) {
  const h = b64({ alg: "RS256", kid: "k1" }), p = b64(payload);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, new TextEncoder().encode(`${h}.${p}`));
  return `${h}.${p}.${Buffer.from(sig).toString("base64url")}`;
}
const now = Math.floor(Date.now() / 1000);
const good = { iss: "https://team.cloudflareaccess.com", aud: ["aud123"], email: "me@example.com", exp: now + 600 };

test("valid token verifies", async () => assert.equal((await verifyAccessJwt(await sign(good), env)).email, "me@example.com"));
test("wrong audience fails", async () => assert.rejects(verifyAccessJwt(await sign({ ...good, aud: ["other"] }), env)));
test("expired fails", async () => assert.rejects(verifyAccessJwt(await sign({ ...good, exp: now - 10 }), env)));
test("wrong issuer fails", async () => assert.rejects(verifyAccessJwt(await sign({ ...good, iss: "https://evil.cloudflareaccess.com" }), env)));
test("tampered payload fails", async () => {
  const [h, , s] = (await sign(good)).split(".");
  await assert.rejects(verifyAccessJwt(`${h}.${b64({ ...good, email: "x@y.z" })}.${s}`, env));
});
const run = async (token, extraEnv = {}) => onRequest({ request: new Request("https://vault.example.com/api/docs/ideas", { headers: token ? { "Cf-Access-Jwt-Assertion": token } : {} }), env: { ...env, ...extraEnv }, data: {}, next: async () => new Response("ok") });
test("middleware allows listed email", async () => assert.equal((await run(await sign(good))).status, 200));
test("middleware blocks unlisted email", async () => assert.equal((await run(await sign({ ...good, email: "stranger@gmail.com" }))).status, 403));
test("middleware blocks missing token", async () => assert.equal((await run(null)).status, 401));
test("DEV_NO_AUTH ignored off localhost", async () => assert.equal((await run(null, { DEV_NO_AUTH: "true" })).status, 401));
