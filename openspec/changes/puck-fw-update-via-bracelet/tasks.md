# Tasks

## 1. Spikes matériel (avant le développement du transfert)

> Ordre modifié le 2026-12-05, à la demande de l'utilisateur d'implémenter : le développement (groupes 2 à 5) a été fait et vérifié en émulation avant ces spikes. Ils se confondent désormais avec le premier essai sur le matériel (groupe 6) : au premier blocage, s'arrêter et consigner, sans chercher de contournement. Les fichiers embarqués s'appellent `kctagfw.txt` et `kctagpre.txt` (voir `design.md`, « Écarts constatés à l'implémentation »).

- [x] 1.1 (S1) Reprendre le résultat de la tâche 1.1 de `tag-commands-by-connection` (connexion centrale de la Bangle.js 2 pendant le scan, et avec un téléphone connecté), puis vérifier en plus l'écriture sur l'UART Nordic d'un Puck et la réception de ses réponses ; consigner le résultat dans `design.md` (D6 / Risques). Si le scan doit être suspendu, s'arrêter et faire amender l'exigence « Surveillance maintenue » Constaté le 2026-12-05 (app 0.18) : la montre écrit sur la console Bluetooth d'un Puck.js et d'un XIAO et reçoit leurs réponses, les deux mises à jour ont abouti
- [ ] 1.2 (S2) Sur un Puck installé en mode Flash : relever `require("Storage").getFree()` avec `.bootcde` en place ; écrire un `kctag.new` de 12 Ko par `Storage.write(…, offset, size)`, le copier dans `.bootcde`, puis `E.reboot()` ; vérifier que le nouveau code démarre et que `kctag.json` est intact. Refaire l'essai sur un Puck installé par `save()` et consigner l'ordre de démarrage observé
- [x] 1.3 (S3) Mesurer le temps d'envoi de 12 Ko en blocs base64 de 384 octets avec accusé, de la Bangle vers le Puck ; consigner le débit (objectif : transfert de moins de 60 s) Constaté le 2026-12-05 : moins de 30 s pour le firmware allégé de 7 163 octets (observation de l'utilisateur, sans chronométrage), soit la moitié de l'objectif

## 2. Logique partagée `kccommon`

