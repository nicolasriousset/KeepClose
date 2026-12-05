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
  var quiet = false;   // plus aucune trame reçue depuis WATCHDOG_MS (tracé une seule fois par épisode)

  // ── Persistance (écriture différée et seulement sur changement) ────────────
  function persist(data) {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveTimer = undefined; S.writeJSON(FILE, data); }, 1000);
  }

  // ── Retours haptiques non bloquants ────────────────────────────────────────
  // seq : [on, off, on, off, …] en ms
  // Les séquences se suivent sans se mélanger (appairage puis début de mise à jour, par exemple)
  var buzzQueue = Promise.resolve();
  function buzzSeq(seq) {
    var p = buzzQueue;
    seq.forEach(function (ms, i) {
      p = p.then(function () {
        return i % 2 ? new Promise(function (r) { setTimeout(r, ms); }) : Bangle.buzz(ms);
      });
    });
    buzzQueue = p.then(function () { return new Promise(function (r) { setTimeout(r, 400); }); });
    return p;
  }
  KC.buzzSeq = buzzSeq;

  // ── Journal de diagnostic : vue débogage de l'app, ou KC.log dans la console ─
  KC.log = [];
  KC.frames = 0;   // trames de balises reçues depuis le démarrage du code boot
  KC.frameAge = function () { return lastFrameAt ? Date.now() - lastFrameAt : null; };
  KC.linkState = function () { return link ? link.state() : "non chargee"; };
  function trace(msg) {
    // Secondes et dixièmes, sur 1000 s (Math.floor : `| 0` déborderait un entier 32 bits)
    KC.log.push((Math.floor(Date.now() / 100) % 10000 / 10).toFixed(1) + " " + msg);
    if (KC.log.length > 12) KC.log.shift();
  }

  // ── Liaison vers les balises (module chargé à la première demande) ─────────
  var ownCrc = KCC.crc16(NRF.getAddress());
  var core;

  function getLink() {
    if (!link) link = eval(S.read("keepclose.link.js"))({
      ownCrc: ownCrc,
      trace: trace,
      // Différé : jamais dans le même tour que la fin d'un échange GATT
      rescan: function () { setTimeout(function () { if (core.state.enabled) startScan(); }, 300); },
      onPair: function (addr, ok) { if (ok) core.confirmPair(addr); else core.pairFailed(addr); },
      onRingStarted: function (addr) { core.ringStarted(addr, Date.now()); KC.emit("change"); },
      onRingFailed: function (addr) { core.ringFailed(addr); KC.emit("change"); },
      // Mise à jour du firmware d'une balise : 3 vibrations courtes au succès, 1 longue à l'échec
      onUpdateProgress: function (addr, pct) {
        if (KC.update && KC.update.pct !== pct) { KC.update.pct = pct; KC.emit("change"); }
      },
      onUpdate: function (addr, ok) {
        core.endUpdate(addr, ok, Date.now());
        KC.update = null;
        trace("maj " + addr.substr(12, 5) + (ok ? " ok" : " echec"));
        buzzSeq(ok ? [100, 150, 100, 150, 100] : [1000]);
        KC.emit("change");
      }
    });
    return link;
  }

  function onEvent(ev, data) {
    if (ev === "persist") return persist(data);
    if (ev === "pairRequest") { trace("contact 3 s " + data.substr(12, 5)); return getLink().pair(data); }
    // Balise ancienne tenue au contact : 2 vibrations courtes, puis transfert du firmware embarqué
    if (ev === "updateNeeded") {
      trace("maj " + data.substr(12, 5) + " v" + FW.version);
      core.startUpdate(data);
      KC.update = { addr: data, pct: 0 };
      buzzSeq([100, 150, 100]);
      getLink().update(data);
    }
    if (ev === "unpaired") trace("desappairee " + data.substr(12, 5));
    if (ev === "paired") { trace("appairee " + data.substr(12, 5)); KC.pairedUntil = Date.now() + 5000; buzzSeq([100, 150, 100, 150, 100]); }
    if (ev === "tripEnd") buzzSeq([500, 300, 500]);
    if (ev === "ringFailed") buzzSeq([800]);   // balise injoignable
    KC.emit("change");
  }

  // Firmware balise embarqué avec l'app (kctagfw, kctagpre) : sa version décide des mises à jour au contact
  var FW = S.readJSON("kctagfw.json", 1) || {};
  if (!S.read("kctagfw") || !S.read("kctagpre") || !S.read("keepclose.upd.js")) FW.version = 0;
  KC.fwVersion = FW.version || 0;
  KC.update = null;   // { addr, pct } pendant une mise à jour
  core = KC.core = KCC.createBracelet(ownCrc, S.readJSON(FILE, 1), onEvent, { fwVersion: KC.fwVersion });
  KC.pairedUntil = 0;

  // ── BLE ────────────────────────────────────────────────────────────────────
  function onDevice(d) {
    var f = KCC.decode(d.manufacturer, d.manufacturerData);
    if (!f || f.type !== C.TYPE_TAG) return;
    lastFrameAt = Date.now();
    KC.frames++;
    if (quiet) { quiet = false; trace("trames de retour"); }
    core.onTagFrame(d.id, d.rssi, f, lastFrameAt);
  }

  // Arrêt explicite avant chaque (re)démarrage : après une connexion à une balise, la montre ne recevait
  // plus aucune trame et redemander le scan ne suffisait pas (essais du 2026-12-02, app 0.08)
  function startScan() {
    NRF.setScan();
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
    if (link && link.busy()) return;   // ne pas toucher au scan pendant une connexion en cours
    if (Date.now() - lastFrameAt > WATCHDOG_MS) {
      if (!quiet) { quiet = true; trace("plus de trame : scan relance toutes les 10 s"); }
      startScan();
    }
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
  function alertAction() {
    var next = core.nextAction(Date.now());
    if (next === "snoozed" || next === "ringCancelled") KC.action();
  }
  function onButton() {
    if (KC.appOpen) return;
    alertAction();
  }
  // Montre verrouillée : le firmware absorbe l'appui qui la déverrouille (ni setWatch ni l'app ne le voient),
  // mais signale un déverrouillage par le bouton. L'action part donc dès ce premier appui, app ouverte ou non.
  function onLock(locked, reason) {
    if (!locked && reason === "button") alertAction();
  }

  KC.setEnabled = function (on) {
    core.setEnabled(on);
    if (on) startScan(); else { NRF.setScan(); setAlert(false); if (link) link.close(); }
    tick();
    KC.emit("change");
  };
  KC.setMode = function (m) { core.setMode(m); tick(); KC.emit("change"); };
  KC.setPerimeter = function (m) { core.setPerimeter(m); tick(); KC.emit("change"); };
  KC.setDiag = function (on) { core.setDiag(on); KC.emit("change"); };
  KC.newTrip = function () { core.newTrip(); tick(); KC.emit("change"); };
  KC.forget  = function () { core.forget(); if (link) link.close(); tick(); KC.emit("change"); };
  KC.list    = function () { return core.list(Date.now()); };
  // Toutes les balises à afficher : appairées, puis reçues mais non appairées
  KC.listAll = function () { return core.listAll(Date.now()); };

  // ── Démarrage ──────────────────────────────────────────────────────────────
  if (core.state.enabled) startScan();
  setInterval(tick, TICK_MS);
  setInterval(watchdog, WATCHDOG_MS);
  setWatch(onButton, BTN1, { repeat: true, edge: "rising", debounce: 50 });
  Bangle.on("lock", onLock);
  // Changement d'app : le code boot est relancé, la connexion en cours doit être coupée
  E.on("kill", function () { if (link) link.kill(); });
  tick();
})();
