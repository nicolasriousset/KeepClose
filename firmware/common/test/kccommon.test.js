// Tests de la logique partagée — node --test firmware/common/test/
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("../kccommon.js");
const C = K.C;

const BRACELET = "11:22:33:44:55:66";
const OTHER_BRACELET = "66:55:44:33:22:11";
const TAG_A = "aa:bb:cc:dd:ee:01";
const TAG_B = "aa:bb:cc:dd:ee:02";
const TAG_C = "aa:bb:cc:dd:ee:03";
const OWN = K.crc16(BRACELET);

// RSSI donnant une distance donnée (inverse de K.distance)
const rssiAt = (d) => C.P1M - 10 * C.PATH_LOSS_N * Math.log10(d);
const tagFrame = (owner) => ({ type: C.TYPE_TAG, owner: owner || 0 });

// Bracelet avec balises déjà appairées. Périmètre N.I.C.O. de 0,5 m (seuils 0,45 / 0,55 m) sauf mention contraire
function bracelet(paired, opts) {
  const events = [];
  const b = K.createBracelet(OWN, Object.assign({ paired, perimeter: 0.5 }, opts || {}), (e, d) => events.push([e, d]));
  b.events = events;
  return b;
}
// Envoie n trames à distance constante (stabilise l'EMA), toutes les 100 ms à partir de t
function feed(b, addr, d, t, n) {
  for (let i = 0; i < (n || 1); i++) b.onTagFrame(addr, rssiAt(d), tagFrame(OWN), t + i * 100);
  return t + (n || 1) * 100;
}

// ── 2.1 Identifiant compact ──────────────────────────────────────────────────

test("CRC16-CCITT : vecteur de référence '123456789' = 0x29B1", () => {
  assert.equal(K.crc16("31:32:33:34:35:36:37:38:39"), 0x29B1);
});

test("CRC indépendant de la casse et du suffixe de type d'adresse", () => {
  assert.equal(K.crc16("AA:BB:CC:DD:EE:FF"), K.crc16("aa:bb:cc:dd:ee:ff random"));
});

// ── 2.2 Trames ───────────────────────────────────────────────────────────────

test("trame balise : aller-retour, propriétaire 0x1A2B → octets 2B 1A", () => {
  const data = K.encodeTag(0x1A2B);
  assert.deepEqual(data.slice(3), [0x2B, 0x1A]);
  assert.deepEqual(K.decode(0xFFFF, new Uint8Array(data).buffer), { type: 2, owner: 0x1A2B });
  assert.deepEqual(K.decode(0xFFFF, K.encodeTag(0)), { type: 2, owner: 0 });
});

test("trames étrangères rejetées", () => {
  assert.equal(K.decode(0x0059, K.encodeTag(1)), null);            // autre company ID
  assert.equal(K.decode(0xFFFF, [0x41, 0x42, 0x02, 0, 0]), null);    // mauvais préfixe
  assert.equal(K.decode(0xFFFF, [0x4B, 0x43, 0x07, 0, 0]), null);    // type inconnu
  assert.equal(K.decode(0xFFFF, [0x4B, 0x43, 0x02, 0]), null);       // tronquée
  assert.equal(K.decode(0xFFFF, [0x4B, 0x43, 0x01, 0, 0, 0, 0]), null); // ancienne trame bracelet : ignorée
});

test("commandes : arrêter, sonner (CRC petit-boutiste + durée), appairer", () => {
  assert.deepEqual(K.encodeStop(), [0x00]);
  assert.deepEqual(K.encodeRing(0x1A2B, 15), [0x01, 0x2B, 0x1A, 15]);
  assert.deepEqual(K.encodePair(0x1A2B), [0x02, 0x2B, 0x1A]);
});

// ── 2.3 Registre : EMA, distance, vivacité, hystérésis ───────────────────────

