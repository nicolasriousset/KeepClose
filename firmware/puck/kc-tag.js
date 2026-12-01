/*
 * KeepClose — Firmware balise
 * Hardware : Puck.js (Espruino), pile CR2032, buzzer piézo externe
 * Role     : balise posée sur un objet (canne, repère de chemin…)
 *   • émet en continu sa trame KC (type 0x02 + bracelet propriétaire), y compris pendant une connexion
 *   • ne scanne jamais : le bracelet lui parle en se connectant (service de commande)
 *   • au repos, aucun timer ni LED : seule l'émission radio consomme
 *   • bip-bip sur le piézo pendant une sonnerie, bouton d'acquittement / d'état
 *
 * Ne pas envoyer ce fichier tel quel : utiliser firmware/puck/dist/kc-tag.js,
 * généré par `node firmware/tools/build.js` (kccommon inliné).
 */
var KCC = require("kccommon");
var C = KCC.C;

// ── Configuration ────────────────────────────────────────────────────────────
// Piézo entre PIEZO_A (PWM) et PIEZO_B (maintenue à 0) — à confirmer selon la révision du Puck
var PIEZO_A = D1;
var PIEZO_B = D2;
var PIEZO_FREQ = 4000;

var ADV_INTERVAL_MS = 500;
var TX_POWER_DBM    = 4;     // maximum du nRF52832 : +4 dB de marge de portée (0 dBm par défaut)
var FLASH_MS        = 40;
var STORE           = "kctag.json";

var LEDS = { red: LED1, green: LED2, blue: LED3 };  // actives à l'état haut

// ── État ─────────────────────────────────────────────────────────────────────
// Espruino exécute le code au fil de l'eau (pas de hoisting global) : `tag` est créé dans start(),
// une fois toutes les fonctions déclarées.
var storage = require("Storage");
var ownCrc  = KCC.crc16(NRF.getAddress());
var tag, beepTimer, piezoOn = false;
var linkRssi = null;   // signal de la connexion en cours, mesuré par la balise (null hors connexion)

function onTagEvent(ev, crc) {
  if (ev !== "adopted") return;
  storage.writeJSON(STORE, { owner: crc });
  setAdvertising();
  digitalPulse(LEDS.green, 1, 1000);
}

// ── BLE ──────────────────────────────────────────────────────────────────────
function setAdvertising() {
  NRF.setAdvertising({}, {
    name: "KC-Tag",
    manufacturer: C.MFR_ID,
    manufacturerData: KCC.encodeTag(tag.state.owner),
    interval: ADV_INTERVAL_MS,
    whenConnected: true   // le bracelet continue de mesurer la distance pendant une sonnerie
  });
  NRF.setTxPower(TX_POWER_DBM);  // réappliquée après chaque setAdvertising
}

function setResult(res) {
  var svc = {}, chr = {};
  chr[C.RESULT_UUID] = { value: [res === "ok" ? C.RESULT_OK : C.RESULT_REFUSED] };
  svc[C.SERVICE_UUID] = chr;
  NRF.updateServices(svc);
}

function onWrite(evt) {
  var res = tag.onCommand(new Uint8Array(evt.data), linkRssi, Date.now());
  setResult(res);
  updateBuzzer();
}

function setServices() {
  var svc = {}, chr = {};
  chr[C.CMD_UUID]    = { writable: true, maxLen: 4, onWrite: onWrite };
  chr[C.RESULT_UUID] = { readable: true, maxLen: 1, value: [C.RESULT_REFUSED] };
  svc[C.SERVICE_UUID] = chr;
  NRF.setServices(svc, { uart: true });  // UART conservé : Web IDE et future mise à jour
}

function onConnect() {
  linkRssi = null;
  NRF.setRSSIHandler(function (rssi) { linkRssi = rssi; });
}

function onDisconnect() {
  NRF.setRSSIHandler();
  linkRssi = null;
  tag.onDisconnect();
  updateBuzzer();
}

// ── Sorties ──────────────────────────────────────────────────────────────────
function piezo(on) {
  if (on === piezoOn) return;
  piezoOn = on;
  if (on) analogWrite(PIEZO_A, 0.5, { freq: PIEZO_FREQ });
  else digitalWrite(PIEZO_A, 0);
}

// Bip-bip piloté par une horloge à 50 ms, active seulement pendant la sonnerie
function updateBuzzer() {
  if (tag.isRinging(Date.now())) {
    if (beepTimer) return;
    beepTimer = setInterval(function () {
      var now = Date.now();
      if (!tag.isRinging(now)) return updateBuzzer();
      piezo(KCC.beepOn(now));
    }, 50);
  } else if (beepTimer) {
    clearInterval(beepTimer);
    beepTimer = undefined;
    piezo(false);
  }
}

// Flash d'état à la demande : bleu (non appairée) ou vert (appairée), + double flash rouge si pile faible
function flashState() {
  digitalPulse(LEDS[tag.color()], 1, FLASH_MS);
  if (KCC.isLowBattery(E.getBattery()))
    setTimeout(function () { digitalPulse(LEDS.red, 1, [FLASH_MS, 150, FLASH_MS]); }, 250);
}

function onButton() {
  if (tag.button(Date.now()) === "acked") updateBuzzer();
  else flashState();
}

// Diagnostic à la demande depuis la console (Web IDE) : taper kcStatus()
function kcStatus() {
  var t = tag.state;
  return "KeepClose balise CRC=0x" + ownCrc.toString(16) + "  pile=" + E.getBattery() + "%  proprietaire=" +
         (t.owner ? "0x" + t.owner.toString(16) : "aucun") + "  sonnerie=" + (tag.isRinging(Date.now()) ? "oui" : "non") +
         "  rssi connexion=" + linkRssi;
}

// ── Démarrage ────────────────────────────────────────────────────────────────
function start() {
  tag = KCC.createTag((storage.readJSON(STORE, 1) || {}).owner || 0, onTagEvent);
  digitalWrite(PIEZO_A, 0);
  digitalWrite(PIEZO_B, 0);
  setServices();
  setAdvertising();
  NRF.on("connect", onConnect);
  NRF.on("disconnect", onDisconnect);
  setWatch(onButton, BTN, { edge: "rising", debounce: 50, repeat: true });
}

start();
