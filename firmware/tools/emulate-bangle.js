#!/usr/bin/env node
/*
 * Exécute l'app Bangle.js 2 dans le VRAI interpréteur Espruino (émulateur emscripten du Web IDE),
 * sous Node. Vérifie la compatibilité Espruino du code (syntaxe, API) et rejoue un scénario N.I.C.O.
 * Le BLE n'existe pas dans l'émulateur : NRF.setScan / setAdvertising et Bangle.buzz sont interceptés,
 * et NRF.connect aboutit à une fausse balise animée par la vraie machine d'état (KCC.createTag).
 *
 * Prérequis : le dossier emu/ du dépôt EspruinoWebIDE, par exemple
 *   git clone --depth 1 --filter=blob:none --sparse https://github.com/espruino/EspruinoWebIDE.git
 *   (cd EspruinoWebIDE && git sparse-checkout set emu)
 *
 *   node firmware/tools/emulate-bangle.js <chemin/vers/EspruinoWebIDE/emu>
 */
const fs = require("fs"), path = require("path");
const K = require("../common/kccommon.js");

const APP = path.resolve(__dirname, "../bangle/keepclose");
const meta = JSON.parse(fs.readFileSync(path.join(APP, "metadata.json"), "utf8"));

const FWV = JSON.parse(fs.readFileSync(path.join(APP, "kctagfw.json"), "utf8")).version;

