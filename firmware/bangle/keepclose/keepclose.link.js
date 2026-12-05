/*
 * KeepClose — module de liaison (Bangle.js 2)
 * Ouvre les connexions BLE vers les balises pour leur transmettre les commandes :
 * appairer, mettre à jour le firmware, sonner (connexion gardée ouverte, commande renouvelée), arrêter.
 * Une seule connexion à la fois ; l'appairage passe avant la mise à jour, qui passe avant la sonnerie.
 * Chargé à la demande par keepclose.boot.js :  eval(Storage.read("keepclose.link.js"))(hooks)
 *
 *   hooks.ownCrc             identifiant compact du bracelet
 *   hooks.onPair(addr, ok)   la balise a accepté (ok) ou non la commande d'appairage
 *   hooks.onRingStarted(addr)  la balise a accepté la commande de sonner
 *   hooks.onRingFailed(addr)   connexion impossible, refusée ou perdue
 *   hooks.onUpdate(addr, ok)   fin de la mise à jour du firmware de la balise
 *   hooks.onUpdateProgress(addr, pct)  facultatif : progression du transfert
 *   hooks.trace(texte)         facultatif : journal de diagnostic (étapes et erreurs)
 *   hooks.rescan()             facultatif : relancer le scan (une connexion l'arrête sur la Bangle.js 2)
 *
 * Retourne { pair(addr), update(addr), setRing(addr|null), close(), kill() }.
 */