test("première mesure au RSSI de référence P1M → 1,0 m", () => {
  const b = bracelet([TAG_A]);
  b.onTagFrame(TAG_A, C.P1M, tagFrame(OWN), 0);
  assert.equal(b.list(0)[0].dist, 1.0);
});

test("pic isolé de +20 dB → RSSI lissé +2 dB", () => {
  const b = bracelet([TAG_A]);
  b.onTagFrame(TAG_A, -70, tagFrame(OWN), 0);
  b.onTagFrame(TAG_A, -50, tagFrame(OWN), 100);
  assert.ok(Math.abs(b.list(100)[0].ema - -68) < 1e-9);
});

test("balise non reçue depuis 6 s → hors de portée", () => {
  const b = bracelet([TAG_A]);
  feed(b, TAG_A, 0.2, 0, 30);
  assert.equal(b.status(3000), "ok");
  assert.equal(b.status(2900 + C.ALIVE_MS), "out");
});

test("hystérésis : oscillation 0,48–0,52 m reste hors de portée, retour à 0,40 m", () => {
  const b = bracelet([TAG_A]);
  let t = feed(b, TAG_A, 0.3, 0, 50);
  assert.equal(b.status(t), "ok");
  t = feed(b, TAG_A, 0.7, t, 80);
  assert.equal(b.status(t), "out");
  for (let i = 0; i < 100; i++) {
    t = feed(b, TAG_A, i % 2 ? 0.48 : 0.52, t);
    assert.equal(b.status(t), "out");
  }
  t = feed(b, TAG_A, 0.40, t, 80);
  assert.equal(b.status(t), "ok");
});

test("hystérésis propre à chaque balise", () => {
  const b = bracelet([TAG_A, TAG_B]);
  let t = feed(b, TAG_A, 0.5, 0, 50);   // A arrive à 0,5 m depuis "hors portée" → reste out
  feed(b, TAG_B, 0.3, 0, 50);
  const l = b.list(t);
  assert.equal(l.find((x) => x.addr === TAG_A).out, true);
  assert.equal(l.find((x) => x.addr === TAG_B).out, false);
});

test("périmètre par défaut : 5 m (sortie au-delà de 5,5 m, retour sous 4,5 m)", () => {
  const b = K.createBracelet(OWN, { paired: [TAG_A] });
  assert.equal(b.toJSON().perimeter, 5);
  let t = feed(b, TAG_A, 3, 0, 60);
  assert.equal(b.status(t), "ok");
  t = feed(b, TAG_A, 5.2, t, 80);
  assert.equal(b.status(t), "ok", "5,2 m : encore à portée");
  t = feed(b, TAG_A, 7, t, 80);
  assert.equal(b.status(t), "out");
  t = feed(b, TAG_A, 4.8, t, 80);
  assert.equal(b.status(t), "out", "4,8 m : hystérésis");
  t = feed(b, TAG_A, 4, t, 80);
  assert.equal(b.status(t), "ok");
});

test("périmètre réglable, persisté, valeur inconnue → défaut", () => {
  const b = bracelet([TAG_A]);
  b.setPerimeter(2);
  assert.equal(b.toJSON().perimeter, 2);
  assert.deepEqual(b.events.pop(), ["persist", b.toJSON()]);
  const b2 = K.createBracelet(OWN, JSON.parse(JSON.stringify(b.toJSON())));
  assert.equal(b2.toJSON().perimeter, 2);
  b2.setPerimeter(3);
  assert.equal(b2.toJSON().perimeter, C.PERIMETER_M);
  assert.equal(K.createBracelet(OWN, { perimeter: "x" }).toJSON().perimeter, C.PERIMETER_M);
});

test("périmètres de test 10 et 20 m acceptés", () => {
  const b = bracelet([TAG_A]);
  b.setPerimeter(10);
  assert.equal(b.toJSON().perimeter, 10);
  b.setPerimeter(20);
  assert.equal(b.toJSON().perimeter, 20);
  let t = feed(b, TAG_A, 15, 0, 80);
  assert.equal(b.status(t), "ok", "15 m dans un périmètre de 20 m");
});

