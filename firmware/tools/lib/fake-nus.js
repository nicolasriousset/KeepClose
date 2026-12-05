// Fausse console Bluetooth (UART Nordic) d'une balise, pour emulate-bangle.js : exécuté dans l'émulateur.
// Reçoit les lignes écrites par la montre, répond comme le prélude de mise à jour (puck/kc-update-prelude.js),
// et reconstitue le firmware reçu pour en vérifier la taille et la somme de contrôle.
//   T.nus.mode : "ok" | "noack" (le 4e bloc reste sans accusé) | "drop" (connexion perdue au 4e bloc)
T.nusReset = function (mode) { T.nus = { line: "", got: "", mode: mode, blocks: 0, pre: 0, max: 0, size: 0, end: null }; };
T.nusReset("ok");
T.say = function (t) {
  setTimeout(function () {
    if (T.nusCb && T.gatt.connected) T.nusCb({ target: { value: new DataView(E.toArrayBuffer(t)) } });
  }, t.substr(0, 4) == "KC:A" ? 250 : 5);   // accusés lents : le transfert dure quelques secondes, comme sur le matériel
};
T.nusLine = function (l) {
  if (l.indexOf("UPD.b(") >= 0) { T.nus.size = parseInt(l.split("UPD.b(")[1]); T.nus.got = ""; T.say("KC:R;"); }
  else if (l.indexOf("UPD.w(") >= 0) {
    a = l.split("UPD.w(")[1];
    T.nus.got += atob(a.split('"')[1]);
    T.nus.blocks++;
    if (T.nus.blocks == 4 && T.nus.mode == "drop") return T.drop();
    if (T.nus.blocks == 4 && T.nus.mode == "noack") return;
    T.say("KC:A" + parseInt(a) + ";");
  } else if (l.indexOf("UPD.e(") >= 0) {
    T.nus.end = T.nus.got.length == T.nus.size && E.CRC32(T.nus.got) == parseFloat(l.split("UPD.e(")[1]);
    T.say(T.nus.end ? "KC:OK;" : "KC:FC;");
  } else T.nus.pre++;
};
T.nusSvc = function (g) {
  return { getCharacteristic: function (u) {
    return Promise.resolve(u.substr(0, 8) == "6e400003" ?
      { on: function (e, f) { T.nusCb = f; }, startNotifications: function () { return Promise.resolve(); } } :
      { writeValue: function (c) {
        if (!g.connected) return Promise.reject("deconnecte");
        var i;
        T.nus.max = Math.max(T.nus.max, c.length);
        T.nus.line += c;
        while ((i = T.nus.line.indexOf("\n")) >= 0) { var a = T.nus.line.substr(0, i); T.nus.line = T.nus.line.substr(i + 1); T.nusLine(a); }
        return Promise.resolve();
      } });
  } };
};
