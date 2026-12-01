/*
 * KeepClose — app plein écran
 *   Haut     : mode, batterie de la montre, balises triées par distance
 *   Bas      : grand bouton d'action (identique à BTN1)
 *   Glisser ← → : bascule vue normale / vue débogage RSSI (calibration)
 *   Toucher le haut de l'écran : réglages
 */
Bangle.loadWidgets();
Bangle.drawWidgets();

if (!global.KC) { E.showMessage("KeepClose inactif\nRedemarrer la montre"); throw "KC absent"; }
KC.appOpen = true;  // le bouton est géré ici : le code boot ne doit pas doubler l'action

var debug = false, inMenu = false;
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

function draw() {
  if (inMenu) return;
  var s = KC.core.state, list = KC.list();
  g.reset().clearRect(R.x, R.y, R.x2, R.y2);

  g.setFont("Vector", 18).setFontAlign(-1, -1);
  g.drawString((s.mode === "trail" ? "Ti Poucet" : "N.I.C.O.") + (debug ? " dbg" : ""), R.x + 4, R.y + 2);
  g.setFontAlign(1, -1).drawString(E.getBattery() + "%", R.x2 - 4, R.y + 2);

  g.setFontAlign(-1, -1);
  var y = R.y + 26;
  if (!list.length) g.setFont("Vector", 20).drawString("Aucune balise\nColler 3 s", R.x + 4, y);
  list.slice(0, 4).forEach(function (b) {
    var line = debug
      ? b.addr.substr(12, 5) + " " + (b.rssi === null ? "--" : b.rssi) + "/" + (b.ema === null ? "--" : Math.round(b.ema))
      : fmtDist(b) + flags(b);
    g.setColor(b.out ? "#f00" : "#0a0").setFont("Vector", debug ? 18 : 22).drawString(line, R.x + 4, y);
    y += 24;
  });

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
    btn: act,
    touch: function (_, e) {
      if (e.y >= ACTION_Y) act();
      else if (e.y < R.y + 24) openSettings();
    },
    swipe: function (dir) { if (dir) { debug = !debug; draw(); } }
  });
}

setupUI();
setInterval(draw, 1000);
KC.on("change", draw);
draw();
