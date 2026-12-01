/*
 * KeepClose — surveillance en arrière-plan (Bangle.js 2)
 * Relancé à chaque chargement d'app : l'état durable vit dans keepclose.json.
 * Expose l'objet global KC (état + actions) au widget, à l'app et aux réglages.
 * Événement : KC.emit("change") à chaque changement visible.
 */
(function () {
  var S = require("Storage");
  var KCC = require("kccommon");
  var C = KCC.C;
  var FILE = "keepclose.json";

  var TICK_MS     = 500;
  var WATCHDOG_MS = 10000;  // relance le scan s'il a été écrasé par une autre app

  var KC = global.KC = {};
  var saveTimer, alertTimer, lastFrameAt = 0, lastStatus, link, ringTarget = null;

  // ── Persistance (écriture différée et seulement sur changement) ────────────
  function persist(data) {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveTimer = undefined; S.writeJSON(FILE, data); }, 1000);
  }

  // ── Retours haptiques non bloquants ────────────────────────────────────────
  // seq : [on, off, on, off, …] en ms
  function buzzSeq(seq) {
    var p = Promise.resolve();
    seq.forEach(function (ms, i) {
      p = p.then(function () {
        return i % 2 ? new Promise(function (r) { setTimeout(r, ms); }) : Bangle.buzz(ms);
      });
    });
    return p;
  }
  KC.buzzSeq = buzzSeq;

  // ── Liaison vers les balises (module chargé à la première demande) ─────────
  var ownCrc = KCC.crc16(NRF.getAddress());
  var core;

  function getLink() {
    if (!link) link = eval(S.read("keepclose.link.js"))({
      ownCrc: ownCrc,
      onPair: function (addr, ok) { if (ok) core.confirmPair(addr); else core.pairFailed(addr); },
      onRingStarted: function (addr) { core.ringStarted(addr, Date.now()); KC.emit("change"); },
      onRingFailed: function (addr) { core.ringFailed(addr); KC.emit("change"); }
    });
    return link;
  }

  function onEvent(ev, data) {
    if (ev === "persist") return persist(data);
    if (ev === "pairRequest") return getLink().pair(data);
    if (ev === "paired") { KC.pairedUntil = Date.now() + 5000; buzzSeq([100, 150, 100, 150, 100]); }
    if (ev === "tripEnd") buzzSeq([500, 300, 500]);
    if (ev === "ringFailed") buzzSeq([800]);   // balise injoignable
    KC.emit("change");
  }

  core = KC.core = KCC.createBracelet(ownCrc, S.readJSON(FILE, 1), onEvent);
  KC.pairedUntil = 0;

  // ── BLE ────────────────────────────────────────────────────────────────────
  function onDevice(d) {
    var f = KCC.decode(d.manufacturer, d.manufacturerData);
    if (!f || f.type !== C.TYPE_TAG) return;
    lastFrameAt = Date.now();
    core.onTagFrame(d.id, d.rssi, f, lastFrameAt);
  }

  function startScan() {
    NRF.setScan(onDevice, { filters: [{ manufacturerData: { 0xFFFF: {} } }] });
  }

  // ── Boucle ─────────────────────────────────────────────────────────────────
  function setAlert(on) {
    if (on && !alertTimer) {
      Bangle.buzz(200);
      alertTimer = setInterval(function () { Bangle.buzz(200); }, 1000);
    } else if (!on && alertTimer) {
      clearInterval(alertTimer);
      alertTimer = undefined;
    }
  }

  function tick() {
    var now = Date.now();
    var r = core.tick(now);
    // La balise à faire sonner a changé : le module de liaison ouvre, déplace ou ferme la connexion
    if (r.ringTarget !== ringTarget) {
      ringTarget = r.ringTarget;
      if (link || ringTarget) getLink().setRing(ringTarget);
    }
    setAlert(r.vibrate);
    var st = KC.status();
    if (st !== lastStatus) { lastStatus = st; KC.emit("change"); }
  }

  function watchdog() {
    if (!core.state.enabled) return;
    if (Date.now() - lastFrameAt > WATCHDOG_MS) startScan();
  }

  // ── API publique ───────────────────────────────────────────────────────────
  // "off" | "pairing" | "none" | "ok" | "out"
  KC.status = function () {
    if (!core.state.enabled) return "off";
    var now = Date.now();
    if (now < KC.pairedUntil) return "pairing";
    return core.status(now);
  };

  KC.action = function () {
    var res = core.action(Date.now());
    buzzSeq(res === "noBeacon" ? [50, 300, 800] : [50]);
    tick();
    KC.emit("change");
    return res;
  };

  // Bouton physique (D7) : hors de l'app, il n'agit que pendant une alerte ou une sonnerie ;
  // le reste du temps il garde son rôle système. Dans l'app (KC.appOpen), c'est l'app qui le gère.
  // Pas de double tap : le vibreur déclenche l'accéléromètre (faux doubles taps constatés).
  function onButton() {
    if (KC.appOpen) return;
    var next = core.nextAction(Date.now());
    if (next === "snoozed" || next === "ringCancelled") KC.action();
  }

  KC.setEnabled = function (on) {
    core.setEnabled(on);
    if (on) startScan(); else { NRF.setScan(); setAlert(false); if (link) link.close(); }
    tick();
    KC.emit("change");
  };
  KC.setMode = function (m) { core.setMode(m); tick(); KC.emit("change"); };
  KC.setPerimeter = function (m) { core.setPerimeter(m); tick(); KC.emit("change"); };
  KC.newTrip = function () { core.newTrip(); tick(); KC.emit("change"); };
  KC.forget  = function () { core.forget(); if (link) link.close(); tick(); KC.emit("change"); };
  KC.list    = function () { return core.list(Date.now()); };

  // ── Démarrage ──────────────────────────────────────────────────────────────
  if (core.state.enabled) startScan();
  setInterval(tick, TICK_MS);
  setInterval(watchdog, WATCHDOG_MS);
  setWatch(onButton, BTN1, { repeat: true, edge: "rising", debounce: 50 });
  // Changement d'app : le code boot est relancé, la connexion en cours doit être coupée
  E.on("kill", function () { if (link) link.kill(); });
  tick();
})();
