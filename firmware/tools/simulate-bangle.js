#!/usr/bin/env node
/*
 * Simulation du code boot + module de liaison + widget Bangle.js 2 sous Node, avec des API Espruino
 * factices. Les connexions BLE aboutissent à de fausses balises animées par la VRAIE machine d'état
 * de la balise (kccommon.createTag) : la chaîne montre ↔ balise est testée de bout en bout.
 * Ne remplace pas les tests sur montre : vérifie le câblage (erreurs d'exécution, connexions,
 * vibrations, persistance) sur des scénarios N.I.C.O. et Ti Poucet.
 *
 *   node firmware/tools/simulate-bangle.js
 */
const vm = require("vm"), fs = require("fs"), path = require("path"), assert = require("assert/strict");
const DIR = path.resolve(__dirname, "../bangle/keepclose");
const K = require("../common/kccommon.js");
const C = K.C;

let timers = [], now = 0, buzz = [], btn = null, advCalls = 0, scanCb = null, store = {};
const g = new Proxy({}, { get: (t, k) => (k === "theme" ? {} : () => g) });
const sim = {
  setInterval: (f, ms) => timers.push({ f, ms, next: now + ms }),
  setTimeout: (f, ms) => timers.push({ f, ms, next: now + ms, once: 1 }),
  clear: (i) => { if (i === undefined) throw new Error("clear(undefined) efface tous les timers sous Espruino"); if (timers[i - 1]) timers[i - 1].dead = 1; }
};

// ── Fausses balises ──────────────────────────────────────────────────────────
const CONTACT = C.TAG_PAIRING_RSSI + 5, FAR = C.TAG_PAIRING_RSSI - 25;
const tags = {};
// ref : puissance de référence publiée par la balise (undefined : balise d'avant, sans cet octet)
function addTag(addr, ref) {
  return (tags[addr] = { addr, ref, tag: K.createTag(0), rssi: FAR, reachable: true, gatt: null, writes: [], connects: 0 });
}
// Perte de liaison vue des deux côtés
function drop(t) {
  if (!t.gatt || !t.gatt.connected) return;
  t.gatt.connected = false;
  t.tag.onDisconnect();
  if (t.gatt.onDisc) t.gatt.onDisc();
}
function connect(addr) {
  const t = tags[addr];
  // Balise injoignable : la tentative n'échoue qu'au bout de 30 s (le module de liaison abandonne à 8 s)
  if (!t || !t.reachable) return new Promise((res, rej) => sim.setTimeout(() => rej("timeout"), 30000));
  t.connects++;
  const gatt = t.gatt = {
    connected: true,
    device: { on: (e, f) => { gatt.onDisc = f; } },
    disconnect: () => drop(t),
    getPrimaryService: (uuid) => {
      assert.equal(uuid, C.SERVICE_UUID);
      return Promise.resolve({
        getCharacteristic: (u) => Promise.resolve(u === C.CMD_UUID ? {
          writeValue: (bytes) => {
            if (!gatt.connected) return Promise.reject("déconnecté");
            t.last = t.tag.onCommand(bytes, t.rssi, now);
            t.writes.push(bytes[0]);
            return Promise.resolve();
          }
        } : { readValue: () => Promise.resolve({ getUint8: () => (t.last === "ok" ? C.RESULT_OK : C.RESULT_REFUSED) }) })
      });
    }
  };
  return Promise.resolve(gatt);
}

