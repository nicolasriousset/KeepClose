/*
 * KeepClose — app plein écran
 *   Haut     : mode, batterie de la montre, puis une ligne par balise détectée :
 *              identifiant (fin de l'adresse), distance estimée, signal lissé en dBm, états.
 *              Vert : appairée à portée ; rouge : appairée hors de portée ; bleu : non appairée.
 *   Bas      : grand bouton d'action (identique à BTN1)
 *   Flèche en haut à gauche : retour au cadran (le bouton physique, lui, déclenche l'action)
 *   Réglage « Diagnostic » : remplace la liste par la vue de diagnostic (RSSI des balises, balises vues
 *                 non appairées, réception, liaison, journal des connexions)
 *   Toucher le haut de l'écran : réglages
 */
Bangle.loadWidgets();
Bangle.drawWidgets();

if (!global.KC) { E.showMessage("KeepClose inactif\nRedemarrer la montre"); throw "KC absent"; }
KC.appOpen = true;  // le bouton est géré ici : le code boot ne doit pas doubler l'action

var debug = false, inMenu = false;   // debug : reflet du réglage « Diagnostic », relu à chaque affichage
var R = Bangle.appRect;
var ACTION_Y = R.y + R.h - 50;

// Couleurs des lignes, lisibles sur thème sombre comme sur thème clair (écran à 8 couleurs)
var COL = g.theme.dark ? { ok: "#0f0", out: "#f00", other: "#0ff" }
                       : { ok: "#0a0", out: "#f00", other: "#00f" };

function fmtM(d) { return (d < 10 ? d.toFixed(1) : Math.round(d)) + "m"; }

// Ligne d'une balise : identifiant, puis distance et signal lissé ; balise perdue : dernière distance
// et secondes depuis la dernière trame ; vue de diagnostic : signal brut / lissé
function beaconLine(b) {
  var id = b.addr.substr(12, 5);
  if (KC.update && KC.update.addr === b.addr) return id + " MAJ " + KC.update.pct + "%";
  if (debug) return id + " " + (b.rssi === null ? "--" : b.rssi) + "/" + (b.ema === null ? "--" : Math.round(b.ema));
  if (b.dist !== null) return id + " " + fmtM(b.dist) + " " + Math.round(b.ema) + flags(b);
  if (b.lastDist === null || b.lastDist === undefined) return id + " hors portee" + flags(b);
  return id + " ~" + fmtM(b.lastDist) + " " + Math.round(b.age / 1000) + "s" + flags(b);
}

function flags(b) {
  // SON : la balise sonne ; "..." : connexion en cours vers la balise à faire sonner
  return (b.ringing ? " SON" : b.ringPending ? " ..." : "") + (b.snoozed ? " zZ" : "") + (b.reached ? " OK" : "");
}

var LABELS = { disabled: "Desactive", paused: "Pause", resumed: "Reprendre", ringCancelled: "Stop son",
               snoozed: "Silence", ring: "Sonner", noBeacon: "Aucune balise" };

function actionLabel() { return LABELS[KC.core.nextAction(Date.now())]; }

// Vue de diagnostic, sous les lignes des balises : réception, état de la liaison, puis les dernières
// lignes du journal des connexions, repliées à la largeur de l'écran
function drawDiag(y) {
  var lines = [], cols = Math.floor((R.w - 8) / 6), age = KC.frameAge();
  KC.log.forEach(function (l) {
    for (var i = 0; i < l.length; i += cols) lines.push(l.substr(i, cols));
  });
  g.setColor(g.theme.fg).setFont("6x8").setFontAlign(-1, -1);
  // Réception : nombre de trames reçues et ancienneté de la dernière (le scan fonctionne-t-il ?)
  g.drawString("trames " + KC.frames + ", derniere " + (age === null ? "--" : (age / 1000).toFixed(1) + " s"), R.x + 4, y);
  y += 9;
  g.drawString("liaison: " + KC.linkState(), R.x + 4, y);
  y += 10;
  lines.slice(-Math.max(0, Math.floor((ACTION_Y - 2 - y) / 9))).forEach(function (l) {
    g.drawString(l, R.x + 4, y);
    y += 9;
  });
  return y;
}

function draw() {
  if (inMenu) return;
  var s = KC.core.state, list = KC.listAll();
  debug = s.diag;
  g.reset().clearRect(R.x, R.y, R.x2, R.y2);

  g.setFont("Vector", 18).setFontAlign(-1, -1);
  g.drawString((s.mode === "trail" ? "Ti Poucet" : "N.I.C.O.") + (debug ? " dbg" : ""), R.x + 4, R.y + 2);
  g.setFontAlign(1, -1).drawString(E.getBattery() + "%", R.x2 - 4, R.y + 2);

  g.setFontAlign(-1, -1);
  var y = R.y + 26;
  if (!list.length && !debug) g.setFont("Vector", 20).drawString("Aucune balise\nColler 3 s", R.x + 4, y);
  // Une ligne par balise (4 au plus, 3 en vue de diagnostic), dans une même taille de police,
  // réduite si la ligne la plus longue dépasse la largeur de l'écran
  var shown = list.slice(0, debug ? 3 : 4), lines = shown.map(beaconLine), size = 20;
  g.setFont("Vector", size);
  while (size > 13 && lines.some(function (l) { return g.stringWidth(l) > R.w - 8; })) g.setFont("Vector", --size);
  shown.forEach(function (b, i) {
    g.setColor(!b.paired ? COL.other : b.out ? COL.out : COL.ok).drawString(lines[i], R.x + 4, y);
    y += 19;
  });
  y += 2;
  if (debug) y = drawDiag(y);

  g.setColor(g.theme.fg).fillRect(R.x + 4, ACTION_Y, R.x2 - 4, R.y2 - 4);
  var label = actionLabel();
  g.setColor(g.theme.bg).setFont("Vector", 26);
  if (g.stringWidth(label) > R.w - 16) g.setFont("Vector", 20);
  g.setFontAlign(0, 0).drawString(label, (R.x + R.x2) / 2, (ACTION_Y + R.y2) / 2);
}

function act() { KC.action(); draw(); }

function openSettings() {
  var settings = eval(require("Storage").read("keepclose.settings.js"));
  inMenu = true;
  settings(function () { inMenu = false; setupUI(); draw(); });
}

function setupUI() {
  Bangle.setUI({
    mode: "custom",
    back: function () { load(); },   // flèche de retour : cadran
    btn: act,
    touch: function (_, e) {
      if (e.y >= ACTION_Y) act();
      else if (e.y < R.y + 24) openSettings();
    }
  });
}

setupUI();
setInterval(draw, 1000);
KC.on("change", draw);
draw();
