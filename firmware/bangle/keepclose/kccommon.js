// FICHIER GÉNÉRÉ par firmware/tools/build.js — ne pas modifier à la main
/*
 * KeepClose — logique partagée bracelet (Bangle.js 2) / balise (Puck.js)
 *
 * Module pur : aucune API matérielle, le temps (`now`, en ms) est toujours injecté.
 * Compatible Espruino (require("kccommon")) et Node (tests : node --test firmware/common/test/).
 * Écrit en JavaScript prudent pour Espruino : pas de Map/Set, pas de for...of, pas de classes.
 */

// ── Constantes ───────────────────────────────────────────────────────────────
var C = {
  MFR_ID:          0xFFFF, // company ID non assigné (usage prototype)
  MAGIC0:          0x4B,   // 'K'
  MAGIC1:          0x43,   // 'C'
  TYPE_TAG:        0x02,   // seul type émis ; 0x01 (bracelet) n'est plus utilisé

  // Service GATT de commande exposé par la balise ("KC" + "keepclose" en ASCII)
  SERVICE_UUID:    "4b430001-6b65-6570-636c-6f7365000000",
  CMD_UUID:        "4b430002-6b65-6570-636c-6f7365000000",  // écriture : commande
  RESULT_UUID:     "4b430003-6b65-6570-636c-6f7365000000",  // lecture : résultat de la dernière commande
  CMD_STOP:        0x00,
  CMD_RING:        0x01,
  CMD_PAIR:        0x02,
  RESULT_OK:       0x00,
  RESULT_REFUSED:  0x01,

  // Calibration RSSI — P1M et n mesurés sur Bangle.js 2 / Puck.js le 2026-12-05 (firmware/VALIDATION.md) ;
  // PAIRING_RSSI encore hérité du XIAO
  PAIRING_RSSI:    -38,    // dBm, seuil "au contact"
  PAIRING_MS:      3000,   // durée de contact requise
  TAG_PAIRING_RSSI: -50,   // dBm, "au contact" mesuré par la balise sur la connexion — provisoire, à calibrer (spike S3)
  P1M:             -75,    // RSSI lissé à 1 m, Puck.js à +4 dBm, bras dégagé : régression sur 0,5 à 7 m → −74,7 dBm
                           // (−72 auparavant : distances surestimées d'environ 50 %). Un XIAO à +8 dBm donnerait −67.
  PATH_LOSS_N:     1.4,    // même régression : 1,38 pour le Puck.js, 1,40 pour le XIAO
  EMA_ALPHA:       0.1,

  ALIVE_MS:        6000,   // balise vue récemment
  PERIMETERS:      [0.5, 1, 2, 5, 10, 20],  // N.I.C.O. : périmètres proposés dans les réglages (m) ; 10 et 20 m proches de la limite de réception
  PERIMETER_M:     5,      // périmètre par défaut
  FAR_RATIO:       1.1,    // sortie de portée au-delà de périmètre × 1,1
  NEAR_RATIO:      0.9,    // retour à portée en deçà de périmètre × 0,9
  REACHED_M:       1.0,    // Ti Poucet : balise atteinte
  RING_MS:         10000,  // N.I.C.O. : durée max d'une sonnerie, comptée depuis son démarrage effectif
  RING_CMD_S:      15,     // durée demandée par chaque commande "sonner"
  RING_RENEW_MS:   10000,  // le bracelet renouvelle la commande avant son expiration
  RING_MAX_S:      30,     // durée maximale acceptée par la balise pour une commande
  LINK_TIMEOUT_MS: 8000,   // délai de connexion + découverte du service
  LOW_BATTERY_PCT: 15
};
exports.C = C;

// ── Identifiant compact ──────────────────────────────────────────────────────

// "aa:bb:cc:dd:ee:ff" (éventuellement suivi de " public"/" random") → [0xAA, …, 0xFF]
function addrBytes(addr) {
  var parts = String(addr).split(" ")[0].split(":");
  var out = [];
  for (var i = 0; i < parts.length; i++) out.push(parseInt(parts[i], 16) & 0xFF);
  return out;
}