test("affichage : distance hors périmètre, puis dernière estimation et ancienneté quand la balise est perdue", () => {
  const b = bracelet([TAG_A, TAG_B]);
  let t = feed(b, TAG_A, 2, 0, 80);
  let a = b.list(t).find((x) => x.addr === TAG_A);
  assert.ok(a.out && Math.abs(a.dist - 2) < 0.05, "hors du périmètre mais reçue : distance connue");
  a = b.list(t + 12000).find((x) => x.addr === TAG_A);
  assert.equal(a.dist, null, "plus reçue depuis 12 s");
  assert.ok(Math.abs(a.lastDist - 2) < 0.05);
  assert.equal(a.age, 12100);
  const never = b.list(t).find((x) => x.addr === TAG_B);
  assert.equal(never.lastDist, null, "jamais mesurée");
  assert.equal(never.age, null);
});

test("levée du snooze au retour sous périmètre × 0,9", () => {
  const b = bracelet([TAG_A], { perimeter: 2 });
  let t = feed(b, TAG_A, 1, 0, 60);
  t = feed(b, TAG_A, 4, t, 80);
  b.tick(t);
  assert.equal(b.action(t), "snoozed");
  t = feed(b, TAG_A, 1.9, t, 80);
  b.tick(t);
  assert.equal(b.list(t)[0].snoozed, true, "1,9 m : toujours en sourdine");
  t = feed(b, TAG_A, 1.5, t, 80);
  b.tick(t);
  assert.equal(b.list(t)[0].snoozed, false);
});

// ── 2.4 Appairage ────────────────────────────────────────────────────────────

// Tient la balise au contact de t0 à t1 (trames toutes les 100 ms)
function contact(b, addr, t0, t1) {
  for (let t = t0; t <= t1; t += 100) b.onTagFrame(addr, -30, tagFrame(0), t);
}
const count = (b, ev) => b.events.filter(([e]) => e === ev).length;

test("contact maintenu 3 s → demande d'appairage, appairée seulement après accord de la balise", () => {
  const b = bracelet([]);
  contact(b, TAG_A, 0, 3000);
  assert.deepEqual(b.events, [["pairRequest", TAG_A]]);
  assert.equal(b.isPaired(TAG_A), false);
  b.confirmPair(TAG_A);
  assert.equal(b.isPaired(TAG_A), true);
  assert.equal(count(b, "paired"), 1);
  assert.deepEqual(b.events.filter(([e]) => e === "persist").pop()[1].paired, [TAG_A]);
});

test("balise tout juste appairée : déjà mesurée, donc aucune alerte parasite", () => {
  const b = bracelet([]);
  contact(b, TAG_A, 0, 3000);
  b.confirmPair(TAG_A);
  assert.deepEqual(b.tick(3000), { ringTarget: null, vibrate: false });
  assert.equal(b.status(3000), "ok");
});

test("une seule demande d'appairage tant que la balise n'a pas répondu", () => {
  const b = bracelet([]);
  contact(b, TAG_A, 0, 9000);
  b.tick(9000);
  assert.equal(count(b, "pairRequest"), 1);
});

test("contact rompu à 2 s → délai remis à zéro", () => {
  const b = bracelet([]);
  contact(b, TAG_A, 0, 2000);
  b.onTagFrame(TAG_A, -60, tagFrame(0), 2100);
  contact(b, TAG_A, 2200, 5000);
  assert.equal(count(b, "pairRequest"), 0);
  b.onTagFrame(TAG_A, -30, tagFrame(0), 5200);
  assert.equal(count(b, "pairRequest"), 1);
});

