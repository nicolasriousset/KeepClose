# Tasks

## 1. Spikes sur le XIAO sous Espruino (avant le développement)

- [x] 1.1 (S1) Par la console Espruino : relever les broches derrière `LED1`, `LED2`, `LED3` et `BTN`, puis écrire 0 et 1 sur chaque LED et noter laquelle s'allume et de quelle couleur ; faire sonner le piézo et lire le bouton ; consigner le sens d'allumage et la correspondance des broches dans `design.md`. Fait le 2026-12-05 pour les broches, le bouton (`D2`), le piézo (`D0`/`D1`, arrêt par `pinMode`, 2 900 Hz)  ; sens des LEDs établi ensuite par l'observation (allumées en écrivant 1, Espruino inverse ces broches)
- [ ] 1.2 (S2) Débrancher l'USB et alimenter le XIAO par sa batterie, console par Bluetooth : relever `analogRead` sur la broche de tension avec et sans la broche d'activation, comparer à la tension mesurée au multimètre, et fixer la broche, l'activation et le facteur de conversion ; consigner dans `design.md` (D3). Si aucune lecture n'est exploitable, retenir le repli et le noter
- [x] 1.3 (S3) XIAO émettant la trame KeepClose à +8 dBm, collé à la montre dans trois orientations : relever le signal brut affiché par la vue de diagnostic, puis le signal de la connexion mesuré par le XIAO (`NRF.setRSSIHandler`) ; décider entre la règle dérivée et le second octet (D4), fixer `tagPairingRssi`, et consigner la décision dans `design.md`
- [ ] 1.4 (S4) Mesurer la consommation moyenne du XIAO sur batterie, USB débranché, en émission seule pendant 10 min ; la consigner dans `firmware/VALIDATION.md`. Au-delà de 700 µA, s'arrêter et demander l'arbitrage de l'utilisateur. Conserver hors du dépôt le fichier UF2 d'Espruino utilisé et noter sa version

## 2. Logique partagée `kccommon`

- [x] 2.1 Ajouter l'octet de puissance de référence à `encodeTag` / `decode` (octet signé, absent accepté) ; les tests Node couvrent les scénarios « Puissance de référence publiée » (-67 → `0xBD`) et « Balise d'avant ce changement » de la spec `ble-protocol`
- [x] 2.2 Garder la référence par balise et l'utiliser dans l'estimation de distance ; les tests couvrent « Deux types de balise à la même distance » et « Balise sans puissance de référence » de la spec `proximity-alert`, et vérifient que les tests existants de distance et de périmètre passent sans changement
- [x] 2.3 Seuil de contact : décision du spike 1.3, le seuil reste commun aux deux cartes (-38 dBm), sans dérivation ni second octet ; un test vérifie qu'une balise publiant la référence d'un XIAO s'appaire au même seuil qu'un Puck, et pas en dessous

## 3. Firmware balise

- [x] 3.0 Corriger l'arrêt du piézo dans `kc-tag.js` pour les deux cartes : reconfigurer la broche en sortie avant d'écrire 0 (`pinMode` puis `digitalWrite`) ; faire vérifier par `emulate-puck.js` que l'arrêt passe bien par `pinMode`, et sur le XIAO que le motif bip-bip comporte ses silences et que la sonnerie s'arrête
- [x] 3.4 Donner un nom Bluetooth distinct à chaque carte (`KC-Puck`, `KC-Xiao`) pour les distinguer dans le Web IDE ; vérifier le nom émis dans `emulate-puck.js` pour les deux configurations (la montre reconnaît une balise à sa trame, pas à son nom)
- [x] 3.1 Dans `kc-tag.js`, ajouter la table `HW` et la reconnaissance de la carte (`KC_BOARD`, puis `process.env.BOARD`, Puck par défaut) ; faire passer par elle la puissance d'émission, la référence publiée, le piézo, le bouton, les LEDs et le seuil de contact côté balise ; relancer `build.js` et vérifier que `emulate-puck.js` passe sans changement en configuration Puck
- [x] 3.2 Ajouter la mesure de batterie du XIAO (tension → pourcentage de 3,2 V à 4,2 V, à la demande seulement) ; vérifier dans l'émulateur, en configuration XIAO avec une tension simulée : 3,7 V donne environ 50 %, et le double flash rouge apparaît sous 15 %
- [x] 3.3 Ajouter à `emulate-puck.js` le passage en configuration XIAO : puissance à 8, octet de référence à -67, bouton sur `D2` en front descendant avec tirage, sens des LEDs, sonnerie sur `D1` avec `D0` à 0 et à la fréquence du XIAO, aucun usage de `BTN`, appairage au seuil du XIAO ; vérifier que les deux passages réussissent et que la mémoire utilisée reste sous celle d'un Puck.js

## 4. Montre et documentation

- [x] 4.1 Vérifier dans `simulate-bangle.js` et `emulate-bangle.js` qu'un Puck et un XIAO simulés, appairés au même bracelet, sont affichés à des distances cohérentes et s'appairent chacun à son seuil ; incrémenter `version` dans `metadata.json` et compléter `ChangeLog`
- [x] 4.2 Écrire `firmware/xiao/README.md` (sauvegarde de `CURRENT.UF2`, installation d'Espruino, envoi du firmware en mode Flash, câblage, recharge, retour au firmware Arduino) ; mettre à jour `firmware/README.md` (trame, table des cartes) et le `README.md` racine ; vérifier que les liens et les noms de fichiers cités existent
- [x] 4.3 Consigner dans `firmware/VALIDATION.md` l'essai d'Espruino sur XIAO du 2026-12-05 (version, fonctions vérifiées, lecture de batterie absente) et les résultats des spikes du groupe 1

## 5. Réalignement des autres changes et du contexte

- [x] 5.1 Mettre à jour le contexte de `openspec/config.yaml` (deux cartes de balise, puissance de référence dans la trame) ; vérifier avec `openspec validate --all`
- [x] 5.2 Mettre à jour `openspec/changes/puck-fw-update-via-bracelet` : l'octet de version passe après celui de la puissance de référence, et la mise à jour par la montre doit couvrir le XIAO ou l'exclure explicitement ; vérifier avec `openspec validate puck-fw-update-via-bracelet --strict`

## 6. Validation sur le matériel

- [x] 6.1 Installer le firmware sur le XIAO en suivant `firmware/xiao/README.md`, puis l'appairer par contact : 3 vibrations sur la montre, LED verte 1 s sur la balise ; vérifier le flash d'état au bouton et la sonnerie depuis la montre. Constaté le 2026-12-05 : appairage par contact, flash vert au bouton, sonnerie en bip-bip avec clignotement blanc, LED verte 1 s lors d'un nouvel appairage
- [x] 6.2 Avec un Puck et un XIAO appairés au même bracelet, posés côte à côte à 1 m, 3 m et 5 m : relever les distances affichées pour les deux et les consigner dans `firmware/VALIDATION.md` ; elles doivent être proches l'une de l'autre et de la distance réelle. Fait à partir des relevés de signal du 2026-12-05 : distances calculées avec la référence de chaque balise, et constat de l'utilisateur sur la montre en 0.16 (« le calcul de distance est plus précis »)
- [ ] 6.3 Vérifier sur le XIAO alimenté par batterie le niveau indiqué par `kcStatus()` à pleine charge et après quelques jours d'usage, et consigner l'autonomie observée

## Workflow follow-up

- Archiver ce change après `tag-commands-by-connection`, dont il reprend le texte de plusieurs exigences, et avant `puck-fw-update-via-bracelet`.
