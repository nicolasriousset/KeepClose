/*
 * KeepClose — prélude de mise à jour d'une balise
 * Envoyé par la montre sur la console Bluetooth de la balise (UART Nordic), juste avant le nouveau firmware.
 * Il ne dépend pas du firmware en place : il fonctionne aussi sur une balise qui ignore tout de la mise à jour.
 * La montre appelle ensuite UPD.b(taille), UPD.w(position, bloc en base64) pour chaque bloc, puis UPD.e(crc).
 * Réponses de la balise : KC:R; (prête), KC:A<position>; (bloc écrit), KC:OK; ou KC:F<raison>; (fin).
 *   raisons : T délai de 15 s sans bloc, S taille, C somme de contrôle, W écriture du firmware
 * Le nouveau firmware est écrit dans kctag.new ; .bootcde n'est remplacé qu'une fois le fichier vérifié.
 * kctag.json (bracelet propriétaire) n'est jamais touché.
 * Ce fichier est allégé par build.js en bangle/keepclose/kctagpre.js : une instruction par ligne.
 */
global.UPD = { S: require("Storage"), F: "kctag.new" };
UPD.out = function (t) { Bluetooth.print("KC:" + t + ";"); };
// Chien de garde : 15 s sans bloc → abandon
UPD.arm = function () { if (UPD.wd) clearTimeout(UPD.wd); UPD.wd = setTimeout(function () { UPD.wd = 0; UPD.fin(0, "T"); }, 15000); };
UPD.b = function (size) {
  if (global.piezo) try { piezo(false); } catch (e) {}
  // Sans argument : volontaire, pour arrêter tout ce que l'ancien firmware avait lancé
  clearInterval(); clearTimeout(); clearWatch();
  digitalWrite(LED1, 0); digitalWrite(LED2, 0); digitalWrite(LED3, 0);
  UPD.S.erase(UPD.F);
  if (UPD.S.getFree() < 2 * size + 2048) UPD.S.compact();
  UPD.n = size;
  UPD.bl = setInterval(function () { UPD.t = !UPD.t; digitalWrite(LED3, UPD.t ? 1 : 0); }, 200);
  UPD.arm();
  UPD.out("R");
};
UPD.w = function (pos, d) { UPD.S.write(UPD.F, atob(d), pos, UPD.n); UPD.arm(); UPD.out("A" + pos); };
UPD.e = function (crc) {
  var f = UPD.S.read(UPD.F);
  if (!f || f.length != UPD.n) return UPD.fin(0, "S");
  if (E.CRC32(f) != crc) return UPD.fin(0, "C");
  if (!UPD.S.write(".bootcde", f)) return UPD.fin(0, "W");
  UPD.fin(1);
};
// Fin : vert (succès) ou rouge (échec) pendant 3 s, puis redémarrage
UPD.fin = function (ok, why) {
  if (UPD.done) return;
  UPD.done = 1;
  clearInterval(); clearTimeout();
  UPD.S.erase(UPD.F);
  digitalWrite(LED3, 0); digitalWrite(ok ? LED2 : LED1, 1);
  UPD.out(ok ? "OK" : "F" + why);
  setTimeout(function () { E.reboot(); }, 3000);
};