test("balise qui n'accepte pas → pas appairée, nouvelle tentative après 3 s de contact de plus", () => {
  const b = bracelet([]);
  contact(b, TAG_A, 0, 3000);
  b.pairFailed(TAG_A);
  assert.equal(b.isPaired(TAG_A), false);
  assert.equal(count(b, "paired"), 0);
  contact(b, TAG_A, 3100, 6000);
  assert.equal(count(b, "pairRequest"), 1);   // 2,9 s : pas encore
  b.onTagFrame(TAG_A, -30, tagFrame(0), 6100);
  assert.equal(count(b, "pairRequest"), 2);
});

test("état persistant rechargé : balise toujours appairée", () => {
  const b1 = bracelet([TAG_A], { mode: "trail", snoozed: [], reached: [TAG_A] });
  const b2 = K.createBracelet(OWN, JSON.parse(JSON.stringify(b1.toJSON())));
  assert.equal(b2.isPaired(TAG_A), true);
  assert.equal(b2.state.mode, "trail");
  assert.equal(b2.state.reached[TAG_A], true);
});

test("désappairage automatique quand la balise publie un autre bracelet", () => {
  const b = bracelet([TAG_A]);
  feed(b, TAG_A, 2, 0, 10);
  b.onTagFrame(TAG_A, -70, tagFrame(K.crc16(OTHER_BRACELET)), 2000);
  assert.equal(b.isPaired(TAG_A), false);
  assert.ok(b.events.some(([e]) => e === "unpaired"));
  assert.deepEqual(b.tick(2000), { ringTarget: null, vibrate: false });
});

test("oublier les balises", () => {
  const b = bracelet([TAG_A, TAG_B]);
  b.forget();
  assert.equal(b.status(0), "none");
  assert.deepEqual(b.tick(0), { ringTarget: null, vibrate: false });
});

// ── 2.5 N.I.C.O. ─────────────────────────────────────────────────────────────

test("canne hors périmètre → vibration", () => {
  const b = bracelet([TAG_A]);
  const t = feed(b, TAG_A, 2, 0, 30);
  assert.deepEqual(b.tick(t), { ringTarget: null, vibrate: true });
});

test("action pendant l'alerte → snooze, la vibration s'arrête", () => {
  const b = bracelet([TAG_A]);
  const t = feed(b, TAG_A, 2, 0, 30);
  assert.equal(b.action(t), "snoozed");
  assert.equal(b.tick(t).vibrate, false);
});

test("snooze levé au retour (≤ NEAR), nouvelle alerte si la balise repart", () => {
  const b = bracelet([TAG_A]);
  let t = feed(b, TAG_A, 2, 0, 30);
  b.action(t);
  t = feed(b, TAG_A, 0.3, t, 80);
  b.tick(t);
  assert.equal(b.state.snoozed[TAG_A], undefined);
  t = feed(b, TAG_A, 1, t, 80);
  assert.equal(b.tick(t).vibrate, true);
});

test("action sans alerte → la plus proche est la cible ; 10 s comptées depuis le démarrage réel", () => {
  const b = bracelet([TAG_A, TAG_B]);
  let t = feed(b, TAG_A, 0.3, 0, 30);
  feed(b, TAG_B, 0.2, 0, 30);
  assert.equal(b.action(t), "ring");
  assert.equal(b.tick(t).ringTarget, TAG_B);
  assert.equal(b.list(t).find((x) => x.addr === TAG_B).ringing, false);  // connexion en cours
  assert.equal(b.tick(t + 4000).ringTarget, TAG_B);                      // pas de décompte avant le démarrage
  b.ringStarted(TAG_B, t + 4000);
  assert.equal(b.list(t + 4000).find((x) => x.addr === TAG_B).ringing, true);
  assert.equal(b.tick(t + 4000 + C.RING_MS - 1).ringTarget, TAG_B);
  assert.equal(b.tick(t + 4000 + C.RING_MS).ringTarget, null);
  assert.equal(b.list(t + 4000 + C.RING_MS).find((x) => x.addr === TAG_B).ringing, false);
});