// CRC16-CCITT (poly 0x1021, init 0xFFFF) des 6 octets de l'adresse, ordre d'affichage
function crc16(addr) {
  var data = addrBytes(addr);
  var crc = 0xFFFF;
  for (var i = 0; i < data.length; i++) {
    crc ^= data[i] << 8;
    for (var j = 0; j < 8; j++)
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
  }
  return crc;
}
exports.crc16 = crc16;

// ── Trames KC (manufacturer data, company ID 0xFFFF) ─────────────────────────

function u16le(v) { return [v & 0xFF, (v >> 8) & 0xFF]; }

// Balise : [K C 0x02 | ownerCrc(2 LE)]
// refPower (facultatif) : puissance de référence de la balise à 1 m, en dBm, sur un octet signé.
// Chaque carte a la sienne (Puck.js à +4 dBm : -75 ; XIAO à +8 dBm : -67) ; le bracelet s'en sert pour la distance.
// version (facultatif, après refPower) : version du firmware de la balise, de 1 à 255.
exports.encodeTag = function (ownerCrc, refPower, version) {
  var d = [C.MAGIC0, C.MAGIC1, C.TYPE_TAG].concat(u16le(ownerCrc || 0));
  if (refPower !== undefined) d.push(refPower & 0xFF);
  if (refPower !== undefined && version !== undefined) d.push(version & 0xFF);
  return d;
};

// @bracelet-only-begin — sections retirées du firmware balise par build.js
// Retourne {type, owner} | null si la trame n'est pas celle d'une balise KeepClose
exports.decode = function (manufacturer, data) {
  if (manufacturer !== C.MFR_ID || !data) return null;
  if (typeof ArrayBuffer !== "undefined" && data instanceof ArrayBuffer) data = new Uint8Array(data);
  if (data.length < 3 || data[0] !== C.MAGIC0 || data[1] !== C.MAGIC1) return null;
  var type = data[2];
  if (type === C.TYPE_TAG && data.length >= 5) {
    var f = { type: type, owner: data[3] | (data[4] << 8) };
    // ref : puissance de référence publiée par la balise (octet signé) ; champ absent si la trame ne la porte pas
    if (data.length >= 6) f.ref = data[5] > 127 ? data[5] - 256 : data[5];
    // version du firmware de la balise ; 0 pour une balise qui ne la publie pas
    f.version = data.length >= 7 ? data[6] : 0;
    return f;
  }
  return null;
};

// ── Commandes écrites par le bracelet sur la caractéristique CMD_UUID ────────

exports.encodeStop = function () { return [C.CMD_STOP]; };
// Sonner : [0x01 | CRC bracelet (2 LE) | durée en s]
exports.encodeRing = function (braceletCrc, seconds) {
  return [C.CMD_RING].concat(u16le(braceletCrc), [seconds & 0xFF]);
};
// Appairer : [0x02 | CRC bracelet (2 LE)]
exports.encodePair = function (braceletCrc) { return [C.CMD_PAIR].concat(u16le(braceletCrc)); };

// ── Mesures ──────────────────────────────────────────────────────────────────

exports.ema = function (prev, rssi) {
  return prev === null || prev === undefined ? rssi : C.EMA_ALPHA * rssi + (1 - C.EMA_ALPHA) * prev;
};

// ref : puissance de référence de la balise à 1 m ; à défaut, celle du Puck.js (C.P1M)
exports.distance = function (rssi, ref) {
  return Math.pow(10, ((ref === undefined ? C.P1M : ref) - rssi) / (10 * C.PATH_LOSS_N));
};

// ── Bracelet ─────────────────────────────────────────────────────────────────