require("./lib/espruino-emu").start(process.argv[2], "emulate-bangle.js").then(async (emu) => {
  const { send, evalJSON, check, noErrors, sleep } = emu, screenshot = emu.screenshot;
  try {
    // ── Installation des fichiers comme le ferait l'App Loader ──────────────
    for (const s of meta.storage) {
      const file = path.join(APP, s.url);
      if (s.evaluate) await send("require('Storage').write(" + JSON.stringify(s.name) + "," + fs.readFileSync(file, "utf8").trim() + ")");
      else await emu.upload(s.name, file);
    }
    const files = await evalJSON('require("Storage").list(/keepclose|kccommon|kctag/)');
    check("fichiers installés : " + files.length + "/" + meta.storage.length, files.length === meta.storage.length, files);

    // ── Interception du matériel absent de l'émulateur ──────────────────────
    await noErrors("interception BLE / vibreur / bouton",
      'global.T={buzz:[],adv:0,scan:null,connects:0,writes:[],reach:true,rssi:-90,fwv:' + FWV + '};' +
      'NRF.setScan=function(cb){T.scan=cb;};' +
      'NRF.setAdvertising=function(){T.adv++;};' +
      'NRF.getAddress=function(){return "11:22:33:44:55:66 random";};' +
      'Bangle.buzz=function(ms){T.buzz.push(ms);return new Promise(function(r){setTimeout(r,ms||200);});};');

    // ── Module partagé, fausse balise, code boot ────────────────────────────
    await noErrors("require('kccommon') dans Espruino", 'var KCC=require("kccommon");print(KCC.crc16("31:32:33:34:35:36:37:38:39"))');
    check("CRC de référence dans Espruino = 0x29B1", (await evalJSON('KCC.crc16("31:32:33:34:35:36:37:38:39")')) === 0x29B1);
    await noErrors("fausse balise connectable",
      'T.tag=KCC.createTag(0);' +
      'T.drop=function(){if(!T.gatt||!T.gatt.connected)return;T.gatt.connected=false;T.tag.onDisconnect();if(T.onDisc)T.onDisc();};' +
      'NRF.connect=function(addr){' +
        'if(!T.reach)return new Promise(function(res,rej){setTimeout(function(){rej("timeout");},20000);});' +
        'T.connects++;' +
        'var g={connected:true,device:{on:function(e,f){T.onDisc=f;}},disconnect:function(){T.drop();},' +
          'getPrimaryService:function(u){if(u.substr(0,3)=="6e4")return Promise.resolve(T.nusSvc(g));return Promise.resolve({getCharacteristic:function(u){return Promise.resolve(u==KCC.C.CMD_UUID?' +
            '{writeValue:function(b){if(!g.connected)return Promise.reject("deconnecte");T.writes.push(b[0]);T.last=T.tag.onCommand(b,T.rssi,Date.now());return Promise.resolve();}}:' +
            '{readValue:function(){return Promise.resolve({getUint8:function(){return T.last=="ok"?0:1;}});}});}});}};' +
        'T.gatt=g;return Promise.resolve(g);};');
    await emu.upload("fake-nus.js", path.join(__dirname, "lib", "fake-nus.js"));
    await noErrors("fausse console Bluetooth de la balise", 'eval(require("Storage").read("fake-nus.js"))', 300);
    await noErrors("keepclose.boot.js s'exécute", 'eval(require("Storage").read("keepclose.boot.js"))', 600);
    check("objet global KC créé, état 'none'", (await evalJSON("KC.status()")) === "none");
    check("scan démarré", await evalJSON("typeof T.scan") === "function");

    // ── Scénario : appairage par contact, confirmé par la balise ────────────
    const TAG = "aa:bb:cc:dd:ee:01 random";
    const OWN = K.crc16("11:22:33:44:55:66 random");
    const frame = (rssi) => 'T.scan({id:"' + TAG + '",rssi:' + rssi + ',manufacturer:0xFFFF,manufacturerData:KCC.encodeTag(T.tag.state.owner,KCC.C.P1M,T.fwv)})';
    const tagState = () => evalJSON("[T.tag.isRinging(Date.now()),!!(T.gatt&&T.gatt.connected)]").then((a) => a.join());
    await send("T.rssi=" + (K.C.TAG_PAIRING_RSSI + 5));
    await noErrors("trames au contact", "var iv=setInterval(function(){" + frame(-30) + "},100)", 4200);
    await send("clearInterval(iv)");
    check("module de liaison chargé, la balise a adopté le bracelet", (await evalJSON("T.tag.state.owner")) === OWN);
    check("balise appairée après 3 s de contact et accord de la balise", (await evalJSON('KC.core.isPaired("' + TAG + '")')) === true);
    check("état 'pairing' (vert 5 s)", (await evalJSON("KC.status()")) === "pairing");
    await sleep(2000);
    check("3 vibrations de confirmation", JSON.stringify(await evalJSON("T.buzz.slice(0,3)")) === "[100,100,100]", await evalJSON("T.buzz"));
    check("keepclose.json persisté", (await evalJSON('require("Storage").readJSON("keepclose.json").paired')).length === 1);
    check("connexion fermée après l'appairage", (await tagState()) === "false,false");

    // ── Alerte : balise à 8 m (périmètre par défaut 5 m) ────────────────────
    const at = (d) => Math.round(K.C.P1M - 10 * K.C.PATH_LOSS_N * Math.log10(d));
    await send("T.rssi=-90;T.buzz=[];var iv=setInterval(function(){" + frame(at(8)) + "},100)");
    await sleep(6000);   // le RSSI lissé part du « contact » : ~3 s pour sortir du périmètre
    check("état 'out' à 8 m", (await evalJSON("KC.status()")) === "out");
    check("vibrations d'alerte 200 ms", (await evalJSON("T.buzz.filter(function(m){return m==200}).length")) >= 2);
    check("aucune connexion pour une simple alerte", (await evalJSON("T.connects")) === 1);

    // ── Limite de portée : une trame isolée n'interrompt pas l'alerte ───────
    await send("clearInterval(iv);T.buzz=[]");
    for (let i = 0; i < 3; i++) { await send(frame(at(1))); await sleep(3800); }
    check("trames isolées (1 toutes les 4 s) : toujours hors de portée, alerte ininterrompue",
      (await evalJSON("[KC.status(), T.buzz.filter(function(m){return m==200}).length>=9]")).join() === "out,true",
      await evalJSON("[KC.status(), T.buzz.length]"));
    await send("var iv=setInterval(function(){" + frame(at(8)) + "},100)");
    await sleep(1500);

    // ── Bouton physique (D7) ────────────────────────────────────────────────
    check("les vibrations seules ne déclenchent aucune action", (await evalJSON('KC.core.nextAction(Date.now())')) === "snoozed");
    await noErrors("montre verrouillée pendant l'alerte", "Bangle.setLocked(true)", 400);
    await emu.press();
    check("montre verrouillée : un seul appui déverrouille et met l'alerte en sourdine",
      (await evalJSON('[KC.core.nextAction(Date.now()), Bangle.isLocked()]')).join() === "ring,false");
    await send("T.buzz=[]");
    await sleep(2500);
    check("silence après snooze", (await evalJSON("T.buzz.length")) === 0);
    await send("T.buzz=[]");
    await emu.press();
    check("bouton hors alerte : aucune action", (await evalJSON("[T.buzz.length, T.connects]")).join() === "0,1");

    // ── Sonnerie par connexion ──────────────────────────────────────────────
    await noErrors("sonnerie (action depuis l'app)", "KC.action()", 900);
    check("la balise sonne, connexion gardée ouverte", (await tagState()) === "true,true");
    check("sonnerie établie visible pour l'app", (await evalJSON("KC.list()[0].ringing")) === true);
    await emu.press();
    await sleep(500);
    check("bouton pendant la sonnerie : arrêt et déconnexion", (await tagState()) === "false,false");
    check("commande d'arrêt envoyée", (await evalJSON("T.writes.indexOf(0)>=0")) === true);
    await send("T.reach=false;T.buzz=[]");
    await noErrors("sonnerie vers une balise injoignable", "KC.action()", 300);
    check("connexion en cours signalée à l'app", (await evalJSON("KC.list()[0].ringPending")) === true,
      await evalJSON("[KC.core.state.ringAddr,KC.core.state.ringOn,KC.linkState(),T.reach,KC.log.slice(-5)]"));
    await sleep(8500);
    check("échec au bout de 8 s : vibration longue, sonnerie abandonnée",
      (await evalJSON("[T.buzz.indexOf(800)>=0, KC.core.nextAction(Date.now())]")).join() === "true,ring");
    await sleep(12500);   // la tentative de connexion se solde, la liaison se libère
    // Annulation pendant que la connexion est encore en cours d'ouverture (balise toujours injoignable)
    await noErrors("sonnerie lancée vers la balise injoignable", "KC.action()", 400);
    const cancel = await noErrors("annulation pendant l'ouverture de la connexion : aucune erreur", "KC.action()", 600);
    check("sonnerie annulée proprement, liaison sans opération en cours",
      (await evalJSON("[KC.core.nextAction(Date.now()), KC.linkState()]")).join() === "ring,tentative en attente", await evalJSON("[KC.core.nextAction(Date.now()), KC.linkState()]"));
    await sleep(21000);   // la tentative abandonnée finit par se solder
    await send("T.reach=true");
    await noErrors("sonnerie puis perte de connexion", "KC.action()", 900);
    await noErrors("perte de connexion", "T.drop()", 600);
    check("connexion perdue : balise silencieuse, sonnerie terminée",
      (await tagState()) + "," + (await evalJSON("KC.core.nextAction(Date.now())")) === "false,false,ring");
    check("le bracelet n'émet aucune trame KeepClose", (await evalJSON("T.adv")) === 0);

    // ── Deux types de balise à la même distance : un Puck.js (sans référence) et un XIAO (-67 dBm) ──
    const other = (id, rssi, ref) => 'T.scan({id:"' + id + '",rssi:' + rssi + ',manufacturer:0xFFFF,manufacturerData:KCC.encodeTag(0' + (ref === undefined ? '' : ',' + ref) + ')})';
    const at3x = Math.round(-67 - 10 * K.C.PATH_LOSS_N * Math.log10(3));
    await noErrors("trames d'un Puck.js et d'un XIAO à 3 m", other("aa:00:00:00:00:01 random", at(3)) + ";" + other("aa:00:00:00:00:02 random", at3x, -67), 400);
    const mixed = await evalJSON('KC.listAll().filter(function(b){return b.addr.substr(0,5)=="aa:00"}).map(function(b){return [b.rssi,Math.round(b.dist)]})');
    check("Puck.js et XIAO à 3 m : même distance affichée, le XIAO reçu 8 dB plus fort",
      mixed.length === 2 && mixed[0][1] === 3 && mixed[1][1] === 3 && Math.abs(mixed[0][0] - mixed[1][0]) === 8);
    await sleep(K.C.ALIVE_MS + 1000);   // ces deux balises ne sont plus mesurées : elles sortent de l'affichage
    check("balises muettes retirées de la liste", (await evalJSON('KC.listAll().length')) === 1);

    // ── Widget, app, réglages ───────────────────────────────────────────────
    await noErrors("widget chargé et dessiné", "Bangle.loadWidgets();Bangle.drawWidgets();WIDGETS.keepclose.draw()", 400);
    // Une balise non appairée (ici un autre émetteur KeepClose) a sa propre ligne, après les balises appairées
    await send('var iv2=setInterval(function(){T.scan({id:"c0:ff:ee:00:be:ef random",rssi:-58,manufacturer:0xFFFF,manufacturerData:KCC.encodeTag(0)});},200)', 1500);
    await noErrors("app plein écran", 'eval(require("Storage").read("keepclose.app.js"))', 1200);
    check("app : une ligne par balise, la non appairée en dernier",
      (await evalJSON('KC.listAll().map(function(b){return b.addr.substr(12,5)+(b.paired?" appairee":" autre")})')).join() === "ee:01 appairee,be:ef autre");
    check("app : lignes avec identifiant, distance et signal",
      /^ee:01 \d+(\.\d)?m -\d+ zZ\|be:ef \d+(\.\d)?m -\d+$/.test((await evalJSON("KC.listAll().map(beaconLine)")).join("|")),
      await evalJSON("KC.listAll().map(beaconLine)"));
    screenshot("1-app-alerte-snoozee");
    await noErrors("app : bouton d'action tactile → sonnerie", 'Bangle.emit("touch",1,{x:88,y:160,type:0})', 1300);
    check("app : la balise sonne", (await tagState()) === "true,true",
      await evalJSON("[KC.core.state.ringAddr,KC.core.state.ringOn,KC.linkState(),KC.core.nextAction(Date.now()),KC.log.slice(-5)]"));
    await sleep(1100);   // laisse l'app se redessiner
    screenshot("2-app-sonnerie");
    check("app ouverte : le code boot ne double pas l'action", (await evalJSON("KC.appOpen")) === true);
    await emu.press();
    await sleep(500);
    check("app : le bouton physique exécute l'action (arrêt de la sonnerie) sans fermer l'app",
      (await tagState()) + "," + (await evalJSON("typeof actionLabel")) === "false,false,function");
    await noErrors("app : un glissement ne change pas de vue", 'Bangle.emit("swipe",1,0)', 1200);
    check("vue normale conservée après un glissement", (await evalJSON("debug")) === false);
    await noErrors("réglage Diagnostic activé", "KC.setDiag(true)", 1200);
    check("vue de diagnostic affichée et réglage persisté",
      (await evalJSON("[debug, KC.core.toJSON().diag]")).join() === "true,true");
    check("vue de diagnostic : mêmes balises, signal brut / lissé",
      /^ee:01 -\d+\/-\d+\|be:ef -58\/-58$/.test((await evalJSON("KC.listAll().map(beaconLine)")).join("|")),
      await evalJSON("KC.listAll().map(beaconLine)"));
    screenshot("3-app-debug");
    await send("clearInterval(iv2)");
    await noErrors("app relancée", 'eval(require("Storage").read("keepclose.app.js"))', 1300);
    check("vue de diagnostic toujours active après relance de l'app", (await evalJSON("debug")) === true);
    await noErrors("réglages ouverts depuis l'app (haut de l'écran)", 'Bangle.emit("touch",1,{x:88,y:30,type:0})', 1500);
    screenshot("4-reglages");
    await noErrors("réglages : mode Ti Poucet", 'KC.setMode("trail")', 300);
    await noErrors("réglages : périmètre 2 m", "KC.setPerimeter(2)", 300);
    check("périmètre persisté", (await evalJSON("KC.core.toJSON().perimeter")) === 2);
    check("mode Ti Poucet persisté", (await evalJSON("KC.core.toJSON().mode")) === "trail");
    await noErrors("Ti Poucet : la balise visée sonne", "0", 2500);
    check("Ti Poucet : connexion ouverte vers la balise visée", (await tagState()) === "true,true");
    await send("clearInterval(iv)");   // la désactivation arrête le scan : plus de trames à injecter
    await noErrors("réglages : désactivation", "KC.setEnabled(false)", 600);
    check("état 'off', connexion fermée, balise silencieuse", (await evalJSON("KC.status()")) + "," + (await tagState()) === "off,false,false");

    const mem = await evalJSON("process.memory()");
    console.log("Mémoire : " + mem.usage + "/" + mem.total + " blocs utilisés");
    check("mémoire < 50 % après app + widget", mem.usage < mem.total / 2, mem);

    check("réglage Diagnostic mémorisé sur la montre", (await evalJSON('require("Storage").readJSON("keepclose.json").diag')) === true);
    await noErrors("flèche de retour du menu des réglages : retour à l'app", 'Bangle.emit("touch",1,{x:12,y:12,type:0})', 1500);
    check("l'app est toujours ouverte après la sortie du menu", (await evalJSON("[typeof actionLabel, inMenu]")).join() === "function,false");

    // ── Mise à jour d'une balise par la montre, au contact ──────────────────────
    // Premier appairage d'une balise ancienne (version 0) : appairée, puis mise à jour
    const untilIdle = async (maxMs) => {
      let pct = 0, line = "";
      for (let t = 0; t < maxMs; t += 400) {
        const u = await evalJSON("[KC.update&&KC.update.pct, KC.linkState(), KC.update?beaconLine(KC.listAll()[0]):'']");
        if (u[0] === null && u[1] === "libre") return { pct, line };
        if (u[0] > pct) { pct = u[0]; line = u[2]; }
        if (pct > 30 && pct < 80 && !untilIdle.shot) { untilIdle.shot = true; await sleep(1100); screenshot("6-app-mise-a-jour"); }
        await sleep(400);
      }
      throw new Error("mise à jour toujours en cours après " + maxMs + " ms : " + JSON.stringify(await evalJSON("[KC.update,KC.linkState(),KC.log.slice(-4)]")));
    };
    // Attend le début d'une mise à jour (contact de 3 s, puis appairage éventuel)
    const started = async () => {
      for (let t = 0; t < 9000; t += 200) { if (await evalJSON("!!KC.update")) return true; await sleep(200); }
      return false;
    };
    const modeBefore = await evalJSON("KC.core.state.mode");
    await noErrors("balise neuve de version 0, tenue au contact",
      'KC.setMode("nico");KC.setEnabled(true);KC.forget();T.tag=KCC.createTag(0);T.rssi=-40;T.fwv=0;T.nusReset("ok");T.buzz=[];T.connects=0;' +
      'var ivu=setInterval(function(){' + frame(-30) + '},100)', 500);
    await started();
    check("balise appairée, puis mise à jour lancée sur une seconde connexion",
      (await evalJSON("[KC.core.isPaired(" + JSON.stringify(TAG) + "), !!KC.update, KC.core.isUpdating(" + JSON.stringify(TAG) + "), T.connects]")).join() === "true,true,true,2",
      await evalJSON("[KC.update,KC.linkState(),T.connects,KC.log.slice(-5)]"));
    const done = await untilIdle(90000);
    check("progression affichée sur la ligne de la balise : « MAJ xx% »", /^ee:01 MAJ \d+%$/.test(done.line) && done.pct > 0, done);
    check("firmware reçu complet et intact par la balise, prélude envoyé, écritures de 20 octets au plus",
      (await evalJSON('[T.nus.end, T.nus.pre>5, T.nus.max, T.nus.got.length==require("Storage").read("kctagfw").length, E.CRC32(T.nus.got)==E.CRC32(require("Storage").read("kctagfw"))]')).join() === "true,true,20,true,true",
      await evalJSON("[T.nus.end,T.nus.pre,T.nus.max,T.nus.got.length,T.nus.blocks]"));
    await sleep(1500);   // les vibrations se suivent sans se mélanger
    check("vibrations : 3 (appairage), 2 (début de mise à jour), 3 (succès)", (await evalJSON("T.buzz")).join() === "100,100,100,100,100,100,100,100", await evalJSON("T.buzz"));
    check("fin de mise à jour : état rendu, connexion fermée, journal",
      (await evalJSON("[KC.core.isUpdating(" + JSON.stringify(TAG) + "), T.gatt.connected, KC.log.join('|').indexOf('maj ee:01 ok')>=0]")).join() === "false,false,true");
    await sleep(4000);
    check("balise toujours posée : pas de nouvelle mise à jour sans rompre le contact", (await evalJSON("[!!KC.update, T.connects]")).join() === "false,2");
    // Balise à jour : rien ne se passe
    await send("clearInterval(ivu);T.fwv=" + FWV + ";" + frame(at(1)) + ";ivu=setInterval(function(){" + frame(-30) + "},100)", 4300);
    check("balise à jour reposée contre la montre : aucune mise à jour", (await evalJSON("[!!KC.update, T.connects]")).join() === "false,2");
    // Accusé manquant, puis connexion perdue : échec signalé par une vibration longue
    for (const [mode, label, maxMs] of [["noack", "accusé manquant", 30000], ["drop", "connexion perdue", 20000]]) {
      await send("clearInterval(ivu);T.fwv=0;T.nusReset(" + JSON.stringify(mode) + ");T.buzz=[];" + frame(at(1)) + ";ivu=setInterval(function(){" + frame(-30) + "},100)", 300);
      check(label + " : mise à jour lancée", await started(), await evalJSON("KC.log.slice(-4)"));
      await untilIdle(maxMs);
      await sleep(1500);
      check(label + " : échec, 2 vibrations courtes puis 1 longue, connexion fermée, balise de nouveau surveillée",
        (await evalJSON("[T.buzz.join(), T.gatt.connected, KC.core.isUpdating(" + JSON.stringify(TAG) + "), T.nus.end]")).join("/") === "100,100,1000/false/false/",
        await evalJSON("[T.buzz,T.gatt.connected,T.nus.blocks,KC.log.slice(-4)]"));
    }
    await send("clearInterval(ivu);KC.setMode(" + JSON.stringify(modeBefore) + ")");

    // ── Flèche de retour (en dernier : elle recharge la montre et efface cet environnement de test) ──
    screenshot("5-app-fleche-retour");
    await send('Bangle.emit("touch",1,{x:12,y:12,type:0})', 2500);
    check("flèche de retour de l'app : l'app est fermée", (await evalJSON('typeof actionLabel')) === "undefined");
  } catch (e) {
    emu.fail(e);
  }
  emu.finish("émulation Bangle");
});