test("action pendant la sonnerie → annulation prioritaire sur le snooze", () => {
  const b = bracelet([TAG_A]);
  let t = feed(b, TAG_A, 0.3, 0, 30);
  b.action(t);
  b.ringStarted(TAG_A, t);
  t = feed(b, TAG_A, 2, t, 30);           // la balise s'éloigne pendant la sonnerie
  assert.equal(b.action(t), "ringCancelled");
  assert.deepEqual(b.tick(t), { ringTarget: null, vibrate: true });  // l'alerte n'a pas été snoozée
});

test("annulation possible pendant la connexion, avant que la balise sonne", () => {
  const b = bracelet([TAG_A]);
  const t = feed(b, TAG_A, 0.3, 0, 30);
  b.action(t);
  assert.equal(b.action(t), "ringCancelled");
  assert.equal(b.tick(t).ringTarget, null);
});

test("balise injoignable → sonnerie abandonnée et retour d'échec", () => {
  const b = bracelet([TAG_A]);
  assert.equal(b.action(0), "snoozed");   // jamais vue → hors de portée → alerte → snooze
  assert.equal(b.action(0), "ring");      // seule balise connue, même non vivante
  assert.equal(b.tick(0).ringTarget, TAG_A);
  b.ringFailed(TAG_A);
  assert.equal(count(b, "ringFailed"), 1);
  assert.equal(b.tick(0).ringTarget, null);
  assert.equal(b.nextAction(0), "ring");
});

test("connexion perdue pendant une sonnerie établie → fin silencieuse", () => {
  const b = bracelet([TAG_A]);
  const t = feed(b, TAG_A, 0.3, 0, 30);
  b.action(t);
  b.ringStarted(TAG_A, t);
  b.ringFailed(TAG_A);
  assert.equal(count(b, "ringFailed"), 0);
  assert.equal(b.tick(t).ringTarget, null);
});

test("nextAction annonce l'action sans l'exécuter, y compris après un snooze", () => {
  const b = bracelet([TAG_A]);
  const t = feed(b, TAG_A, 2, 0, 30);
  assert.equal(b.nextAction(t), "snoozed");
  assert.equal(b.nextAction(t), "snoozed");   // aucun effet de bord
  b.action(t);
  assert.equal(b.nextAction(t), "ring");      // alerte déjà en sourdine → la prochaine action sonne
  b.action(t);
  assert.equal(b.nextAction(t), "ringCancelled");
});

test("action sans balise appairée → noBeacon", () => {
  assert.equal(bracelet([]).action(0), "noBeacon");
});

test("désactivé → aucune sonnerie, aucune alerte, sonnerie en cours abandonnée", () => {
  const b = bracelet([TAG_A]);
  const t = feed(b, TAG_A, 0.3, 0, 30);
  b.action(t);
  b.setEnabled(false);
  assert.deepEqual(b.tick(t), { ringTarget: null, vibrate: false });
  assert.equal(b.action(t), "disabled");
});

// ── 2.6 Ti Poucet ────────────────────────────────────────────────────────────

function trail() {
  const b = bracelet([TAG_A, TAG_B, TAG_C], { mode: "trail" });
  feed(b, TAG_A, 3, 0, 30);
  feed(b, TAG_B, 6, 0, 30);
  feed(b, TAG_C, 9, 0, 30);
  return b;
}

test("Ti Poucet : la plus proche non atteinte sonne, aucune alerte ni vibration", () => {
  const b = trail();
  const r = b.tick(3000);
  assert.deepEqual(r, { ringTarget: TAG_A, vibrate: false });
});

test("Ti Poucet : balise atteinte (< 1 m) → la suivante sonne immédiatement", () => {
  const b = trail();
  const t = feed(b, TAG_A, 0.8, 3000, 80);
  feed(b, TAG_B, 6, t - 1000, 10);
  feed(b, TAG_C, 9, t - 1000, 10);
  assert.equal(b.tick(t).ringTarget, TAG_B);
  assert.ok(b.events.some(([e, d]) => e === "reached" && d === TAG_A));
});

