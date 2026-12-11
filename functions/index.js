/* Cloud Function: skickar ett pling (push) till den som blev klar först, när båda spelarna är klara.
   Driftsätts med: firebase deploy --only functions  (kräver Blaze-planen). Se docs/server.md. */
const { onDocumentWritten } = require("firebase-functions/v2/firestore");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");
initializeApp();

exports.utmaningKlar = onDocumentWritten({ document: "challenges/{code}/results/{uid}", region: "europe-west1" }, async (event) => {
  const after = event.data.after.exists ? event.data.after.data() : null;
  const before = event.data.before.exists ? event.data.before.data() : null;
  if (!after || !after.done || (before && before.done)) return; // bara när en spelare just blev klar
  const db = getFirestore(), { code, uid } = event.params;
  const ref = db.doc(`challenges/${code}`), ch = (await ref.get()).data();
  if (!ch || ch.uids.length < 2) return;
  const other = ch.uids.find((u) => u !== uid);
  const otherRes = (await ref.collection("results").doc(other).get()).data();
  if (!otherRes || !otherRes.done) return; // motståndaren spelar fortfarande
  const user = (await db.doc(`users/${other}`).get()).data() || {};
  const tokens = user.fcmTokens || [];
  if (!tokens.length) return;
  const name = (ch.players.find((p) => p.uid === uid) || {}).name || "Din motspelare";
  const res = await getMessaging().sendEachForMulticast({
    tokens,
    webpush: { notification: { title: "Utmaningen är klar", body: `${name} har spelat klart. Se resultatet!`, icon: "assets/icon-192.png", tag: code },
               fcmOptions: { link: `./?utmaning=${code}` } },
    data: { challenge: code },
  });
  // Rensa ogiltiga tokens
  const bad = res.responses.map((r, i) => (!r.success ? tokens[i] : null)).filter(Boolean);
  if (bad.length) await db.doc(`users/${other}`).update({ fcmTokens: tokens.filter((t) => !bad.includes(t)) });
});