- [x] 2.1 Ajouter la version de firmware aux trames balise : `encodeTag(owner, refPower, version)` sur 7 octets, `decode` renvoyant `version` (0 si l'octet est absent) ; les tests couvrent les scénarios « Version publiée » et « Balise d'avant ce changement » de la spec `ble-protocol`
- [x] 2.2 Suivre le contact pour toutes les balises et émettre `updateNeeded` (version inférieure, aucune mise à jour en cours, réarmement à la rupture du contact) ; les tests reprennent les scénarios de déclenchement de la spec `beacon-firmware-update` (premier appairage, réappairage, balise à jour, balise plus récente, balise à 2 m) et vérifient que l'appairage existant ne change pas
- [x] 2.3 Ajouter `startUpdate`, `endUpdate`, `isUpdating` et le délai de grâce de 30 s, avec exclusion de l'alerte vibrante et de la balise publiée en alerte ; les tests couvrent « Balise muette pendant sa mise à jour » et « Deux balises appairées »

## 3. Firmware balise et build

- [x] 3.1 Ajouter `var FW_VERSION = 1;` à `kc-tag.js` et le publier dans la trame ; vérifier avec `emulate-puck.js`, dans les deux configurations de carte, que la trame fait 7 octets et se termine par `0x01`
- [x] 3.2 Étendre `build.js` : allègement prudent (lexeur qui préserve chaînes et regex) en `bangle/keepclose/kctagfw.js`, et manifeste `kctagfw.json` `{version, size, crc}` avec un CRC32 compatible `E.CRC32` ; vérifier la taille obtenue (objectif < 8 Ko) et que deux builds successifs ne produisent aucun diff
- [x] 3.3 Ajouter la garde de version à `build.js` (CRC modifié avec la même `FW_VERSION` → échec avec « incrémenter FW_VERSION ») ; vérifier qu'elle échoue en modifiant un commentaire de code exécutable puis passe après incrément
- [x] 3.4 Faire passer à `emulate-puck.js` l'ensemble de ses scénarios existants sur le firmware **allégé** `kctagfw.js`, en plus de `dist/kc-tag.js`

## 4. Prélude de mise à jour (côté balise, envoyé par la montre)

- [x] 4.1 Écrire le prélude (texte généré par le module de transfert à partir d'un gabarit) : arrêt de l'ancien firmware (timers, bouton, sonnerie en cours), clignotement bleu à 200 ms, chien de garde de 15 s, `UPD.w` avec `ACK`, `UPD.end` avec contrôle de taille et CRC, bascule `.bootcde`, signaux vert ou rouge de 3 s, `E.reboot()` ; vérifier dans `emulate-puck.js`, sur le firmware de version 0 (celui laissé par `tag-commands-by-connection`) puis de version 1 : succès (`.bootcde` remplacé, `kctag.json` conservé, LEDs bleu puis vert), CRC faux (`.bootcde` intact, rouge), interruption de 15 s (rouge, `kctag.new` effacé)
- [x] 4.2 Après redémarrage simulé, exécuter le nouveau `.bootcde` dans l'émulateur et vérifier que la balise publie la version 1 et son propriétaire inchangé

## 5. Module de transfert sur la montre

- [x] 5.1 Ajouter au module de liaison `keepclose.link.js` l'opération « mise à jour » (après un appairage en attente, avant une sonnerie, aucune autre connexion pendant le transfert), puis écrire `keepclose.upd.js` sur cette connexion : notifications TX, écriture par tranches de 20 octets, prélude, blocs avec attente d'accusé (10 s), fin, délai total de 120 s, fermeture garantie, `KC.update = {addr, pct}` ; l'ajouter aux entrées `storage` de `metadata.json` avec `kctagfw.js` et `kctagfw.json` ; vérifier avec `emulate-bangle.js` et un faux GATT qui accuse réception les cas succès, accusé manquant et déconnexion
- [x] 5.2 Brancher `updateNeeded` dans `keepclose.boot.js` : chargement à la demande du module, version embarquée lue dans `kctagfw.json`, motifs haptiques de début (×2 courtes), succès (×3 courtes) et échec (1 longue) ; vérifier dans `emulate-bangle.js` qu'une balise de version 0 tenue au contact déclenche la mise à jour, pas une balise à jour
- [x] 5.3 Afficher « MAJ xx % » dans l'app sur la ligne de la balise concernée ; vérifier avec une capture d'écran de l'émulateur
- [x] 5.4 Incrémenter `version` de l'app dans `metadata.json`, ajouter une entrée à `ChangeLog`, documenter la mise à jour par contact dans `firmware/bangle/README.md` et `firmware/puck/README.md` (Web IDE réservé à la première installation et au dépannage, et procédure pour publier une nouvelle version : incrémenter `FW_VERSION`, lancer le build, mettre à jour l'app) ; vérifier que les liens et commandes cités existent

## 6. Validation sur le matériel

- [x] 6.1 Mettre à jour un Puck installé avec le firmware actuel (version 0) par contact avec la montre : signaux bleu puis vert, 2 puis 3 vibrations, balise toujours appairée et publiant la version 1, durée consignée dans `firmware/VALIDATION.md` Fait le 2026-12-05 pour un Puck.js et un XIAO : les deux mises à jour ont abouti. Durée du transfert : moins de 30 s. **Reste à relever** : la version publiée après redémarrage (`kcStatus()` doit afficher « v1 ») `kcStatus()` affiche « v1 » après la mise à jour (2026-12-05).
- [ ] 6.2 Interrompre une mise à jour en éloignant la montre : rouge sur la balise, vibration longue sur la montre, la balise refonctionne avec son ancien firmware ; reposer la balise, la mise à jour aboutit
- [ ] 6.3 Avec deux balises appairées, mettre à jour la balise A pendant que la balise B sort du périmètre : l'alerte se déclenche pour B et pas pour A

## Workflow follow-up

- Archiver le change avec `/opsx:archive` une fois le groupe 6 validé.
- Change ultérieur à prévoir : UART fermé et mise à jour authentifiée (HMAC, gestion de clé).
