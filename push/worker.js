// Spel – skickar notiser (Cloudflare Worker)
const APP = "https://ankan56-bot.github.io";
const HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
const enc = new TextEncoder();
const b64 = (x) => btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const EC = { name: "ECDSA", namedCurve: "P-256" };
const publicKey = (k) => b64(new Uint8Array([4, ...unb64(k.x), ...unb64(k.y)]));

async function vapid(jwk, endpoint) {
  const key = await crypto.subtle.importKey("jwk", jwk, EC, false, ["sign"]);
  const part = (o) => b64(enc.encode(JSON.stringify(o)));
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const data = part({ typ: "JWT", alg: "ES256" }) + "." + part({ aud: new URL(endpoint).origin, exp, sub: APP });
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(data));
  return "vapid t=" + data + "." + b64(sig) + ", k=" + publicKey(jwk);
}

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    const cors = { "Access-Control-Allow-Origin": APP, "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type" };
    const reply = (body, status = 200) => new Response(body, { status, headers: { ...cors, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    if (req.method === "OPTIONS") return reply(null, 204);

    if (!env.VAPID_KEY) {
      const pair = await crypto.subtle.generateKey(EC, true, ["sign"]);
      const { kty, crv, x, y, d } = await crypto.subtle.exportKey("jwk", pair.privateKey);
      return reply("Kopiera raden nedan och spara den som Secret med namnet VAPID_KEY. Visa den inte för någon.\n\n" + JSON.stringify({ kty, crv, x, y, d }));
    }
    const jwk = JSON.parse(env.VAPID_KEY);
    if (path === "/key") return reply(publicKey(jwk));
    if (path === "/send" && req.method === "POST") {
      if (req.headers.get("Origin") !== APP) return reply("nej", 403);
      let url;
      try { url = new URL((await req.json()).endpoint); } catch (e) { return reply("fel anrop", 400); }
      if (url.protocol !== "https:" || !HOSTS.test(url.hostname)) return reply("okänd mottagare", 400);
      const res = await fetch(url.href, { method: "POST", headers: { Authorization: await vapid(jwk, url.href), TTL: "900", Urgency: "high" } });
      return reply(String(res.status), res.ok ? 200 : 502);
    }
    return reply("Spel-push är igång.");
  },
};
