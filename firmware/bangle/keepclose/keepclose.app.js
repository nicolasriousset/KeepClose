/*
 * KeepClose — app plein écran
 *   Haut     : mode, batterie de la montre, balises triées par distance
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

// Distance estimée ; balise perdue : dernière estimation + secondes depuis la dernière trame
function fmtDist(b) {
  if (b.dist !== null) return b.dist.toFixed(1) + " m";
  if (b.lastDist === null || b.lastDist === undefined) return "hors portee";
  return "~" + b.lastDist.toFixed(1) + "m " + Math.round(b.age / 1000) + "s";
}

function flags(b) {
  // SON : la balise sonne ; "..." : connexion en cours vers la balise à faire sonner
  return (b.ringing ? " SON" : b.ringPending ? " ..." : "") + (b.snoozed ? " zZ" : "") + (b.reached ? " OK" : "");
}

var LABELS = { disabled: "Desactive", paused: "Pause", resumed: "Reprendre", ringCancelled: "Stop son",
               snoozed: "Silence", ring: "Sonner", noBeacon: "Aucune balise" };

function actionLabel() { return LABELS[KC.core.nextAction(Date.now())]; }

// Vue débogage : balises vues mais non appairées (fin d'adresse + RSSI brut, seuil de contact rappelé),
// puis les dernières lignes du journal des connexions, repliées à la largeur de l'écran
function drawDiag(y) {
  var lines = [], cols = Math.floor((R.w - 8) / 6), age = KC.frameAge();
  // Balises vues mais non appairées, la plus forte d'abord (3 au plus)
  var seen = KC.seen().filter(function (b) { return !b.paired; })
    .sort(function (a, b) { return b.rssi - a.rssi; }).slice(0, 3);
  KC.log.forEach(function (l) {
    for (var i = 0; i < l.length; i += cols) lines.push(l.substr(i, cols));
  });
  g.setColor(g.theme.fg).setFont("6x8").setFontAlign(-1, -1);
  // Réception : nombre de trames reçues et ancienneté de la dernière (le scan fonctionne-t-il ?)
  g.drawString("trames " + KC.frames + ", derniere " + (age === null ? "--" : (age / 1000).toFixed(1) + " s"), R.x + 4, y);
  y += 9;
  g.drawString("liaison: " + KC.linkState(), R.x + 4, y);
  y += 10;
  // Toujours affichées, avant le journal : sinon les lignes du journal les chassaient de l'écran
  seen.forEach(function (b) {
    g.drawString(b.addr.substr(12, 5) + " " + b.rssi + "dBm non appairee", R.x + 4, y);
    y += 9;
  });
  lines.slice(-Math.max(0, Math.floor((ACTION_Y - 2 - y) / 9))).forEach(function (l) {
    g.drawString(l, R.x + 4, y);
    y += 9;
  });
  return y;
}

function draw() {
  if (inMenu) return;
  var s = KC.core.state, list = KC.list();
  debug = s.diag;
  g.reset().clearRect(R.x, R.y, R.x2, R.y2);

  g.setFont("Vector", 18).setFontAlign(-1, -1);
  g.drawString((s.mode === "trail" ? "Ti Poucet" : "N.I.C.O.") + (debug ? " dbg" : ""), R.x + 4, R.y + 2);
  g.setFontAlign(1, -1).drawString(E.getBattery() + "%", R.x2 - 4, R.y + 2);

  g.setFontAlign(-1, -1);
  var y = R.y + 26;
  if (!list.length && !debug) g.setFont("Vector", 20).drawString("Aucune balise\nColler 3 s", R.x + 4, y);
  list.slice(0, 4).forEach(function (b) {
    var line = debug
      ? b.addr.substr(12, 5) + " " + (b.rssi === null ? "--" : b.rssi) + "/" + (b.ema === null ? "--" : Math.round(b.ema))
      : fmtDist(b) + flags(b);
    g.setColor(b.out ? "#f00" : "#0a0").setFont("Vector", debug ? 18 : 22).drawString(line, R.x + 4, y);
    y += 24;
  });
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