// Stabilité de l'état « à portée / hors de portée » (constantes inutiles à la balise)
C.LOST_MS       = 10000;  // balise à portée : perdue après ce délai sans trame (ALIVE_MS ne sert plus à l'alerte)
C.RETURN_FRAMES = 3;      // balise hors de portée : retour confirmé par ce nombre de trames…
C.RETURN_MS     = 5000;   // …reçues en moins de ce délai, avec une distance sous le seuil proche
C.UPDATE_GRACE_MS = 30000; // après une mise à jour : délai laissé à la balise pour émettre de nouveau

// Périmètre valide (l'une des valeurs proposées), sinon la valeur par défaut
function validPerimeter(p) { return C.PERIMETERS.indexOf(p) >= 0 ? p : C.PERIMETER_M; }

function listToSet(list) {
  var s = {};
  if (list) for (var i = 0; i < list.length; i++) s[list[i]] = true;
  return s;
}

/*
 * Machine d'état du bracelet.
 *   ownCrc : identifiant compact du bracelet
 *   saved  : état persistant (résultat de toJSON()) ou undefined
 *   emit   : function(event, data) — "pairRequest", "paired", "unpaired", "persist", "reached",
 *            "tripEnd", "ringFailed", "updateNeeded"
 *   opts   : { fwVersion } — version du firmware balise embarqué par la montre (0 ou absent : pas de mise à jour)
 *
 * Les connexions sont faites par l'appelant (module de liaison de la montre) :
 *   - sur "pairRequest", il envoie la commande d'appairage puis appelle confirmPair() ou pairFailed() ;
 *   - il suit tick().ringTarget et appelle ringStarted() / ringFailed() ;
 *   - sur "updateNeeded", il appelle startUpdate(), transfère le firmware, puis endUpdate().
 */
