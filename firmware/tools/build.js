#!/usr/bin/env node
/*
 * KeepClose — génération des fichiers installables (Node, sans dépendance)
 *
 *   node firmware/tools/build.js
 *
 *   1. firmware/bangle/keepclose/kccommon.js   ← copie de firmware/common/kccommon.js
 *   2. firmware/bangle/keepclose/app.png       ← icône App Loader (48×48)
 *      firmware/bangle/keepclose/app-icon.js   ← même icône, format image Espruino
 *   3. firmware/puck/dist/kc-tag.js            ← firmware balise, kccommon inliné
 *      (sans les sections « @bracelet-only » de kccommon.js)
 *   4. firmware/bangle/keepclose/kctagfw.txt   ← le même firmware, allégé : la montre le transfère aux balises
 *      firmware/bangle/keepclose/kctagfw.json  ← { version, size, crc } (CRC32, comme E.CRC32 d'Espruino)
 *      firmware/bangle/keepclose/kctagpre.txt ← prélude de mise à jour allégé (puck/kc-update-prelude.js)
 *
 * Les sorties sont commitées : le build est déterministe (relancer = aucun diff).
 */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const ROOT = path.resolve(__dirname, "..");
const COMMON = path.join(ROOT, "common", "kccommon.js");
const BANGLE = path.join(ROOT, "bangle", "keepclose");
const PUCK_SRC = path.join(ROOT, "puck", "kc-tag.js");
const PUCK_DIST = path.join(ROOT, "puck", "dist", "kc-tag.js");
const HEADER = "// FICHIER GÉNÉRÉ par firmware/tools/build.js — ne pas modifier à la main\n";

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const prev = fs.existsSync(file) ? fs.readFileSync(file) : null;
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
  if (prev && prev.equals(buf)) return console.log("  inchangé  " + path.relative(ROOT, file));
  fs.writeFileSync(file, buf);
  console.log("  écrit     " + path.relative(ROOT, file));
}

// ── 1. Module partagé pour la Bangle ─────────────────────────────────────────
const common = fs.readFileSync(COMMON, "utf8").replace(/\r\n/g, "\n");
write(path.join(BANGLE, "kccommon.js"), HEADER + common);

// ── 2. Icône : anneau (bracelet) + point central (balise) ────────────────────
const W = 48;
const on = (x, y) => {
  const r = Math.hypot(x - 23.5, y - 23.5);
  return (r >= 16 && r <= 21) || r <= 6;
};
// Image Espruino : [largeur, hauteur, bpp] + bits ligne par ligne, MSB en premier
const bits = [];
for (let y = 0; y < W; y++)
  for (let x = 0; x < W; x += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b++) if (on(x + b, y)) byte |= 0x80 >> b;
    bits.push(byte);
  }
const img = Buffer.from([W, W, 1].concat(bits));
write(path.join(BANGLE, "app-icon.js"), 'atob("' + img.toString("base64") + '")\n');

// PNG 48×48 niveaux de gris 1 bit (pixel allumé = noir)
function crc32(buf) {
  let c, crc = 0xFFFFFFFF;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xFF;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(W, 4);
ihdr[8] = 1; ihdr[9] = 0; // 1 bit, niveaux de gris
const raw = [];
for (let y = 0; y < W; y++) {
  raw.push(0); // filtre "none"
  for (let i = 0; i < W / 8; i++) raw.push(~bits[y * (W / 8) + i] & 0xFF);
}
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
  chunk("IHDR", ihdr),
  chunk("IDAT", zlib.deflateSync(Buffer.from(raw), { level: 9 })),
  chunk("IEND", Buffer.alloc(0))
]);
write(path.join(BANGLE, "app.png"), png);

/*
 * Allègement prudent : retire les commentaires, l'indentation et les lignes vides, rien d'autre.
 * Un petit lexeur préserve le contenu des chaînes et des expressions régulières.
 */