(function (hooks) {
  var KCC = require("kccommon");
  var C = KCC.C;
  var RETRY_MS = 2000;   // pause avant une nouvelle tentative après un échec
  var UPDATE_MS = 120000; // durée maximale d'une mise à jour
  // Intervalle de connexion court : la découverte du service demande plusieurs allers-retours, et avec
  // l'intervalle par défaut elle prenait une dizaine de secondes sur le matériel (essai du 2026-12-02)
  var CONN = { minInterval: 7.5, maxInterval: 15 };
  var trace = hooks.trace || function () {};
  var rescan = hooks.rescan || function () {};
  // "pair e:01" : nature de l'opération et fin de l'adresse de la balise
  function tag(o) { return (o.kind === "pair" ? "pair " : o.kind === "update" ? "maj " : "son ") + o.addr.substr(12, 5); }

  var pairQueue = [];    // adresses à appairer
  var updQueue = [];     // adresses des balises à mettre à jour
  var wantRing = null;   // balise à faire sonner, ou null
  // Opération en cours : { kind, addr, gatt, svc, chr, step, up, stopping, done, result }
  // `up` : sonnerie établie. Ne pas nommer ce champ `on` : sous Espruino, tout objet a déjà une méthode on().
  var op = null;
  var connecting = false; // NRF.connect en attente : rien d'autre ne peut démarrer
  var holdUntil = 0, timeoutTimer, renewTimer, pumpTimer;

  function later(ms) {
    if (pumpTimer) return;
    pumpTimer = setTimeout(function () { pumpTimer = undefined; pump(); }, ms);
  }

  // Fin d'une opération (une seule fois par opération) : nettoyage, compte rendu, suite
  function end(o, ok) {
    if (o.done) return;
    o.done = true;
    if (timeoutTimer) { clearTimeout(timeoutTimer); timeoutTimer = undefined; }
    if (renewTimer) { clearInterval(renewTimer); renewTimer = undefined; }
    if (op === o) op = null;
    if (o.gatt && o.gatt.connected) try { o.gatt.disconnect(); } catch (e) {}
    trace(tag(o) + " fin");
    rescan();
    if (o.kind === "pair") hooks.onPair(o.addr, !!ok);
    else if (o.kind === "update") hooks.onUpdate(o.addr, !!ok);
    else if (!o.stopping) hooks.onRingFailed(o.addr);
    if (!ok && !o.stopping) holdUntil = Date.now() + RETRY_MS;
    later(ok || o.stopping ? 0 : RETRY_MS);
  }

  // Écrit une commande puis lit son résultat sur la balise ; résout à true si elle l'a acceptée
  function command(o, bytes) {
    o.step = "ecriture";
    return o.chr.writeValue(bytes)
      .then(function () { o.step = "resultat"; return o.svc.getCharacteristic(C.RESULT_UUID); })
      .then(function (r) { return r.readValue(); })
      .then(function (v) { return v.getUint8(0) === C.RESULT_OK; });
  }

  // Mise à jour du firmware : le transfert est fait par keepclose.upd.js, chargé seulement pour l'occasion.
  // Pas de nouvelle tentative automatique : il faut reposer la balise contre la montre.
  function transfer(o, gatt) {
    if (timeoutTimer) clearTimeout(timeoutTimer);
    timeoutTimer = setTimeout(function () {
      timeoutTimer = undefined;
      trace(tag(o) + " delai depasse (" + o.step + ")");
      end(o, false);
    }, UPDATE_MS);
    o.step = "transfert";
    return eval(require("Storage").read("keepclose.upd.js"))(gatt, {
      progress: function (pct) { if (!o.done && hooks.onUpdateProgress) hooks.onUpdateProgress(o.addr, pct); },
      ready: rescan,   // la balise est prête : le scan reprend pour surveiller les autres balises
      step: function (s) { o.step = s; }
    });
  }

  function start(o) {
    op = o;
    connecting = true;
    o.step = "connexion";
    trace(tag(o) + " connexion");
    timeoutTimer = setTimeout(function () {
      timeoutTimer = undefined;
      trace(tag(o) + " delai depasse (" + o.step + ")");
      end(o, false);
    }, C.LINK_TIMEOUT_MS);
    NRF.connect(o.addr, CONN).then(function (gatt) {
      connecting = false;
      o.gatt = gatt;
      if (o.done) { gatt.disconnect(); throw "abandon"; }   // délai dépassé ou annulée entre-temps
      trace(tag(o) + " connectee");
      gatt.device.on("gattserverdisconnected", function () {
        if (!o.done) trace(tag(o) + " deconnexion");
        end(o, o.kind === "pair" && o.result);
      });
      if (o.kind === "update") return transfer(o, gatt).then(function () {
        trace(tag(o) + " reussie");
        end(o, true);
        throw "abandon";   // rien d'autre à faire sur cette connexion
      });
      o.step = "service";
      return gatt.getPrimaryService(C.SERVICE_UUID);
    }).then(function (svc) {
      o.svc = svc;
      if (!o.done) trace(tag(o) + " service ok");
      o.step = "caracteristique";
      return svc.getCharacteristic(C.CMD_UUID);
    }).then(function (chr) {
      o.chr = chr;
      return command(o, o.kind === "pair" ? KCC.encodePair(hooks.ownCrc) : KCC.encodeRing(hooks.ownCrc, C.RING_CMD_S));
    }).then(function (accepted) {
      if (o.done) return;
      trace(tag(o) + (accepted ? " acceptee" : " refusee par la balise"));
      if (o.kind === "pair") { o.result = accepted; return end(o, accepted); }
      if (!accepted) return end(o, false);
      // Sonnerie établie : connexion gardée, commande renouvelée avant son expiration
      if (timeoutTimer) { clearTimeout(timeoutTimer); timeoutTimer = undefined; }
      o.up = true;
      rescan();   // la connexion a pu arrêter le scan : le reprendre maintenant que les échanges sont terminés
      renewTimer = setInterval(function () {
        o.chr.writeValue(KCC.encodeRing(hooks.ownCrc, C.RING_CMD_S)).catch(function () { end(o, false); });
      }, C.RING_RENEW_MS);
      hooks.onRingStarted(o.addr);
      pump();   // la cible a pu changer pendant la connexion
    }).catch(function (e) {
      connecting = false;
      if (e !== "abandon") trace(tag(o) + " ERR " + o.step + ": " + e);
      end(o, false);
      later(0);
    });
  }

  // Arrêt volontaire d'une sonnerie : commande d'arrêt si possible, puis déconnexion
  function stop(o) {
    o.stopping = true;
    if (!o.up) return end(o, false);   // encore en connexion : abandon silencieux
    o.chr.writeValue(KCC.encodeStop()).then(function () { end(o, false); }, function () { end(o, false); });
  }

  function pump() {
    if (op) {
      // Une sonnerie cède la place si la cible a changé ou si un appairage attend
      if (op.kind === "ring" && !op.stopping && (wantRing !== op.addr || pairQueue.length || updQueue.length)) stop(op);
      return;
    }
    if (connecting) return;
    var wait = holdUntil - Date.now();
    if (wait > 0) return later(wait);
    if (pairQueue.length) start({ kind: "pair", addr: pairQueue.shift() });
    else if (updQueue.length) start({ kind: "update", addr: updQueue.shift() });
    else if (wantRing) start({ kind: "ring", addr: wantRing });
  }

  return {
    pair: function (addr) { if (pairQueue.indexOf(addr) < 0) pairQueue.push(addr); pump(); },
    update: function (addr) { if (updQueue.indexOf(addr) < 0) updQueue.push(addr); pump(); },
    setRing: function (addr) { wantRing = addr || null; pump(); },
    // Abandonne tout : appairages en attente et sonnerie
    close: function () {
      pairQueue.forEach(function (a) { hooks.onPair(a, false); });
      updQueue.forEach(function (a) { hooks.onUpdate(a, false); });
      pairQueue = []; updQueue = []; wantRing = null;
      if (op && op.kind === "ring") stop(op);
    },
    // Changement d'app : coupe la connexion immédiatement, sans compte rendu
    kill: function () {
      if (op && op.gatt && op.gatt.connected) try { op.gatt.disconnect(); } catch (e) {}
    },
    busy: function () { return !!op || connecting; },
    // État lisible, pour le diagnostic
    state: function () {
      if (op) return tag(op) + " " + op.step + (op.up ? " (etablie)" : "");
      return connecting ? "tentative en attente" : "libre";
    }
  };
})
