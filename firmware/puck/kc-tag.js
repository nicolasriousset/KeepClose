/*
 * KeepClose — Firmware balise
 * Hardware : Puck.js (pile CR2032) ou Seeed XIAO nRF52840 (batterie LiPo), sous Espruino,
 *            avec un buzzer piézo externe. La carte est reconnue au démarrage (table HW).
 * Role     : balise posée sur un objet (canne, repère de chemin…)
 *   • émet en continu sa trame KC (type 0x02 + bracelet propriétaire + puissance de référence + version),
 *     y compris pendant une connexion
 *   • ne scanne jamais : le bracelet lui parle en se connectant (service de commande)
 *   • au repos, aucun timer ni LED : seule l'émission radio consomme
 *   • pendant une sonnerie : bip-bip sur le piézo et LEDs qui clignotent en blanc au même rythme ;
 *     bouton d'acquittement / d'état
 *
 * Ne pas envoyer ce fichier tel quel : utiliser firmware/puck/dist/kc-tag.js,
 * généré par `node firmware/tools/build.js` (kccommon inliné). Le même fichier sert aux deux cartes.
 */
var KCC = require("kccommon");
var C = KCC.C;

// ── Configuration ────────────────────────────────────────────────────────────
// Version du firmware, publiée dans la trame : la montre met à jour une balise qui en publie une plus ancienne.
// À incrémenter à chaque changement du firmware (build.js refuse de générer sans cela).
var FW_VERSION = 1;
var ADV_INTERVAL_MS = 500;
var FLASH_MS        = 40;
var STORE           = "kctag.json";

// Niveau de la batterie LiPo du XIAO, en % : tension lue derrière le diviseur de la carte (1 MΩ / 510 kΩ),
// linéaire de 3,2 V (0 %) à 4,2 V (100 %). D14 active le diviseur à l'état bas et reste à 0 (environ 3 µA) :
// remise à 1, elle porterait la broche de mesure au-delà de la tension admise.
// NON FIABLE EN L'ÉTAT : le 2026-12-05, la lecture restait à pleine échelle, batterie branchée (spike S2 du
// change xiao-tag-port, non conclu). Le niveau renvoyé vaut alors 100 % : aucune alerte de batterie faible.
function xiaoBattery() {
  digitalWrite(D14, 0);
  var v = analogRead(D32) * E.getAnalogVRef() * 1510 / 510;
  return Math.max(0, Math.min(100, Math.round((v - 3.2) * 100)));
}

function puckBattery() { return E.getBattery(); }

// Carte : KC_BOARD (tests) prime sur celle annoncée par Espruino ; une carte inconnue est traitée comme un Puck.js
var BOARD = (typeof KC_BOARD !== "undefined") ? KC_BOARD : process.env.BOARD;

/*
 * Ce qui diffère d'une carte à l'autre.
 *   name      : nom Bluetooth, pour distinguer les cartes dans le Web IDE (la montre, elle, reconnaît
 *               une balise à sa trame et non à son nom)
 *   txPower   : puissance d'émission, le maximum de la puce
 *   refPower  : signal reçu par la montre à 1 m, publié dans la trame (relevés du 2026-12-05)
 *   piezoA/B  : piézo entre A (signal) et B (maintenue à 0) ; piezoFreq : fréquence la plus efficace
 *   button    : broche, tirage et front de l'appui
 *   ledOn     : valeur à écrire pour allumer une LED
 * Sur le XIAO, Espruino appelle BTN la broche D1, qui est celle du piézo : ne jamais y utiliser BTN.
 */
var HW = BOARD === "XIAOBLE" ? {
  name: "KC-Xiao",
  txPower: 8, refPower: -67,
  piezoA: D1, piezoB: D0, piezoFreq: 2900,           // disque de 3 cm : 2 900 Hz, à refaire dans le boîtier
  button: D2, buttonMode: "input_pullup", buttonEdge: "falling",
  ledOn: 1,                                          // comme sur le Puck.js : Espruino inverse lui-même ces broches (LEDs
                                                     // reliées au 3,3 V), vérifié de visu le 2026-12-05
  pairingRssi: C.TAG_PAIRING_RSSI,                   // montre au contact : -38 à -52 dBm mesurés, médiane -41
  battery: xiaoBattery
} : {
  name: "KC-Puck",
  txPower: 4, refPower: C.P1M,
  piezoA: D1, piezoB: D2, piezoFreq: 4000,           // broches à confirmer selon la révision du Puck
  button: BTN, buttonMode: undefined, buttonEdge: "rising",
  ledOn: 1,
  pairingRssi: C.TAG_PAIRING_RSSI,
  battery: puckBattery
};

