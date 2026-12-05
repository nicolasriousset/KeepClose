# Firmware KeepClose — Bangle.js 2 + Puck.js

| Dossier | Contenu |
|---|---|
| `common/kccommon.js` | Logique partagée, pure et testable : protocole BLE, CRC, distance, appairage, N.I.C.O., Ti Poucet, état de la balise |
| `common/test/` | Tests unitaires Node de `kccommon` |
| `bangle/keepclose/` | App bracelet Bangle.js 2 (`boot`, `link`, `wid`, `app`, `settings`, `metadata.json`) — voir [bangle/README.md](bangle/README.md) |
| `puck/kc-tag.js` | Source du firmware balise, pour Puck.js et XIAO nRF52840 — voir [puck/README.md](puck/README.md) et [xiao/README.md](xiao/README.md) |
| `puck/dist/kc-tag.js` | Firmware balise **à envoyer** (généré), le même fichier pour les deux cartes |
| `tools/` | Build, simulation, émulation, et `xiao-range-test/` (sketch Arduino de test de portée pour XIAO nRF52840) |
| `VALIDATION.md` | Relevés et observations faits sur le vrai matériel |

L'ancien firmware Arduino (XIAO BLE nRF52840) est archivé dans `../legacy/xiao-firmware/`.

## Commandes

Node ≥ 18, sans dépendance.

```sh
node --test "firmware/common/test/*.test.js"   # tests de la logique partagée
node firmware/tools/build.js                    # régénère les fichiers installables
node firmware/tools/simulate-bangle.js          # simulation du code boot Bangle (API Espruino factices)
```

### Exécution dans le vrai interpréteur Espruino

`emulate-bangle.js` et `emulate-puck.js` font tourner l'app Bangle et le firmware balise **généré** dans l'interpréteur Espruino réel, compilé en JavaScript pour l'émulateur Bangle.js 2 du Web IDE. Le BLE, le vibreur, les LEDs, le piézo et le bouton sont interceptés. Ces scripts détectent les incompatibilités que Node ne voit pas : syntaxe, API, ordre d'exécution, mémoire. Ils rejouent aussi les scénarios des specs. Ils ne remplacent pas les essais sur le matériel.

```sh
git clone --depth 1 --filter=blob:none --sparse https://github.com/espruino/EspruinoWebIDE.git /chemin/EspruinoWebIDE
(cd /chemin/EspruinoWebIDE && git sparse-checkout set emu)
node firmware/tools/emulate-bangle.js /chemin/EspruinoWebIDE/emu   # EMU_SHOTS=<dossier> : captures d'écran
node firmware/tools/emulate-puck.js  /chemin/EspruinoWebIDE/emu
```

Pièges Espruino rencontrés :

- Au niveau global, les fonctions ne sont **pas hoistées** : il faut les déclarer avant de les utiliser.
- `clearInterval()` et `clearTimeout()` appelés avec `undefined` **effacent tous les timers**. Il faut toujours tester la variable avant l'appel.

`build.js` génère :

- `bangle/keepclose/kccommon.js` : copie de `common/kccommon.js`, installée sur la montre comme module Storage `kccommon` ;
- `bangle/keepclose/app.png` et `app-icon.js` : l'icône de l'app ;
- `puck/dist/kc-tag.js` : `puck/kc-tag.js` avec `kccommon` inliné, sans les sections `@bracelet-only` (logique du bracelet, inutile à la balise).

Les fichiers générés sont commités et le build est déterministe : relancer `build.js` sans modification affiche `inchangé` partout. **Après toute modification de `common/kccommon.js` ou de `puck/kc-tag.js`, relancer le build.**

## Protocole BLE (résumé)

**La balise émet, le bracelet écoute.** Seule la balise émet une trame, connectable, dans un *manufacturer data* dont le company ID est `0xFFFF` :

| Émetteur | Octets |
|---|---|
| Balise | `4B 43 02` · CRC du bracelet propriétaire (2, LE) · puissance de référence à 1 m (1 octet signé, dBm) |

Le CRC est un CRC16-CCITT des 6 octets de l'adresse BLE, dans l'ordre d'affichage. La valeur 0 signifie « aucun ». La puissance de référence est le signal que la montre reçoit de cette balise à 1 m : -75 dBm pour un Puck.js, -67 dBm pour un XIAO. La montre s'en sert pour estimer la distance ; une trame sans cet octet est acceptée et prend la valeur du Puck.js. La balise ne scanne jamais et continue d'émettre sa trame pendant une connexion.

**Le bracelet commande par connexion.** Il se connecte à la balise et écrit sur la caractéristique de commande du service KeepClose (`4b430001-6b65-6570-636c-6f7365000000`) :

| Commande | Octets écrits sur `4b430002-…` | Effet sur la balise |
|---|---|---|
| Arrêter | `00` | fin de la sonnerie |
| Sonner | `01` · CRC du bracelet (2, LE) · durée en secondes | sonne si le CRC est celui du propriétaire ; 30 s au plus, renouvelable |
| Appairer | `02` · CRC du bracelet (2, LE) | adopte ce bracelet si la balise mesure la connexion « au contact » |

Le résultat de la dernière commande se lit sur `4b430003-…` : `00` acceptée, `01` refusée. Une sonnerie dure tant que la connexion reste ouverte : le bracelet renouvelle la commande toutes les 10 s, et la balise se tait à la déconnexion. Le bracelet n'ouvre qu'une connexion à la fois (module `keepclose.link.js`).

Spécification complète : `openspec/specs/ble-protocol/spec.md` (après archivage du change `tag-commands-by-connection`).