test("Ti Poucet : fin de trajet signalée une seule fois, puis plus de sonnerie", () => {
  const b = trail();
  let t = 3000;
  for (const tag of [TAG_A, TAG_B, TAG_C]) { t = feed(b, tag, 0.5, t, 120); b.tick(t); }
  feed(b, TAG_A, 0.5, t - 1000, 10); feed(b, TAG_B, 0.5, t - 1000, 10);
  assert.equal(b.tick(t).ringTarget, null);
  b.tick(t + 100);
  assert.equal(b.events.filter(([e]) => e === "tripEnd").length, 1);
});

test("Ti Poucet : nouveau trajet → toutes redeviennent candidates", () => {
  const b = trail();
  const t = feed(b, TAG_A, 0.5, 3000, 120);
  b.tick(t);
  feed(b, TAG_A, 3, t, 200);
  b.newTrip();
  feed(b, TAG_A, 3, t + 19000, 10);
  assert.equal(b.tick(t + 20000).ringTarget, TAG_A);
});

test("Ti Poucet : pause / reprise par l'action", () => {
  const b = trail();
  assert.equal(b.action(3000), "paused");
  assert.equal(b.tick(3000).ringTarget, null);
  assert.equal(b.action(3000), "resumed");
  assert.equal(b.tick(3000).ringTarget, TAG_A);
});

test("Ti Poucet : connexion perdue → la cible reste visée (l'appelant réessaie), sans retour d'échec", () => {
  const b = trail();
  b.tick(3000);
  b.ringStarted(TAG_A, 3000);
  assert.equal(b.list(3000).find((x) => x.addr === TAG_A).ringing, true);
  b.ringFailed(TAG_A);
  assert.equal(b.list(3000).find((x) => x.addr === TAG_A).ringing, false);
  assert.equal(b.tick(3000).ringTarget, TAG_A);
  assert.equal(count(b, "ringFailed"), 0);
});

test("Ti Poucet : la sonnerie établie ne dure pas 10 s, elle suit la cible", () => {
  const b = trail();
  b.tick(3000);
  b.ringStarted(TAG_A, 3000);
  feed(b, TAG_A, 3, 3000 + C.RING_MS, 10);
  assert.equal(b.tick(4000 + C.RING_MS).ringTarget, TAG_A);
});

test("changement de mode → atteintes effacées, alerte vibrante coupée en Ti Poucet", () => {
  const b = bracelet([TAG_A]);
  const t = feed(b, TAG_A, 2, 0, 30);
  b.setMode("trail");
  assert.equal(b.tick(t).vibrate, false);
  assert.equal(b.toJSON().mode, "trail");
});

// ── 2.7 Balise ───────────────────────────────────────────────────────────────

const CONTACT = C.TAG_PAIRING_RSSI + 5, FAR = C.TAG_PAIRING_RSSI - 20;
const OTHER = K.crc16(OTHER_BRACELET);

function tag(owner) {
  const ev = [];
  const t = K.createTag(owner, (e, d) => ev.push([e, d]));
  t.events = ev;
  return t;
}

test("balise neuve : bleue ; appairage au contact → adoptée et verte", () => {
  const t = tag(0);
  assert.equal(t.color(), "blue");
  assert.equal(t.onCommand(K.encodePair(OWN), CONTACT, 0), "ok");
  assert.deepEqual(t.events, [["adopted", OWN]]);
  assert.equal(t.color(), "green");
});

test("changement de propriétaire au contact d'un autre bracelet", () => {
  const t = tag(OWN);
  assert.equal(t.onCommand(K.encodePair(OTHER), CONTACT, 0), "ok");
  assert.equal(t.state.owner, OTHER);
});