// ── Environnement Espruino factice ───────────────────────────────────────────
const ctx = {
  console, Promise,
  Date: { now: () => now },
  NRF: { getAddress: () => "11:22:33:44:55:66 random", setAdvertising: () => { advCalls++; }, setScan: (cb) => { scanCb = cb; }, connect },
  Bangle: { buzz: (ms) => { buzz.push(ms); return Promise.resolve(); }, on: (e, f) => { ctx["_" + e] = f; } },
  E: { on: () => {} },
  require: (m) => (m === "kccommon" ? K : {
    readJSON: (f) => store[f], writeJSON: (f, d) => { store[f] = d; },
    // Fichier absent : undefined, comme sous Espruino. Le firmware balise embarqué (« kctagfw ») n'est pas
    // installé ici : la mise à jour des balises est vérifiée dans emulate-bangle.js.
    read: (f) => (fs.existsSync(path.join(DIR, f)) ? fs.readFileSync(path.join(DIR, f), "utf8") : undefined)
  }),
  setInterval: sim.setInterval, setTimeout: sim.setTimeout, clearInterval: sim.clear, clearTimeout: sim.clear,
  BTN1: "BTN1", setWatch: (f, pin) => { if (pin === "BTN1") btn = f; },
  WIDGETS: {}, g
};
ctx.global = ctx;
vm.createContext(ctx);
// Espruino : tout objet porte on()/emit()
vm.runInContext(`
  Object.defineProperty(Object.prototype, "on", { writable: true, value: function (e, f) {
    var l = this.__l || Object.defineProperty(this, "__l", { value: {} }).__l; (l[e] = l[e] || []).push(f); } });
  Object.defineProperty(Object.prototype, "emit", { writable: true, value: function (e) {
    ((this.__l || {})[e] || []).forEach(function (f) { f(); }); } });`, ctx);
for (const f of ["keepclose.boot.js", "keepclose.wid.js"])
  vm.runInContext(fs.readFileSync(path.join(DIR, f), "utf8"), ctx, { filename: f });
Object.assign(ctx.WIDGETS.keepclose, { x: 0, y: 0 });

const flush = () => new Promise((r) => setImmediate(r));  // laisse s'exécuter les promesses Espruino
async function run(ms) {
  const end = now + ms;
  for (;;) {
    await flush();
    const t = timers.filter((t) => !t.dead).sort((a, b) => a.next - b.next)[0];
    if (!t || t.next > end) break;
    now = t.next;
    if (t.once) t.dead = 1; else t.next += t.ms;
    t.f();
  }
  now = end;
  await flush();
}
const rssiAt = (d, ref) => (ref === undefined ? C.P1M : ref) - 10 * C.PATH_LOSS_N * Math.log10(d);
// Pendant `ms`, chaque balise de `where` ({adresse: distance en m | "contact"}) émet sa trame toutes les 100 ms
async function at(where, ms) {
  for (let t = 0; t < ms; t += 100) {
    for (const addr in where) {
      const tg = tags[addr], d = where[addr];
      tg.rssi = d === "contact" ? CONTACT : FAR;   // signal vu par la balise sur une connexion
      scanCb({ id: addr, rssi: d === "contact" ? -30 : rssiAt(d, tg.ref), manufacturer: 0xFFFF, manufacturerData: K.encodeTag(tg.tag.state.owner, tg.ref) });
    }
    await run(100);
  }
}
const KC = ctx.KC;
const OWN = K.crc16("11:22:33:44:55:66 random");
const press = () => btn({ state: true });
const ringing = (t) => t.tag.isRinging(now);
const linked = (t) => !!(t.gatt && t.gatt.connected);
const count = (t, cmd) => t.writes.filter((c) => c === cmd).length;