var LEDS = { red: LED1, green: LED2, blue: LED3 };

// ── État ─────────────────────────────────────────────────────────────────────
// Espruino exécute le code au fil de l'eau (pas de hoisting global) : `tag` est créé dans start(),
// une fois toutes les fonctions déclarées.
var storage = require("Storage");
var ownCrc  = KCC.crc16(NRF.getAddress());
var tag, beepTimer, piezoOn = false;
var linkRssi = null;   // signal de la connexion en cours, mesuré par la balise (null hors connexion)

function ledPulse(color, ms) { digitalPulse(LEDS[color], HW.ledOn, ms); }

// Les trois LEDs ensemble (blanc) : signal lumineux de la sonnerie
function ledsAll(on) {
  var v = on ? HW.ledOn : 1 - HW.ledOn;
  digitalWrite(LEDS.red, v); digitalWrite(LEDS.green, v); digitalWrite(LEDS.blue, v);
}

function onTagEvent(ev, crc) {
  if (ev !== "adopted") return;
  storage.writeJSON(STORE, { owner: crc });
  setAdvertising();
  ledPulse("green", 1000);
}

// ── BLE ──────────────────────────────────────────────────────────────────────
function setAdvertising() {
  NRF.setAdvertising({}, {
    name: HW.name,
    manufacturer: C.MFR_ID,
    manufacturerData: KCC.encodeTag(tag.state.owner, HW.refPower, FW_VERSION),
    interval: ADV_INTERVAL_MS,
    whenConnected: true   // le bracelet continue de mesurer la distance pendant une sonnerie
  });
  NRF.setTxPower(HW.txPower);  // réappliquée après chaque setAdvertising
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
// Arrêt du son : la broche doit être reconfigurée en sortie. Écrire 0 ne suffit pas, elle resterait
// pilotée par le générateur de signal et le son continuerait (constaté sur le XIAO le 2026-12-05).
// Les LEDs suivent le piézo : blanc pendant un bip, éteintes pendant un silence et à l'arrêt. Le signal
// reste ainsi visible sur une balise sans piézo, et montre laquelle des balises a été choisie.
function piezo(on) {
  if (on === piezoOn) return;
  piezoOn = on;
  ledsAll(on);
  if (on) analogWrite(HW.piezoA, 0.5, { freq: HW.piezoFreq });
  else { pinMode(HW.piezoA, "output"); digitalWrite(HW.piezoA, 0); }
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
  ledPulse(tag.color(), FLASH_MS);
  if (KCC.isLowBattery(HW.battery()))
    setTimeout(function () { ledPulse("red", [FLASH_MS, 150, FLASH_MS]); }, 250);
}

function onButton() {
  if (tag.button(Date.now()) === "acked") updateBuzzer();
  else flashState();
}

// Diagnostic à la demande depuis la console (Web IDE) : taper kcStatus()
function kcStatus() {
  var t = tag.state;
  return "KeepClose balise " + (BOARD === "XIAOBLE" ? "XIAO" : "Puck.js") + " v" + FW_VERSION + " CRC=0x" + ownCrc.toString(16) +
         "  pile=" + HW.battery() + "%  proprietaire=" + (t.owner ? "0x" + t.owner.toString(16) : "aucun") +
         "  sonnerie=" + (tag.isRinging(Date.now()) ? "oui" : "non") + "  rssi connexion=" + linkRssi;
}

// ── Démarrage ────────────────────────────────────────────────────────────────
function start() {
  tag = KCC.createTag((storage.readJSON(STORE, 1) || {}).owner || 0, onTagEvent, HW.pairingRssi);
  // LEDs éteintes, piézo au repos
  ledsAll(false);
  pinMode(HW.piezoA, "output"); digitalWrite(HW.piezoA, 0);
  pinMode(HW.piezoB, "output"); digitalWrite(HW.piezoB, 0);
  setServices();
  setAdvertising();
  NRF.on("connect", onConnect);
  NRF.on("disconnect", onDisconnect);
  if (HW.buttonMode) pinMode(HW.button, HW.buttonMode);
  setWatch(onButton, HW.button, { edge: HW.buttonEdge, debounce: 50, repeat: true });
}

start();