exports.createBracelet = function (ownCrc, saved, emit, opts) {
  saved = saved || {};
  emit = emit || function () {};
  var fwVersion = (opts && opts.fwVersion) || 0;

  var s = {
    mode:      saved.mode === "trail" ? "trail" : "nico",
    enabled:   saved.enabled !== false,
    perimeter: validPerimeter(saved.perimeter),
    diag:      !!saved.diag,   // vue de diagnostic de l'app (réglage mémorisé, sans effet sur la surveillance)
    paused:    !!saved.paused,
    paired:    listToSet(saved.paired),
    snoozed:   listToSet(saved.snoozed),
    reached:   listToSet(saved.reached),
    beacons:   {},     // addr → mesure (volatile)
    ringAddr:  null,   // N.I.C.O. : balise à faire sonner (demande en cours)
    ringUntil: 0,      // N.I.C.O. : fin de la sonnerie, fixée quand elle démarre réellement
    ringOn:    null,   // balise dont la sonnerie est établie (connexion + commande acquittée)
    trailRing: null,   // Ti Poucet : balise visée au dernier tick
    updating:  null,   // balise en cours de mise à jour (une seule à la fois)
    tripEndSignalled: false
  };

  function persist() { emit("persist", self.toJSON()); }

  function beacon(addr) {
    var b = s.beacons[addr];
    // seen  : instants des RETURN_FRAMES dernières trames ; since : début de la surveillance sans trame reçue.
    // out   : à portée au départ (pas d'alerte au démarrage du code boot), sauf une balise en sourdine,
    //         qui était hors de portée quand l'utilisateur l'a fait taire.
    if (!b) b = s.beacons[addr] = { addr: addr, crc: crc16(addr), rssi: null, ema: null,
                                    dist: null, lastSeen: null, pairStart: null, pairPending: false,
                                    seen: [], since: null, out: !!s.snoozed[addr],
                                    ref: C.P1M,     // puissance de référence, mise à jour par les trames
                                    fw: 0,          // version du firmware publiée par la balise
                                    updStart: null, updAsked: false, updGrace: 0 };
    return b;
  }

  // Balise en cours de mise à jour, ou qui vient de l'être et n'a pas encore émis de nouveau : hors surveillance
  function updatingNow(b, now) {
    if (s.updating === b.addr) return true;
    if (b.updGrace && now >= b.updGrace) b.updGrace = 0;
    return !!b.updGrace;
  }

  function alive(b, now) { return b.lastSeen !== null && now - b.lastSeen < C.ALIVE_MS; }
  function measured(b, now) { return alive(b, now) && b.ema !== null; }

  /*
   * État « hors de portée » d'une balise, avec hystérésis :
   *   - à portée → hors de portée : distance au-delà de périmètre × FAR_RATIO, ou LOST_MS sans trame
   *     (depuis la dernière trame, ou depuis le début de la surveillance si aucune n'a été reçue) ;
   *   - hors de portée → à portée : RETURN_FRAMES trames en moins de RETURN_MS ET distance sous
   *     périmètre × NEAR_RATIO. Une trame isolée ne suffit pas.
   */
  function updateOut(b, now) {
    if (b.since === null) b.since = now;
    if (b.out) {
      if (b.seen.length >= C.RETURN_FRAMES && now - b.seen[0] <= C.RETURN_MS &&
          b.ema !== null && b.dist <= s.perimeter * C.NEAR_RATIO) b.out = false;
    } else if (now - (b.lastSeen === null ? b.since : b.lastSeen) >= C.LOST_MS ||
               (b.ema !== null && b.dist > s.perimeter * C.FAR_RATIO)) b.out = true;
    return b.out;
  }

  function pairedBeacons() {
    var out = [];
    for (var addr in s.paired) out.push(beacon(addr));
    return out;
  }

  function sortKey(b, now) { return measured(b, now) ? b.dist : Infinity; }

  function nearest(list, now) {
    var best = null;
    for (var i = 0; i < list.length; i++)
      if (!best || sortKey(list[i], now) < sortKey(best, now)) best = list[i];
    return best;
  }

  function outOfRange(now, includeSnoozed) {
    return pairedBeacons().filter(function (b) {
      return !updatingNow(b, now) && updateOut(b, now) && (includeSnoozed || !s.snoozed[b.addr]);
    });
  }

  function clearRing() { s.ringAddr = null; s.ringUntil = 0; s.ringOn = null; }

  var self = {
    state: s,

    toJSON: function () {
      return { mode: s.mode, enabled: s.enabled, paused: s.paused, perimeter: s.perimeter, diag: s.diag,
               paired: Object.keys(s.paired), snoozed: Object.keys(s.snoozed),
               reached: Object.keys(s.reached) };
    },

    isPaired: function (addr) { return !!s.paired[addr]; },

    // Trame de balise reçue
    onTagFrame: function (addr, rssi, frame, now) {
      if (!s.enabled) return;
      var b = beacon(addr);
      b.lastSeen = now;
      b.rssi = rssi;
      b.seen.push(now);
      if (b.seen.length > C.RETURN_FRAMES) b.seen.shift();
      b.fw = frame.version || 0;
      if (b.updGrace && s.updating !== addr) b.updGrace = 0;   // elle émet de nouveau : surveillance normale

      if (s.paired[addr]) {
        if (frame.owner !== 0 && frame.owner !== ownCrc) {
          delete s.paired[addr]; delete s.snoozed[addr]; delete s.reached[addr];
          b.pairStart = null; b.ema = null; b.dist = null; b.out = true;
          emit("unpaired", addr);
          persist();
          return;
        }
      } else if (!b.pairPending) {
        // Contact tenu PAIRING_MS → demande d'appairage ; c'est la balise qui décide (confirmPair / pairFailed)
        if (rssi >= C.PAIRING_RSSI) {
          if (b.pairStart === null) b.pairStart = now;
          else if (now - b.pairStart >= C.PAIRING_MS) {
            b.pairStart = null;
            b.pairPending = true;
            emit("pairRequest", addr);
          }
        } else b.pairStart = null;
      }

      // Mise à jour : une balise appairée tenue au contact PAIRING_MS, qui publie une version plus ancienne que
      // celle de la montre. Une seule demande par contact : il faut l'éloigner pour réarmer (pas de boucle
      // de tentatives après un échec). Juste après un appairage, le contact déjà tenu compte (updStart = 0).
      if (s.paired[addr]) {
        if (rssi >= C.PAIRING_RSSI) {
          if (b.updStart === null) b.updStart = now;
          else if (now - b.updStart >= C.PAIRING_MS && !b.updAsked && !s.updating && b.fw < fwVersion) {
            b.updAsked = true;
            emit("updateNeeded", addr);
          }
        } else { b.updStart = null; b.updAsked = false; }
      }

      // Toute balise reçue est mesurée, appairée ou non : l'app affiche aussi les balises non appairées,
      // et une balise tout juste appairée a déjà une mesure (pas d'alerte parasite à la confirmation).
      b.ema = exports.ema(b.ema, rssi);
      if (frame.ref !== undefined) b.ref = frame.ref;
      b.dist = exports.distance(b.ema, b.ref);
    },

    // La balise a accepté la commande d'appairage
    confirmPair: function (addr) {
      var b = beacon(addr);
      b.pairPending = false; b.pairStart = null;
      if (s.paired[addr]) return;
      s.paired[addr] = true;
      b.updStart = 0; b.updAsked = false;   // le contact de l'appairage vaut pour la mise à jour
      emit("paired", addr);
      persist();
    },

    // Connexion impossible ou commande refusée : il faudra de nouveau PAIRING_MS de contact
    pairFailed: function (addr) {
      var b = s.beacons[addr];
      if (b) { b.pairPending = false; b.pairStart = null; b.ema = null; b.dist = null; b.seen = []; }
    },

    // Mise à jour du firmware d'une balise : pendant le transfert, elle ne déclenche aucune alerte
    startUpdate: function (addr) { s.updating = addr; },
    endUpdate: function (addr, ok, now) {
      if (s.updating === addr) s.updating = null;
      beacon(addr).updGrace = now + C.UPDATE_GRACE_MS;
    },
    isUpdating: function (addr) { return s.updating === addr; },

    // La sonnerie de cette balise est établie : en N.I.C.O., les RING_MS partent de maintenant
    ringStarted: function (addr, now) {
      s.ringOn = addr;
      if (s.mode === "nico" && s.ringAddr === addr && !s.ringUntil) s.ringUntil = now + C.RING_MS;
    },

    // Connexion impossible ou perdue. N.I.C.O. : la sonnerie est abandonnée, avec un retour d'échec
    // si elle n'avait pas démarré. Ti Poucet : l'appelant réessaie tant que la cible ne change pas.
    ringFailed: function (addr) {
      if (s.ringOn === addr) s.ringOn = null;
      if (s.mode !== "nico" || s.ringAddr !== addr) return;
      var started = !!s.ringUntil;
      clearRing();
      if (!started) emit("ringFailed", addr);
    },

    /*
     * À appeler périodiquement. Retourne :
     *   { ringTarget, vibrate }
     *     ringTarget : adresse de la balise à faire sonner, ou null
     *     vibrate    : alerte vibrante N.I.C.O. active
     */
    tick: function (now) {
      var res = { ringTarget: null, vibrate: false };

      // Oubli des balises non appairées disparues (mémoire limitée)
      for (var a in s.beacons)
        if (!s.paired[a] && !s.beacons[a].pairPending && !alive(s.beacons[a], now)) delete s.beacons[a];

      if (!s.enabled) return res;

      if (s.mode === "nico") {
        // Levée automatique du snooze
        var changed = false;
        for (var addr in s.snoozed) {
          var sb = beacon(addr);
          if (!updateOut(sb, now)) { delete s.snoozed[addr]; changed = true; }   // retour confirmé
        }
        if (changed) persist();

        res.vibrate = outOfRange(now, false).length > 0;

        if (s.ringAddr && s.ringUntil && now >= s.ringUntil) clearRing();
        res.ringTarget = s.ringAddr;
      } else {
        // Ti Poucet
        var candidates = [], anyAlive = false;
        pairedBeacons().forEach(function (b) {
          if (!measured(b, now)) return;
          anyAlive = true;
          if (s.reached[b.addr]) return;
          if (!s.paused && b.dist < C.REACHED_M) {
            s.reached[b.addr] = true;
            emit("reached", b.addr);
            persist();
            return;
          }
          candidates.push(b);
        });
        var target = nearest(candidates, now);
        if (target) s.tripEndSignalled = false;
        else if (anyAlive && !s.tripEndSignalled) {
          s.tripEndSignalled = true;
          emit("tripEnd");
        }
        res.ringTarget = s.trailRing = (target && !s.paused) ? target.addr : null;
      }
      if (s.ringOn && s.ringOn !== res.ringTarget) s.ringOn = null;
      return res;
    },

    /*
     * Ce que ferait l'action utilisateur maintenant (sans l'exécuter) — sert aussi au libellé de l'app :
     *   "ringCancelled" | "snoozed" | "ring" | "noBeacon" | "paused" | "resumed" | "disabled"
     */
    nextAction: function (now) {
      if (!s.enabled) return "disabled";
      if (s.mode === "trail") return s.paused ? "resumed" : "paused";
      if (s.ringAddr) return "ringCancelled";
      if (outOfRange(now, false).length) return "snoozed";
      return pairedBeacons().length ? "ring" : "noBeacon";
    },

    // Action utilisateur unique ; retourne ce qui a été fait (cf. nextAction)
    action: function (now) {
      var what = self.nextAction(now);
      if (what === "paused" || what === "resumed") {
        s.paused = what === "paused";
        persist();
      } else if (what === "ringCancelled") {
        clearRing();
      } else if (what === "snoozed") {
        outOfRange(now, false).forEach(function (b) { s.snoozed[b.addr] = true; });
        persist();
      } else if (what === "ring") {
        s.ringAddr = nearest(pairedBeacons(), now).addr;
        s.ringUntil = 0;   // fixé par ringStarted()
      }
      return what;
    },

    setMode: function (mode) {
      s.mode = mode === "trail" ? "trail" : "nico";
      s.reached = {}; s.snoozed = {}; s.paused = false;
      clearRing(); s.trailRing = null; s.tripEndSignalled = false;
      persist();
    },

    // N.I.C.O. : périmètre en mètres (l'une des valeurs de C.PERIMETERS)
    setPerimeter: function (m) { s.perimeter = validPerimeter(m); persist(); },

    setDiag: function (on) { s.diag = !!on; persist(); },

    setEnabled: function (on) { s.enabled = !!on; clearRing(); s.trailRing = null; persist(); },

    newTrip: function () {
      s.reached = {}; s.paused = false; s.tripEndSignalled = false;
      persist();
    },

    forget: function () {
      s.paired = {}; s.snoozed = {}; s.reached = {};
      s.beacons = {}; clearRing(); s.trailRing = null; s.tripEndSignalled = false;
      persist();
    },

    // Toutes les balises à afficher : les appairées (cf. list), puis les balises reçues mais non appairées,
    // la plus proche d'abord. Ces dernières ne servent qu'à l'affichage : ni alerte, ni sonnerie.
    listAll: function (now) {
      var others = [];
      for (var a in s.beacons) {
        var b = s.beacons[a];
        if (!s.paired[a] && measured(b, now))
          others.push({ addr: a, crc: b.crc, paired: false, dist: b.dist, lastDist: b.dist, age: now - b.lastSeen,
                        rssi: b.rssi, ema: b.ema, out: false, snoozed: false, reached: false,
                        ringing: false, ringPending: false });
      }
      others.sort(function (x, y) { return x.dist - y.dist; });
      return self.list(now).concat(others);
    },

    // Balises appairées triées (distance croissante, non vivantes en dernier) — pour l'affichage
    list: function (now) {
      return pairedBeacons().sort(function (a, b) { return sortKey(a, now) - sortKey(b, now); })
        .map(function (b) {
          return { addr: b.addr, crc: b.crc, paired: true, dist: measured(b, now) ? b.dist : null,
                   lastDist: b.dist, age: b.lastSeen === null ? null : now - b.lastSeen,  // balise perdue : dernière estimation
                   rssi: b.rssi, ema: b.ema, out: updateOut(b, now),
                   snoozed: !!s.snoozed[b.addr], reached: !!s.reached[b.addr],
                   ringing: s.ringOn === b.addr,
                   ringPending: s.ringOn !== b.addr && (s.mode === "nico" ? s.ringAddr : s.trailRing) === b.addr };
        });
    },

    // État global pour le widget : "none" | "ok" | "out"
    status: function (now) {
      var list = pairedBeacons();
      if (!list.length) return "none";
      return list.some(function (b) { return updateOut(b, now); }) ? "out" : "ok";
    }
  };
  return self;
};

