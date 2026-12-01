#!/usr/bin/env node
/*
 * Exécute le firmware balise généré (puck/dist/kc-tag.js) dans le VRAI interpréteur Espruino.
 * Il n'existe pas d'émulateur Puck.js : on utilise l'interpréteur de l'émulateur Bangle.js 2
 * (même moteur JavaScript) et on intercepte LEDs, piézo, bouton, BLE, timers et pile.
 * Vérifie la compatibilité Espruino du code et rejoue les scénarios des specs côté balise :
 * la balise ne scanne jamais, n'a aucun timer au repos, et obéit aux commandes d'une connexion.
 *
 *   node firmware/tools/emulate-puck.js <chemin/vers/EspruinoWebIDE/emu>
 *   (prérequis : voir emulate-bangle.js)
 */
const path = require("path");
const K = require("../common/kccommon.js");
const C = K.C;

// KC_DIST=<fichier> KC_MEM_ONLY=1 : mesure seulement la mémoire d'un autre firmware, dans les mêmes conditions
const DIST = process.env.KC_DIST || path.resolve(__dirname, "../puck/dist/kc-tag.js");
const TAG_ADDR = "aa:bb:cc:dd:ee:01 random";
const OWNER = K.crc16("11:22:33:44:55:66 random");
const OTHER = K.crc16("66:55:44:33:22:11 random");
const CONTACT = C.TAG_PAIRING_RSSI + 5, FAR = C.TAG_PAIRING_RSSI - 25;
// Mémoire du firmware d'avant ce change (commit a8c2e85), mesurée par ce script avec KC_DIST / KC_MEM_ONLY
const BASELINE_BLOCKS = 424;

