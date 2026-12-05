#!/usr/bin/env node
/*
 * Exécute le firmware balise généré (puck/dist/kc-tag.js) dans le VRAI interpréteur Espruino.
 * Il n'existe pas d'émulateur Puck.js : on utilise l'interpréteur de l'émulateur Bangle.js 2
 * (même moteur JavaScript) et on intercepte LEDs, piézo, bouton, BLE, timers et pile.
 * Vérifie la compatibilité Espruino du code et rejoue les scénarios des specs côté balise :
 * la balise ne scanne jamais, n'a aucun timer au repos, et obéit aux commandes d'une connexion.
 * Deux passages : en configuration Puck.js (scénario complet), puis en configuration XIAO nRF52840
 * (ce qui diffère : puissance, référence publiée, broches, batterie).
 *
 * Puis la mise à jour par la montre : prélude, blocs acquittés, contrôle, bascule de .bootcde, échecs.
 *
 *   node firmware/tools/emulate-puck.js <chemin/vers/EspruinoWebIDE/emu>
 *   KC_DIST=firmware/bangle/keepclose/kctagfw.txt … : mêmes scénarios sur le firmware allégé
 *   (prérequis : voir emulate-bangle.js)
 */
const path = require("path");
const K = require("../common/kccommon.js");
const C = K.C;

