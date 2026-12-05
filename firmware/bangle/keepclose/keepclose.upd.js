/*
 * KeepClose — transfert du firmware balise (Bangle.js 2)
 * Chargé par keepclose.link.js le temps d'une mise à jour, sur une connexion déjà ouverte :
 *   eval(Storage.read("keepclose.upd.js"))(gatt, { progress(pct), ready(), step(texte) })
 * Retourne une promesse, tenue quand la balise a vérifié et installé le firmware, rompue sinon.
 *
 * Le transfert passe par la console Bluetooth de la balise (UART Nordic) : la montre y envoie d'abord
 * le prélude (fichier « kctagpre »), qui ne dépend pas du firmware en place, puis le firmware (« kctagfw »)
 * par blocs de 384 octets en base64. Chaque bloc attend l'accusé de la balise ; voir puck/kc-update-prelude.js.
 * La taille et la somme de contrôle annoncées sont celles du fichier réellement présent sur la montre.
 */
(function (gatt, cb) {
  var S = require("Storage");
  var NUS = "6e400001-b5a3-f393-e0a9-e50e24dcca9e";
  var BLOCK = 384, ACK_MS = 10000, READY_MS = 20000;   // READY_MS : la balise peut compacter sa mémoire flash
  var size = S.read("kctagfw").length, crc = E.CRC32(S.read("kctagfw"));
  var svc, rx, buf = "", want = null, timer;

  // Réponses de la balise : "KC:<mot>;" — R prête, A<position> bloc écrit, OK installé, F<raison> échec
  function check() {
    if (!want) return;
    var w = want, f = buf.indexOf("KC:F");
    if (buf.indexOf("KC:" + w.tok + ";") >= 0) { want = null; clearTimeout(timer); buf = ""; w.res(); }
    else if (f >= 0 && buf.indexOf(";", f) >= 0) { want = null; clearTimeout(timer); w.rej("refus " + buf.substr(f + 3, 2)); }
    else if (buf.length > 300) buf = buf.substr(-80);
  }
  function onData(e) {
    var v = new Uint8Array(e.target.value.buffer);
    for (var i = 0; i < v.length; i++) buf += String.fromCharCode(v[i]);
    check();
  }
  function expect(tok, ms) {
    return new Promise(function (res, rej) {
      want = { tok: tok, res: res, rej: rej };
      timer = setTimeout(function () { want = null; rej("sans reponse " + tok); }, ms);
      check();
    });
  }
  // Écriture par tranches de 20 octets, l'une après l'autre
  function send(str) {
    var i = 0;
    return new Promise(function (res, rej) {
      function next() {
        if (i >= str.length) return res();
        var c = str.substr(i, 20);
        i += 20;
        rx.writeValue(c).then(next, rej);
      }
      next();
    });
  }
  function block(pos) {
    cb.progress(Math.min(99, Math.floor(pos * 100 / size)));
    if (pos >= size) {
      cb.step("controle");
      return send("\x10UPD.e(" + crc + ")\n").then(function () { return expect("OK", ACK_MS); });
    }
    return send('\x10UPD.w(' + pos + ',"' + btoa(S.read("kctagfw", pos, BLOCK)) + '")\n')
      .then(function () { return expect("A" + pos, ACK_MS); })
      .then(function () { return block(pos + BLOCK); });
  }

  cb.step("console");
  return gatt.getPrimaryService(NUS).then(function (s) {
    svc = s;
    return svc.getCharacteristic("6e400003-b5a3-f393-e0a9-e50e24dcca9e");
  }).then(function (tx) {
    tx.on("characteristicvaluechanged", onData);
    return tx.startNotifications();
  }).then(function () {
    return svc.getCharacteristic("6e400002-b5a3-f393-e0a9-e50e24dcca9e");
  }).then(function (c) {
    rx = c;
    cb.step("prelude");
    // \x10 en tête de chaque ligne : la console de la balise n'en renvoie pas l'écho
    return send("\x10" + S.read("kctagpre").trim().split("\n").join("\n\x10") + "\n\x10UPD.b(" + size + ")\n");
  }).then(function () {
    return expect("R", READY_MS);
  }).then(function () {
    cb.ready();
    cb.step("blocs");
    return block(0);
  }).then(function () {
    cb.progress(100);
  });
})