require("./lib/espruino-emu").start(process.argv[2], "emulate-puck.js").then(async (emu) => {
  const { send, evalJSON, check, noErrors, sleep } = emu;
  const pulses = async (color) => evalJSON("T.pulses.filter(function(p){return p[0]==" + JSON.stringify(color) + "})");
  const SVC = JSON.stringify(C.SERVICE_UUID), CMD = JSON.stringify(C.CMD_UUID);
  // Écrit une commande comme le ferait le bracelet connecté, et retourne le « dernier résultat »
  const write = async (bytes) => {
    await send("T.svc[" + SVC + "][" + CMD + "].onWrite({data:new Uint8Array(" + JSON.stringify(bytes) + ").buffer})", 200);
    return evalJSON("T.result");
  };
  const connect = (rssi) => send("T.on.connect('11:22:33:44:55:66 random');if(T.rssiCb)T.rssiCb(" + rssi + ")");
  const disconnect = () => send("T.on.disconnect()");
  const timers = () => evalJSON("Object.keys(T.timers).length");
  const state = () => evalJSON("[tag.isRinging(Date.now()),!!T.piezo]").then((a) => a.join());

  try {
    // ── Matériel Puck.js simulé ─────────────────────────────────────────────
    await noErrors("interception LEDs / piézo / bouton / BLE / timers / pile",
      'require("Storage").erase("kctag.json");' +
      'global.T={pulses:[],pwm:[],adv:null,scans:0,btn:null,batt:80,on:{},timers:{},result:null,' +
      'si:setInterval,st:setTimeout,ci:clearInterval};' +
      'global.LED1=D3;global.LED2=D4;global.LED3=D5;' +
      'global.digitalPulse=function(p,v,t){T.pulses.push([p==LED1?"red":p==LED2?"green":p==LED3?"blue":String(p),t]);};' +
      'global.analogWrite=function(p,v,o){T.pwm.push([String(p),v,o&&o.freq]);T.piezo=true;};' +
      'global.digitalWrite=function(p,v){if(p==D1&&!v)T.piezo=false;};' +
      'global.setWatch=function(cb,pin,o){T.btn=cb;T.btnOpts=o;};' +
      // Timers suivis : un timer encore présent dans T.timers est actif
      'global.setInterval=function(f,ms){var id=T.si(f,ms);T.timers["i"+id]=ms;return id;};' +
      'global.clearInterval=function(id){if(id===undefined)throw new Error("clearInterval(undefined)");delete T.timers["i"+id];T.ci(id);};' +
      'global.setTimeout=function(f,ms){var id=T.st(function(){delete T.timers["t"+id];f();},ms);T.timers["t"+id]=ms;return id;};' +
      'NRF.setAdvertising=function(d,o){T.adv=o;};NRF.setTxPower=function(p){T.tx=p;};' +
      'NRF.setScan=function(){T.scans++;};' +
      'NRF.setServices=function(s,o){T.svc=s;T.svcOpts=o;};' +
      'NRF.updateServices=function(s){T.result=s[' + SVC + '][' + JSON.stringify(C.RESULT_UUID) + '].value[0];};' +
      'NRF.on=function(e,f){T.on[e]=f;};' +
      'NRF.setRSSIHandler=function(f){T.rssiCb=f;};' +
      'NRF.getAddress=function(){return ' + JSON.stringify(TAG_ADDR) + ';};' +
      'E.getBattery=function(){return T.batt;};');

    // ── Démarrage ───────────────────────────────────────────────────────────
    const memBefore = await evalJSON("process.memory().usage");
    await emu.upload("kctag-dist.js", DIST);
    await noErrors("firmware balise (kccommon inliné) s'exécute", 'eval(require("Storage").read("kctag-dist.js"))', 500);
    const memFw = (await evalJSON("process.memory().usage")) - memBefore;
    if (process.env.KC_MEM_ONLY) { console.log("Mémoire du firmware : " + memFw + " blocs"); process.exit(0); }
    check("trame balise neuve : KC type 2, propriétaire 0",
      JSON.stringify(await evalJSON("T.adv.manufacturerData")) === JSON.stringify(K.encodeTag(0)));
    check("advertising 500 ms, maintenu pendant une connexion", (await evalJSON("[T.adv.interval,T.adv.whenConnected]")).join() === "500,true");
    check("puissance d'émission +4 dBm", (await evalJSON("T.tx")) === 4);
    check("service de commande : écriture (4 octets max) + résultat en lecture, UART conservé",
      (await evalJSON("[T.svc[" + SVC + "][" + CMD + "].writable,T.svc[" + SVC + "][" + CMD + "].maxLen,T.svc[" + SVC + "][" +
        JSON.stringify(C.RESULT_UUID) + "].readable,T.svcOpts.uart]")).join() === "true,4,true,true");
    check("bouton : anti-rebond 50 ms, front montant", JSON.stringify(await evalJSON("T.btnOpts")) === JSON.stringify({ edge: "rising", debounce: 50, repeat: true }));
    check("CRC de la balise identique Node / Espruino", (await evalJSON("ownCrc")) === K.crc16(TAG_ADDR));

    // ── Repos : aucune activité ─────────────────────────────────────────────
    await sleep(3000);
    check("au repos : aucun scan", (await evalJSON("T.scans")) === 0);
    check("au repos : aucun timer actif", (await timers()) === 0, await evalJSON("T.timers"));
    check("au repos : aucune LED", (await evalJSON("T.pulses.length")) === 0);

    // ── Bouton sur une balise neuve ─────────────────────────────────────────
    await noErrors("appui bouton (balise neuve)", "T.btn()", 300);
    check("flash bleu à la demande, ≤ 50 ms", JSON.stringify(await evalJSON("T.pulses")) === JSON.stringify([["blue", 40]]));

    // ── Appairage ───────────────────────────────────────────────────────────
    await connect(FAR);
    check("appairage à distance refusé", (await write(K.encodePair(OTHER))) === C.RESULT_REFUSED && (await evalJSON("tag.state.owner")) === 0);
    await disconnect();
    await send("T.on.connect('11:22:33:44:55:66 random')");   // connexion sans mesure de signal
    check("appairage sans mesure de signal refusé", (await write(K.encodePair(OWNER))) === C.RESULT_REFUSED);
    await send("T.rssiCb(" + CONTACT + ");T.pulses=[]");
    check("appairage au contact accepté", (await write(K.encodePair(OWNER))) === C.RESULT_OK && (await evalJSON("tag.state.owner")) === OWNER);
    check("propriétaire persisté (kctag.json)", (await evalJSON('require("Storage").readJSON("kctag.json").owner')) === OWNER);
    check("trame mise à jour avec le propriétaire",
      JSON.stringify(await evalJSON("T.adv.manufacturerData")) === JSON.stringify(K.encodeTag(OWNER)));
    check("LED verte 1 s à l'adoption", JSON.stringify(await pulses("green")) === JSON.stringify([["green", 1000]]));
    await disconnect();
    check("fin de connexion : mesure du signal arrêtée", (await evalJSON("typeof T.rssiCb")) === "undefined");
    await send("T.pulses=[];T.btn()", 300);
    check("bouton sur balise appairée → flash vert", JSON.stringify(await evalJSON("T.pulses")) === JSON.stringify([["green", 40]]));

    // ── Sonnerie ────────────────────────────────────────────────────────────
    await connect(FAR);
    check("ordre d'un autre bracelet refusé, pas de sonnerie", (await write(K.encodeRing(OTHER, 15))) === C.RESULT_REFUSED && (await state()) === "false,false");
    await send("T.pwm=[]");
    check("commande du propriétaire acceptée", (await write(K.encodeRing(OWNER, 15))) === C.RESULT_OK);
    await sleep(1100);   // un cycle complet du motif : au moins un bip a eu lieu
    check("sonne, piézo piloté à 4 kHz", (await evalJSON("tag.isRinging(Date.now())&&T.pwm.length>0&&T.pwm[0][2]")) === 4000);
    await send("T.pwm=[]");
    await sleep(2000);
    const beeps = await evalJSON("T.pwm.length");
    check("motif bip-bip : 2 bips par seconde", beeps >= 3 && beeps <= 5, beeps);

    // ── Acquittement par le bouton ──────────────────────────────────────────
    await noErrors("appui bouton pendant la sonnerie", "T.btn()", 300);
    check("acquittée : silence", (await state()) === "false,false");
    await write(K.encodeRing(OWNER, 15));
    check("toujours silencieuse si la commande est renouvelée", (await state()) === "false,false");
    await disconnect();
    await connect(FAR);
    await write(K.encodeRing(OWNER, 15));
    check("nouvelle connexion : sonne à nouveau", (await evalJSON("tag.isRinging(Date.now())")) === true);

    // ── Arrêts ──────────────────────────────────────────────────────────────
    check("commande d'arrêt → silence", (await write(K.encodeStop())) === C.RESULT_OK && (await state()) === "false,false");
    await write(K.encodeRing(OWNER, 15));
    await disconnect();
    await sleep(200);
    check("connexion perdue → silence, plus aucun timer", (await state()) === "false,false" && (await timers()) === 0);
    await connect(FAR);
    await write(K.encodeRing(OWNER, 1));
    await sleep(1500);
    check("durée expirée → silence, plus aucun timer", (await state()) === "false,false" && (await timers()) === 0);
    await disconnect();

    // ── Pile faible, diagnostic, redémarrage ────────────────────────────────
    await send("T.batt=10;T.pulses=[];T.btn()", 600);
    check("pile < 15 % → flash d'état puis double flash rouge",
      JSON.stringify(await evalJSON("T.pulses")) === JSON.stringify([["green", 40], ["red", [40, 150, 40]]]));
    check("kcStatus() donne la pile et le propriétaire", /pile=10%.*proprietaire=0x/.test(await evalJSON("kcStatus()")));
    await noErrors("redémarrage (firmware relancé)", 'eval(require("Storage").read("kctag-dist.js"))', 500);
    check("propriétaire relu après redémarrage",
      (await evalJSON("tag.state.owner")) === OWNER && JSON.stringify(await evalJSON("T.adv.manufacturerData")) === JSON.stringify(K.encodeTag(OWNER)));
    check("aucun scan pendant tout le scénario", (await evalJSON("T.scans")) === 0);

    console.log("Mémoire du firmware : " + memFw + " blocs (avant ce change : " + BASELINE_BLOCKS + " ; un Puck.js en a ~2500 au total)");
    check("mémoire ≤ celle du firmware précédent", memFw <= BASELINE_BLOCKS, memFw);
  } catch (e) {
    emu.fail(e);
  }
  emu.finish("émulation Puck");
});
