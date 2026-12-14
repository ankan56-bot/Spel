// Spel – skickar notiser och tar emot givrapporter (Cloudflare Worker)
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

/* Texterna ligger här, så att ingen kan skicka egna meddelanden – bara välja slag och namn. */
const DAY = 86400;
const KINDS = {
  invite: { ttl: 900, view: "spela", body: (n) => n + " vill spela tillsammans med dig" },
  challenge: { ttl: 2 * DAY, view: "utmana", body: (n) => n + " har utmanat dig" },
  turn: { ttl: 2 * DAY, view: "utmana", body: (n) => n + " har spelat. Nu är det din tur." },
  result: { ttl: 2 * DAY, view: "utmana", body: (n) => n + " har spelat. Se resultatet!" },
  test: { ttl: 900, view: "spela", body: () => "Notiserna fungerar." },
};

/* Kryptering för webbpush (RFC 8291, aes128gcm): bara mottagarens enhet kan läsa texten. */
const join = (...a) => new Uint8Array(a.flatMap((x) => [...new Uint8Array(x)]));
async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}
async function encrypt(text, p256dh, auth) {
  const DH = { name: "ECDH", namedCurve: "P-256" };
  const theirs = unb64(p256dh);
  const pair = await crypto.subtle.generateKey(DH, true, ["deriveBits"]);
  const mine = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const other = await crypto.subtle.importKey("raw", theirs, DH, false, []);
  const shared = await crypto.subtle.deriveBits({ name: "ECDH", public: other }, pair.privateKey, 256);
  const ikm = await hkdf(unb64(auth), shared, join(enc.encode("WebPush: info\0"), theirs, mine), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const iv = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, join(enc.encode(text), [2]));
  return join(salt, [0, 0, 16, 0], [mine.length], mine, data);
}

/* Givrapporter blir ärenden (issues) i GitHub. Nyckeln ligger bara här, som Secret med namnet GITHUB_TOKEN. */
const REPO = "ankan56-bot/Spel";
async function report(req, env, reply) {
  if (req.headers.get("Origin") !== APP) return reply("nej", 403);
  if (!env.GITHUB_TOKEN) return reply("nyckel saknas", 503);
  let data;
  try {
    const text = await req.text();
    if (text.length > 8000) return reply("för stor", 413);
    data = JSON.parse(text);
  } catch (e) { return reply("fel anrop", 400); }
  if (!data || typeof data.giv !== "string") return reply("fel anrop", 400);
  const giv = data.giv.replace(/[^A-Za-zÅÄÖåäö0-9 _.-]/g, "").slice(0, 40);
  const note = String(data.kommentar || "").replace(/`/g, "'").slice(0, 500);
  delete data.kommentar;
  // Allt som skickats in står i kodblock, så att inget i det kan pinga någon på GitHub
  const body = "Kommentar:\n```\n" + (note || "(ingen)") + "\n```\nGiven:\n```json\n" + JSON.stringify(data).replace(/`/g, "'") + "\n```\n";
  const res = await fetch("https://api.github.com/repos/" + REPO + "/issues", {
    method: "POST",
    headers: { Authorization: "Bearer " + env.GITHUB_TOKEN, Accept: "application/vnd.github+json", "User-Agent": "spel-push" },
    body: JSON.stringify({ title: "Rapport: giv " + giv, body }),
  });
  return res.ok ? reply("tack") : reply("github " + res.status, 502);
}

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    const cors = { "Access-Control-Allow-Origin": APP, "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type" };
    const reply = (body, status = 200) => new Response(body, { status, headers: { ...cors, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    if (req.method === "OPTIONS") return reply(null, 204);
    if (path === "/rapport" && req.method === "POST") return report(req, env, reply);

    if (!env.VAPID_KEY) {
      const pair = await crypto.subtle.generateKey(EC, true, ["sign"]);
      const { kty, crv, x, y, d } = await crypto.subtle.exportKey("jwk", pair.privateKey);
      return reply("Kopiera raden nedan och spara den som Secret med namnet VAPID_KEY. Visa den inte för någon.\n\n" + JSON.stringify({ kty, crv, x, y, d }));
    }
    const jwk = JSON.parse(env.VAPID_KEY);
    if (path === "/key") return reply(publicKey(jwk));
    if (path === "/send" && req.method === "POST") {
      if (req.headers.get("Origin") !== APP) return reply("nej", 403);
      let url, m;
      try { m = await req.json(); url = new URL(m.endpoint); } catch (e) { return reply("fel anrop", 400); }
      if (url.protocol !== "https:" || !HOSTS.test(url.hostname)) return reply("okänd mottagare", 400);
      const kind = KINDS[m.type] || KINDS.test;
      const headers = { Authorization: await vapid(jwk, url.href), TTL: String(kind.ttl), Urgency: "high" };
      let body;
      if (m.p256dh && m.auth) {
        const name = String(m.name || "Någon").slice(0, 20);
        const message = { body: kind.body(name), view: kind.view, tag: kind.view + ":" + name };
        try { body = await encrypt(JSON.stringify(message), m.p256dh, m.auth); } catch (e) { return reply("fel nyckel", 400); }
        headers["Content-Encoding"] = "aes128gcm";
        headers["Content-Type"] = "application/octet-stream";
      }
      const res = await fetch(url.href, { method: "POST", headers, body });
      return reply(String(res.status), res.ok ? 200 : 502);
    }
    return reply("Spel-push är igång.");
  },
};