// KC_DIST=<fichier> KC_MEM_ONLY=1 : mesure seulement la mémoire d'un autre firmware, dans les mêmes conditions
const DIST = process.env.KC_DIST || path.resolve(__dirname, "../puck/dist/kc-tag.js");
// Firmware allégé et prélude embarqués dans l'app de la montre (mise à jour des balises par la montre)
const fs = require("fs"), cp = require("child_process");
const BANGLE = path.resolve(__dirname, "../bangle/keepclose");
const MANIFEST = JSON.parse(fs.readFileSync(path.join(BANGLE, "kctagfw.json"), "utf8"));
const FWV = MANIFEST.version;
const LEAN = fs.readFileSync(path.join(BANGLE, "kctagfw.txt"));
const PRELUDE = fs.readFileSync(path.join(BANGLE, "kctagpre.txt"), "utf8").trim().split("\n");
// Dernier firmware d'avant la mise à jour par la montre (version 0) : celui des balises déjà installées
const V0_COMMIT = "5cdaf74";
const TAG_ADDR = "aa:bb:cc:dd:ee:01 random";
const OWNER = K.crc16("11:22:33:44:55:66 random");
const OTHER = K.crc16("66:55:44:33:22:11 random");
const CONTACT = C.TAG_PAIRING_RSSI + 5, FAR = C.TAG_PAIRING_RSSI - 25;
// Budget mémoire du firmware balise : environ un quart des ~2500 blocs d'un Puck.js, la carte la plus limitée.
// Mesures dans ce script (KC_DIST / KC_MEM_ONLY) : 424 blocs avant le change tag-commands-by-connection,
// 416 après, 481 avec la prise en charge du XIAO (table des cartes, mesure de batterie).
const MEMORY_BUDGET_BLOCKS = 600;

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
  // Les trois LEDs sont-elles éteintes (dernière écriture à 0 sur chacune) ?
  const ledsOff = () => evalJSON("[T.dw[String(LED1)],T.dw[String(LED2)],T.dw[String(LED3)]]").then((a) => a.join() === "0,0,0");

  try {
    // ── Matériel Puck.js simulé ─────────────────────────────────────────────
    await noErrors("interception LEDs / piézo / bouton / BLE / timers / pile",
      'require("Storage").erase("kctag.json");' +
      'global.T={pulses:[],pulseVals:[],pwm:[],pm:[],dw:{},ledw:[],adc:0,af:false,adv:null,scans:0,btn:null,batt:80,on:{},timers:{},result:null,' +
      'si:setInterval,st:setTimeout,ci:clearInterval};' +
      'global.LED1=D3;global.LED2=D4;global.LED3=D5;' +
      'global.digitalPulse=function(p,v,t){T.pulses.push([p==LED1?"red":p==LED2?"green":p==LED3?"blue":String(p),t]);T.pulseVals.push(v);};' +
      // Le son ne s'arrête que si la broche a été reconfigurée en sortie avant l'écriture de 0 (comme sur le matériel)
      'global.analogWrite=function(p,v,o){T.pwm.push([String(p),v,o&&o.freq]);T.piezo=true;T.af=true;};' +
      'global.pinMode=function(p,m){T.pm.push([String(p),m]);if(p==D1&&m=="output")T.af=false;};' +
      // ledw : historique des écritures directes sur les LEDs (signal lumineux de la sonnerie)
      'global.digitalWrite=function(p,v){T.dw[String(p)]=v;if(p==LED1||p==LED2||p==LED3)T.ledw.push(v);if(p==D1&&!v&&!T.af)T.piezo=false;};' +
      'global.analogRead=function(p){T.adcPin=String(p);return T.adc;};E.getAnalogVRef=function(){return 3.3;};' +
      'global.setWatch=function(cb,pin,o){T.btn=cb;T.btnOpts=o;T.btnPin=String(pin);};' +
      // Timers suivis : un timer encore présent dans T.timers est actif
      'global.setInterval=function(f,ms){var id=T.si(f,ms);T.timers["i"+id]=ms;return id;};' +
      // clearInterval() sans argument efface tous les timers : interdit au firmware, voulu dans le prélude de mise à jour (T.upd)
      'global.clearInterval=function(id){if(id===undefined){if(!T.upd)throw new Error("clearInterval(undefined)");T.timers={};return T.ci();}delete T.timers["i"+id];T.ci(id);};' +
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
      JSON.stringify(await evalJSON("T.adv.manufacturerData")) === JSON.stringify(K.encodeTag(0, C.P1M, FWV)));
    check("Puck.js : référence publiée -75 dBm, bouton intégré, piézo D1/D2, LEDs allumées à 1",
      (await evalJSON("[T.adv.manufacturerData[5], T.btnPin==String(BTN), T.dw[String(D2)], T.dw[String(LED1)]]")).join() === "181,true,0,0");
    check("advertising 500 ms, maintenu pendant une connexion, nom KC-Puck", (await evalJSON("[T.adv.interval,T.adv.whenConnected,T.adv.name]")).join() === "500,true,KC-Puck");
    check("trame de 7 octets, terminée par la version du firmware", (await evalJSON("[T.adv.manufacturerData.length, T.adv.manufacturerData[6]]")).join() === "7," + FWV);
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
    check("au repos : aucune LED", (await evalJSON("[T.pulses.length, T.ledw.indexOf(1)]")).join() === "0,-1");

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
      JSON.stringify(await evalJSON("T.adv.manufacturerData")) === JSON.stringify(K.encodeTag(OWNER, C.P1M, FWV)));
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
    check("pendant la sonnerie : les trois LEDs clignotent (allumées puis éteintes, ensemble)",
      (await evalJSON("(function(){var w=T.ledw.slice(-12);return [w.indexOf(1)>=0, w.indexOf(0)>=0, T.ledw.length%3]})()")).join() === "true,true,0");
    check("sonne, piézo piloté à 4 kHz", (await evalJSON("tag.isRinging(Date.now())&&T.pwm.length>0&&T.pwm[0][2]")) === 4000);
    await send("T.pwm=[]");
    await sleep(2000);
    const beeps = await evalJSON("T.pwm.length");
    check("motif bip-bip : 2 bips par seconde", beeps >= 3 && beeps <= 5, beeps);

    // ── Acquittement par le bouton ──────────────────────────────────────────
    await noErrors("appui bouton pendant la sonnerie", "T.btn()", 300);
    check("acquittée : silence et LEDs éteintes", (await state()) + "," + (await ledsOff()) === "false,false,true");
    await write(K.encodeRing(OWNER, 15));
    check("toujours silencieuse si la commande est renouvelée", (await state()) === "false,false");
    await disconnect();
    await connect(FAR);
    await write(K.encodeRing(OWNER, 15));
    check("nouvelle connexion : sonne à nouveau", (await evalJSON("tag.isRinging(Date.now())")) === true);

    // ── Arrêts ──────────────────────────────────────────────────────────────
    check("arrêt du son par reconfiguration de la broche (pinMode puis écriture de 0)",
      (await evalJSON('T.pm.filter(function(x){return x[0]==String(D1)&&x[1]=="output"}).length')) >= 2);
    check("commande d'arrêt → silence et LEDs éteintes", (await write(K.encodeStop())) === C.RESULT_OK && (await state()) === "false,false" && (await ledsOff()));
    await write(K.encodeRing(OWNER, 15));
    await disconnect();
    await sleep(200);
    check("connexion perdue → silence, LEDs éteintes, plus aucun timer", (await state()) === "false,false" && (await ledsOff()) && (await timers()) === 0);
    await connect(FAR);
    await write(K.encodeRing(OWNER, 1));
    await sleep(1500);
    check("durée expirée → silence, LEDs éteintes, plus aucun timer", (await state()) === "false,false" && (await ledsOff()) && (await timers()) === 0);
    await disconnect();

    // ── Pile faible, diagnostic, redémarrage ────────────────────────────────
    await send("T.batt=10;T.pulses=[];T.btn()", 600);
    check("pile < 15 % → flash d'état puis double flash rouge",
      JSON.stringify(await evalJSON("T.pulses")) === JSON.stringify([["green", 40], ["red", [40, 150, 40]]]));
    check("kcStatus() donne la pile et le propriétaire", /pile=10%.*proprietaire=0x/.test(await evalJSON("kcStatus()")));
    await noErrors("redémarrage (firmware relancé)", 'eval(require("Storage").read("kctag-dist.js"))', 500);
    check("propriétaire relu après redémarrage",
      (await evalJSON("tag.state.owner")) === OWNER && JSON.stringify(await evalJSON("T.adv.manufacturerData")) === JSON.stringify(K.encodeTag(OWNER, C.P1M, FWV)));
    check("aucun scan pendant tout le scénario", (await evalJSON("T.scans")) === 0);

    console.log("Mémoire du firmware : " + memFw + " blocs (budget : " + MEMORY_BUDGET_BLOCKS + " ; un Puck.js en a ~2500 au total)");
    check("mémoire du firmware dans le budget", memFw <= MEMORY_BUDGET_BLOCKS, memFw);

    // ════ Second passage : configuration XIAO nRF52840 ═══════════════════════
    console.log("— configuration XIAO nRF52840 —");
    await send('global.KC_BOARD="XIAOBLE";require("Storage").erase("kctag.json");' +
      'T.pulses=[];T.pulseVals=[];T.pwm=[];T.pm=[];T.dw={};T.ledw=[];T.adc=3.7*510/1510/3.3;T.af=false;T.piezo=false;T.btnPin=null;T.result=null;');
    await noErrors("même firmware, relancé en configuration XIAO", 'eval(require("Storage").read("kctag-dist.js"))', 500);
    check("XIAO : puissance d'émission +8 dBm, nom KC-Xiao", (await evalJSON("[T.tx, T.adv.name]")).join() === "8,KC-Xiao");
    check("XIAO : trame avec la référence -67 dBm (0xBD)",
      JSON.stringify(await evalJSON("T.adv.manufacturerData")) === JSON.stringify(K.encodeTag(0, -67, FWV)) && (await evalJSON("T.adv.manufacturerData[5]")) === 0xBD);
    check("XIAO : bouton sur D2, tirage interne, front descendant, jamais BTN",
      (await evalJSON('[T.btnPin==String(D2), T.btnPin!=String(BTN), T.btnOpts.edge, T.pm.some(function(x){return x[0]==String(D2)&&x[1]=="input_pullup"})]')).join() === "true,true,falling,true");
    check("XIAO : piézo entre D1 et D0, D0 tenue à 0", (await evalJSON("[T.dw[String(D0)], T.dw[String(D1)]]")).join() === "0,0");
    check("XIAO : LEDs éteintes au démarrage (écrites à 0)", (await evalJSON("[T.dw[String(LED1)],T.dw[String(LED2)],T.dw[String(LED3)]]")).join() === "0,0,0");
    await send("T.btn()", 400);
    check("XIAO : flash d'état par une impulsion à 1", JSON.stringify(await evalJSON("[T.pulses, T.pulseVals]")) === JSON.stringify([[["blue", 40]], [1]]));
    check("XIAO : batterie à 3,7 V → environ 50 %", /XIAO.*pile=(49|50|51)%/.test(await evalJSON("kcStatus()")), await evalJSON("kcStatus()"));
    check("XIAO : tension lue sur D32, diviseur activé par D14 à 0", (await evalJSON("[T.adcPin==String(D32), T.dw[String(D14)]]")).join() === "true,0");
    await connect(CONTACT);
    check("XIAO : appairage au contact accepté", (await write(K.encodePair(OWNER))) === C.RESULT_OK);
    await send("T.pwm=[]");
    await write(K.encodeRing(OWNER, 15));
    await sleep(1100);
    check("XIAO : les LEDs clignotent pendant la sonnerie", (await evalJSON("[T.ledw.indexOf(1)>=0, T.ledw.length%3]")).join() === "true,0");
    check("XIAO : sonnerie sur D1 à 2 900 Hz", JSON.stringify(await evalJSON("[T.pwm[0][0]==String(D1), T.pwm[0][2]]")) === "[true,2900]");
    await write(K.encodeStop());
    check("XIAO : arrêt de la sonnerie, silence et LEDs éteintes", (await state()) === "false,false" && (await ledsOff()));
    await disconnect();
    await send("T.adc=3.3*510/1510/3.3;T.pulses=[];T.pulseVals=[];T.btn()", 600);
    check("XIAO : batterie à 3,3 V (10 %) → flash d'état puis double flash rouge",
      JSON.stringify(await evalJSON("[T.pulses, T.pulseVals]")) === JSON.stringify([[["green", 40], ["red", [40, 150, 40]]], [1, 1]]));
    check("XIAO : aucun scan, aucun timer au repos", (await evalJSON("T.scans")) === 0 && (await timers()) === 0);

    // ════ Mise à jour par la montre : prélude, blocs, contrôle, bascule ══════
    console.log("— mise à jour par la montre —");
    await send('global.KC_BOARD=undefined;global.Bluetooth={print:function(t){T.bt+=t;}};E.reboot=function(){T.reboot++;};');
    const b64 = (off) => LEAN.subarray(off, off + 384).toString("base64");
    const file = (name) => evalJSON('(function(f){return f===undefined?null:[f.length,E.CRC32(f)]})(require("Storage").read(' + JSON.stringify(name) + '))');
    // Installe un firmware « en service » (.bootcde), appairé, puis envoie le prélude comme le fait la montre
    const prepare = async (label, fwFile) => {
      await send('T.upd=false;T.ci();T.timers={};delete global.UPD;T.bt="";T.reboot=0;T.dw={};' +
        'require("Storage").write(".bootcde",require("Storage").read(' + JSON.stringify(fwFile) + '));' +
        'require("Storage").writeJSON("kctag.json",{owner:' + OWNER + '});require("Storage").erase("kctag.new")', 400);
      await noErrors(label + " : firmware en service démarré", 'eval(require("Storage").read(".bootcde"))', 500);
      await send("T.upd=true");
      await noErrors(label + " : prélude accepté", PRELUDE.join("\n\x10"), 600);
      await noErrors(label + " : début du transfert", "UPD.b(" + LEAN.length + ")", 300);
      check(label + " : balise prête, LED bleue clignotante à 200 ms, chien de garde armé",
        (await evalJSON('[T.bt, T.timers[Object.keys(T.timers).filter(function(k){return k[0]=="i"})[0]], Object.keys(T.timers).length]')).join() === "KC:R;,200,2");
    };
    const sendBlocks = async () => {
      for (let off = 0; off < LEAN.length; off += 384) await send('UPD.w(' + off + ',"' + b64(off) + '")', 60);
      await sleep(300);
      return evalJSON("T.bt");
    };
    const acks = "KC:R;" + Array.from({ length: Math.ceil(LEAN.length / 384) }, (_, i) => "KC:A" + i * 384 + ";").join("");
    const OLD = [LEAN.length, MANIFEST.crc];

    // Balise déjà installée (version 0, sans connaissance de la mise à jour), puis balise de la version courante
    let v0 = null;
    try { v0 = cp.execFileSync("git", ["show", V0_COMMIT + ":firmware/puck/dist/kc-tag.js"], { cwd: __dirname, stdio: ["ignore", "pipe", "ignore"] }); } catch (e) {}
    if (!v0) console.log("  (firmware version 0 indisponible : git ou le commit " + V0_COMMIT + " manquent, essai sauté)");
    else await emu.upload("kctag-v0.js", (() => { const f = path.join(require("os").tmpdir(), "kctag-v0-" + process.pid + ".js"); fs.writeFileSync(f, v0); return f; })());
    for (const [label, fwFile] of (v0 ? [["version 0", "kctag-v0.js"]] : []).concat([["version " + FWV, "kctag-dist.js"]])) {
      await prepare(label, fwFile);
      const before = await file(".bootcde");
      check(label + " : chaque bloc est acquitté", (await sendBlocks()) === acks);
      check(label + " : firmware en service intact pendant le transfert", (await file(".bootcde")).join() === before.join());
      await noErrors(label + " : fin du transfert", "UPD.e(" + MANIFEST.crc + ")", 500);
      check(label + " : succès annoncé, .bootcde remplacé par le nouveau firmware, fichier temporaire effacé",
        (await evalJSON("T.bt")).endsWith("KC:OK;") && (await file(".bootcde")).join() === OLD.join() && (await file("kctag.new")) === null);
      check(label + " : LED verte allumée, bleue éteinte", (await evalJSON("[T.dw[String(LED2)],T.dw[String(LED3)],T.dw[String(LED1)]]")).join() === "1,0,0");
      check(label + " : bracelet propriétaire conservé", (await evalJSON('require("Storage").readJSON("kctag.json",1).owner')) === OWNER);
      check(label + " : pas de redémarrage avant 3 s", (await evalJSON("T.reboot")) === 0);
      await sleep(3200);
      check(label + " : redémarrage après 3 s", (await evalJSON("T.reboot")) === 1);
      await send("T.upd=false;T.ci();T.timers={};delete global.UPD");
      await noErrors(label + " : le nouveau firmware démarre", 'eval(require("Storage").read(".bootcde"))', 500);
      check(label + " : après redémarrage, version " + FWV + " publiée et propriétaire inchangé",
        JSON.stringify(await evalJSON("T.adv.manufacturerData")) === JSON.stringify(K.encodeTag(OWNER, C.P1M, FWV)));
    }

    // Données corrompues : le firmware en service reste en place
    await prepare("somme de contrôle fausse", "kctag-dist.js");
    const kept = await file(".bootcde");
    await sendBlocks();
    await send("UPD.e(" + (MANIFEST.crc ^ 1) + ")", 500);
    check("somme de contrôle fausse : échec annoncé, .bootcde intact, fichier temporaire effacé, LED rouge",
      (await evalJSON("T.bt")).endsWith("KC:FC;") && (await file(".bootcde")).join() === kept.join() && (await file("kctag.new")) === null &&
      (await evalJSON("[T.dw[String(LED1)],T.dw[String(LED2)],T.dw[String(LED3)]]")).join() === "1,0,0");
    await sleep(3200);
    check("somme de contrôle fausse : redémarrage sur l'ancien firmware", (await evalJSON("T.reboot")) === 1);

    // Transfert interrompu : 15 s sans bloc
    await prepare("transfert interrompu", "kctag-dist.js");
    await send('UPD.w(0,"' + b64(0) + '")', 200);
    await sleep(14000);
    check("transfert interrompu : rien avant 15 s", (await evalJSON("T.bt")) === "KC:R;KC:A0;");
    await sleep(1500);
    check("transfert interrompu : échec après 15 s sans bloc, .bootcde intact, fichier temporaire effacé, LED rouge",
      (await evalJSON("T.bt")).endsWith("KC:FT;") && (await file(".bootcde")).join() === kept.join() && (await file("kctag.new")) === null &&
      (await evalJSON("T.dw[String(LED1)]")) === 1);
    check("transfert interrompu : un bloc tardif ou une fin tardive ne changent plus rien",
      (await send("UPD.e(" + MANIFEST.crc + ")", 300), (await file(".bootcde")).join() === kept.join()));
  } catch (e) {
    emu.fail(e);
  }
  emu.finish("émulation Puck et XIAO");
});