(async () => {
  const A = "aa:bb:cc:dd:ee:01 random", B = "aa:bb:cc:dd:ee:02 random";
  const a = addTag(A);

  // ── Appairage au contact, confirmé par la balise ───────────────────────────
  assert.equal(KC.status(), "none");
  assert.equal(C.LOST_MS, 10000);
  await at({ [A]: "contact" }, 4000);
  assert.equal(a.tag.state.owner, OWN, "la balise a adopté le bracelet");
  assert.equal(KC.status(), "pairing");
  assert.deepEqual(buzz.slice(0, 3), [100, 100, 100], "3 vibrations d'appairage");
  assert.equal(linked(a), false, "connexion fermée après l'appairage");
  await run(6000);
  await at({ [A]: 0.3 }, 6000);
  assert.equal(KC.status(), "ok");

  // ── Alerte, bouton, snooze ─────────────────────────────────────────────────
  buzz = [];
  await at({ [A]: 8 }, 6000);
  assert.equal(KC.status(), "out");
  assert.ok(buzz.filter((ms) => ms === 200).length >= 4, "alerte 200 ms / s");
  assert.equal(a.connects, 1, "aucune connexion pour une simple alerte");

  // ── Limite de portée : une trame isolée de temps en temps n'interrompt pas l'alerte ──
  buzz = [];
  for (let i = 0; i < 4; i++) {   // une trame forte toutes les 4 s pendant 16 s
    scanCb({ id: A, rssi: rssiAt(1), manufacturer: 0xFFFF, manufacturerData: K.encodeTag(OWN) });
    await run(4000);
    assert.equal(KC.status(), "out", "trame isolée : toujours hors de portée");
  }
  assert.ok(buzz.filter((ms) => ms === 200).length >= 14, "alerte ininterrompue pendant 16 s");
  await at({ [A]: 8 }, 3000);

  assert.equal(typeof btn, "function", "bouton surveillé par le code boot");
  assert.equal(typeof ctx._lock, "function", "déverrouillage surveillé par le code boot");
  ctx._lock(false, "touch"); ctx._lock(true); ctx._lock(false, "timeout");
  assert.equal(KC.core.nextAction(now), "snoozed", "un déverrouillage autre que par le bouton ne déclenche rien");
  assert.equal(KC.core.nextAction(now), "snoozed", "les vibrations seules ne déclenchent aucune action");
  KC.appOpen = true; press();
  assert.equal(KC.core.nextAction(now), "snoozed", "app ouverte : le code boot ne double pas l'action");
  KC.appOpen = false;

  ctx._lock(false, "button");   // montre verrouillée : l'appui qui la déverrouille met aussi l'alerte en sourdine
  await run(1500); buzz = []; await run(3000);
  assert.equal(buzz.length, 0, "silence après snooze, dès le premier appui sur une montre verrouillée");
  await run(1000);
  assert.deepEqual(JSON.parse(JSON.stringify(store["keepclose.json"])).snoozed, [A]);

  await at({ [A]: 0.3 }, 8000);
  buzz = []; press(); await run(600);
  assert.equal(a.connects, 1, "bouton hors alerte : aucune action");
  assert.equal(buzz.length, 0, "bouton hors alerte : pas de vibration");

  // ── Sonnerie N.I.C.O. ──────────────────────────────────────────────────────
  KC.action();  // depuis l'app : sonner la plus proche
  await at({ [A]: 0.3 }, 600);
  assert.ok(ringing(a) && linked(a), "la balise sonne, connexion gardée ouverte");
  assert.equal(KC.list()[0].ringing, true, "l'app affiche SON");
  press(); await at({ [A]: 0.3 }, 600);
  assert.ok(!ringing(a) && !linked(a), "bouton pendant la sonnerie : arrêt et déconnexion");
  assert.equal(count(a, C.CMD_STOP), 1, "commande d'arrêt envoyée");

  a.writes = [];
  KC.action(); await at({ [A]: 0.3 }, 9500);
  assert.ok(ringing(a), "sonne encore à 9,5 s");
  await at({ [A]: 0.3 }, 1200);
  assert.ok(!ringing(a) && !linked(a), "sonnerie arrêtée à 10 s");
  assert.ok(count(a, C.CMD_RING) >= 2, "commande renouvelée pendant la sonnerie");

  // ── Balise injoignable ─────────────────────────────────────────────────────
  a.reachable = false; buzz = [];
  KC.action(); await at({ [A]: 0.3 }, 7000);
  assert.equal(KC.core.nextAction(now), "ringCancelled", "tentative en cours pendant 8 s");
  await at({ [A]: 0.3 }, 1500);
  assert.ok(buzz.includes(800), "vibration longue d'échec");
  assert.equal(KC.core.nextAction(now), "ring", "sonnerie abandonnée");
  await at({ [A]: 0.3 }, 25000);   // la tentative de connexion finit par se solder ; la liaison se libère
  a.reachable = true;

  // ── Connexion perdue pendant la sonnerie ───────────────────────────────────
  buzz = [];
  KC.action(); await at({ [A]: 0.3 }, 600);
  assert.ok(ringing(a));
  drop(a); await at({ [A]: 0.3 }, 3000);
  assert.ok(!ringing(a) && !linked(a), "balise silencieuse après la perte de connexion");
  assert.equal(KC.core.nextAction(now), "ring", "sonnerie terminée côté montre");
  assert.ok(!buzz.includes(800), "pas de retour d'échec pour une sonnerie déjà établie");

  // ── Appairage refusé par la balise (elle ne se mesure pas au contact) ──────
  const b = addTag(B);
  buzz = [];
  for (let t = 0; t < 4000; t += 100) {   // la montre voit B au contact, mais B mesure un signal faible
    scanCb({ id: A, rssi: rssiAt(0.3), manufacturer: 0xFFFF, manufacturerData: K.encodeTag(OWN) });
    scanCb({ id: B, rssi: -30, manufacturer: 0xFFFF, manufacturerData: K.encodeTag(0) });
    await run(100);
  }
  assert.equal(KC.core.isPaired(B), false, "pas appairée sans l'accord de la balise");
  assert.ok(!buzz.includes(100), "pas de confirmation d'appairage");
  await at({ [A]: 0.3, [B]: "contact" }, 6000);
  assert.equal(KC.core.isPaired(B), true, "appairée après une nouvelle tentative au contact");
  assert.equal(b.tag.state.owner, OWN);

  // ── Ti Poucet : la cible sonne en continu, reconnexion, balise atteinte ────
  await at({ [A]: 3, [B]: 6 }, 9000);   // les balises sont posées plus loin avant de passer en Ti Poucet
  KC.setMode("trail");
  a.writes = [];
  await at({ [A]: 3, [B]: 6 }, 3000);
  assert.ok(ringing(a) && !ringing(b), "la plus proche sonne");
  await at({ [A]: 3, [B]: 6 }, 22000);
  assert.ok(ringing(a) && count(a, C.CMD_RING) >= 3, "sonnerie entretenue au-delà de 10 s");
  const before = a.connects;
  drop(a); await at({ [A]: 3, [B]: 6 }, 600);
  assert.ok(!ringing(a), "silence dès la perte de connexion");
  await at({ [A]: 3, [B]: 6 }, 4000);
  assert.ok(ringing(a) && a.connects === before + 1, "reconnexion automatique");
  await at({ [A]: 0.5, [B]: 6 }, 9000);
  assert.ok(!ringing(a) && !linked(a), "balise atteinte : elle se tait");
  assert.ok(ringing(b) && linked(b), "la suivante sonne");

  // ── Désactivation pendant une sonnerie ─────────────────────────────────────
  KC.setEnabled(false);
  await run(600);
  assert.equal(KC.status(), "off");
  assert.ok(!ringing(b) && !linked(b), "désactivé : connexion fermée, balise silencieuse");
  assert.equal(advCalls, 0, "le bracelet n'émet aucune trame KeepClose");

  // ── Balises mélangées : un Puck.js d'avant (sans référence) et un XIAO (référence -67 dBm) ──
  KC.setEnabled(true);
  KC.setMode("nico");
  const X = "aa:bb:cc:dd:ee:03 random";
  const x = addTag(X, -67);
  await at({ [A]: 3, [B]: 3, [X]: "contact" }, 6000);
  assert.equal(KC.core.isPaired(X), true, "XIAO appairé au contact");
  await at({ [A]: 3, [B]: 3, [X]: 3 }, 12000);
  const dist = Object.fromEntries(KC.list().map((l) => [l.addr, l.dist]));
  assert.ok(Math.abs(dist[A] - 3) < 0.3 && Math.abs(dist[X] - 3) < 0.3,
    "Puck.js et XIAO à 3 m affichés à 3 m chacun : " + JSON.stringify(dist));
  assert.ok(rssiAt(3, -67) - rssiAt(3) === 8, "le XIAO est pourtant reçu 8 dB plus fort");
  assert.equal(x.tag.state.owner, OWN);
  console.log("simulation Bangle : OK");
})().catch((e) => { console.error(e); process.exit(1); });