function strip(code) {
  let out = "", i = 0, last = "";   // last : dernier caractère significatif, pour distinguer division et regex
  const n = code.length;
  while (i < n) {
    const c = code[i], d = code[i + 1];
    if (c === "/" && d === "/") { while (i < n && code[i] !== "\n") i++; continue; }
    if (c === "/" && d === "*") { i = code.indexOf("*/", i + 2) + 2; if (i < 2) throw new Error("commentaire non fermé"); continue; }
    if (c === '"' || c === "'" || c === "`" || (c === "/" && (last === "" || "(,=:[!&|?{};\n".includes(last)))) {
      let j = i + 1, cls = false;
      for (; j < n; j++) {
        if (code[j] === "\\") { j++; continue; }
        if (c === "/") { if (code[j] === "[") cls = true; else if (code[j] === "]") cls = false; else if (code[j] === "/" && !cls) break; }
        else if (code[j] === c) break;
        if (code[j] === "\n" && c !== "`") throw new Error("chaîne ou regex non fermée vers : " + code.substr(i, 40));
      }
      out += code.slice(i, j + 1); last = c; i = j + 1; continue;
    }
    out += c;
    if (c !== " " && c !== "\t") last = c;
    i++;
  }
  return out.split("\n").map((l) => l.trim()).filter((l) => l).join("\n") + "\n";
}

// ── 3. Firmware Puck.js avec kccommon inliné ─────────────────────────────────
if (!fs.existsSync(PUCK_SRC)) {
  console.log("  ignoré    " + path.relative(ROOT, PUCK_SRC) + " absent");
} else {
  const src = fs.readFileSync(PUCK_SRC, "utf8").replace(/\r\n/g, "\n");
  const marker = 'require("kccommon")';
  if (!src.includes(marker)) throw new Error(PUCK_SRC + " : " + marker + " introuvable");
  // La balise n'embarque pas la logique du bracelet (mémoire du Puck.js, taille du firmware)
  const tagCommon = common.replace(/\/\/ @bracelet-only-begin[\s\S]*?\/\/ @bracelet-only-end\n/g, "");
  if (tagCommon === common || /@bracelet-only/.test(tagCommon)) throw new Error("marqueurs @bracelet-only introuvables ou mal appariés dans kccommon.js");
  const inlined = "(function () {\nvar exports = {};\n" + tagCommon + "return exports;\n})()";
  const full = HEADER + src.replace(marker, () => inlined);
  write(PUCK_DIST, full);

  // ── 4. Firmware allégé et prélude, embarqués dans l'app de la montre ───────
  const m = /^var FW_VERSION = (\d+);$/m.exec(src);
  if (!m || +m[1] < 1 || +m[1] > 255) throw new Error("FW_VERSION (1 à 255) introuvable dans " + PUCK_SRC);
  // Extension .txt et non .js : l'App Loader transforme les fichiers .js (allègement, pré-analyse), ce qui
  // changerait les octets transférés aux balises. ASCII seulement : un octet par caractère, quel que soit le transport.
  const lean = Buffer.from(strip(full), "utf8");
  if (/[^\x00-\x7F]/.test(lean.toString("utf8"))) throw new Error("le firmware balise allégé doit rester en ASCII (accent dans une chaîne ?)");
  const manifest = { version: +m[1], size: lean.length, crc: crc32(lean) };
  // Garde : un firmware modifié doit changer de version, sinon les balises déjà installées ne seraient pas mises à jour
  const MANIFEST = path.join(BANGLE, "kctagfw.json");
  const prev = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, "utf8")) : null;
  if (prev && prev.version === manifest.version && prev.crc !== manifest.crc)
    throw new Error("le firmware balise a changé sans changer de version : incrémenter FW_VERSION dans " + path.relative(ROOT, PUCK_SRC));
  write(path.join(BANGLE, "kctagfw.txt"), lean);
  write(MANIFEST, JSON.stringify(manifest) + "\n");
  write(path.join(BANGLE, "kctagpre.txt"), strip(fs.readFileSync(path.join(ROOT, "puck", "kc-update-prelude.js"), "utf8").replace(/\r\n/g, "\n")));
}