test("tentative d'appairage à distance, ou sans mesure de signal → refusée", () => {
  const t = tag(OWN);
  assert.equal(t.onCommand(K.encodePair(OTHER), FAR, 0), "refused");
  assert.equal(t.onCommand(K.encodePair(OTHER), null, 0), "refused");
  assert.equal(t.onCommand(K.encodePair(0), CONTACT, 0), "refused");
  assert.equal(t.state.owner, OWN);
  assert.deepEqual(t.events, []);
});

test("balise désignée par son propriétaire → sonne pendant la durée demandée", () => {
  const t = tag(OWN);
  assert.equal(t.onCommand(K.encodeRing(OWN, 10), FAR, 1000), "ok");
  assert.equal(t.isRinging(1000), true);
  assert.equal(t.isRinging(10999), true);
  assert.equal(t.isRinging(11000), false);
});

test("ordre d'un autre bracelet, ou balise non appairée → ne sonne pas", () => {
  const t = tag(OWN);
  assert.equal(t.onCommand(K.encodeRing(OTHER, 10), CONTACT, 0), "refused");
  assert.equal(t.isRinging(0), false);
  assert.equal(tag(0).onCommand(K.encodeRing(0, 10), CONTACT, 0), "refused");
});

test("durée bornée à 30 s ; renouvellement ; commande d'arrêt", () => {
  const t = tag(OWN);
  t.onCommand(K.encodeRing(OWN, 200), FAR, 0);
  assert.equal(t.isRinging(C.RING_MAX_S * 1000 - 1), true);
  assert.equal(t.isRinging(C.RING_MAX_S * 1000), false);
  t.onCommand(K.encodeRing(OWN, 15), FAR, 0);
  t.onCommand(K.encodeRing(OWN, 15), FAR, 10000);     // renouvelée avant expiration
  assert.equal(t.isRinging(20000), true);
  assert.equal(t.onCommand(K.encodeStop(), FAR, 20000), "ok");
  assert.equal(t.isRinging(20000), false);
});

test("fin de connexion → silence", () => {
  const t = tag(OWN);
  t.onCommand(K.encodeRing(OWN, 15), FAR, 0);
  t.onDisconnect();
  assert.equal(t.isRinging(100), false);
});

test("acquittement : silence jusqu'à la fin de la connexion, même si la commande est renouvelée", () => {
  const t = tag(OWN);
  t.onCommand(K.encodeRing(OWN, 15), FAR, 0);
  assert.equal(t.button(0), "acked");
  t.onCommand(K.encodeRing(OWN, 15), FAR, 5000);
  assert.equal(t.isRinging(5000), false);
  t.onDisconnect();
  t.onCommand(K.encodeRing(OWN, 15), FAR, 9000);      // nouvelle connexion
  assert.equal(t.isRinging(9000), true);
});

test("commandes malformées → refusées", () => {
  const t = tag(OWN);
  assert.equal(t.onCommand([], CONTACT, 0), "refused");
  assert.equal(t.onCommand([0x01, 0x2B], CONTACT, 0), "refused");
  assert.equal(t.onCommand([0x01, OWN & 255, OWN >> 8], CONTACT, 0), "refused");  // durée absente
  assert.equal(t.onCommand([0x7F, 0, 0, 0], CONTACT, 0), "refused");
});

test("bouton hors sonnerie → flash d'état", () => {
  assert.equal(tag(OWN).button(0), "flash");
});

test("motif bip-bip 100/100/100/700 ms", () => {
  const on = [];
  for (let ms = 0; ms < 1000; ms += 50) if (K.beepOn(5000 + ms)) on.push(ms);
  assert.deepEqual(on, [0, 50, 200, 250]);
});

test("pile faible sous 15 %", () => {
  assert.equal(K.isLowBattery(14), true);
  assert.equal(K.isLowBattery(15), false);
  assert.equal(K.isLowBattery(-1), false);
});