// @bracelet-only-end

// ── Balise ───────────────────────────────────────────────────────────────────

/*
 * Machine d'état de la balise. Elle ne scanne jamais : tout lui arrive par les commandes
 * qu'un bracelet connecté écrit sur CMD_UUID.
 *   ownerCrc : bracelet propriétaire persistant (0 = non appairée)
 *   emit     : function(event, data) — "adopted" (persister + LED verte 1 s)
 *   pairingRssi : seuil de contact côté balise (facultatif, C.TAG_PAIRING_RSSI par défaut)
 */
exports.createTag = function (ownerCrc, emit, pairingRssi) {
  emit = emit || function () {};
  // Seuil « au contact » mesuré par la balise sur la connexion : propre à chaque carte
  if (pairingRssi === undefined) pairingRssi = C.TAG_PAIRING_RSSI;
  var t = { owner: ownerCrc || 0, ringUntil: 0, acked: false };

  var self = {
    state: t,

    /*
     * Commande reçue. `rssi` : signal de la connexion mesuré par la balise (null si inconnu).
     * Retourne "ok" ou "refused".
     */
    onCommand: function (data, rssi, now) {
      if (!data || !data.length) return "refused";
      var cmd = data[0];
      if (cmd === C.CMD_STOP) { t.ringUntil = 0; return "ok"; }
      if (data.length < 3) return "refused";
      var crc = data[1] | (data[2] << 8);
      if (cmd === C.CMD_RING) {
        if (data.length < 4 || !t.owner || crc !== t.owner) return "refused";
        t.ringUntil = now + Math.min(data[3], C.RING_MAX_S) * 1000;
        return "ok";
      }
      if (cmd === C.CMD_PAIR) {
        // On n'adopte qu'un bracelet que l'on mesure soi-même au contact
        if (!crc || rssi === null || rssi === undefined || rssi < pairingRssi) return "refused";
        t.owner = crc;
        t.ringUntil = 0;
        emit("adopted", crc);
        return "ok";
      }
      return "refused";
    },

    // Fin de connexion : silence, et l'acquittement est levé pour la prochaine connexion
    onDisconnect: function () { t.ringUntil = 0; t.acked = false; },

    isRinging: function (now) { return now < t.ringUntil && !t.acked; },

    // Appui bouton : "acked" (sonnerie acquittée jusqu'à la fin de la connexion) ou "flash" (afficher l'état)
    button: function (now) {
      if (self.isRinging(now)) { t.acked = true; return "acked"; }
      return "flash";
    },

    // "blue" (non appairée) | "green" (appairée)
    color: function () { return t.owner ? "green" : "blue"; }
  };
  return self;
};

// Motif bip-bip, période 1 s : 100 ms ON, 100 OFF, 100 ON, 700 OFF
exports.beepOn = function (now) {
  var t = now % 1000;
  return t < 100 || (t >= 200 && t < 300);
};

exports.isLowBattery = function (pct) { return pct >= 0 && pct < C.LOW_BATTERY_PCT; };
