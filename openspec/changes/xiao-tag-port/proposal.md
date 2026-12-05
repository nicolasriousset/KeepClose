# Proposal

## Why

Les relevés du 2026-12-05 (`firmware/VALIDATION.md`) montrent qu'un XIAO nRF52840 est reçu par la montre environ 7,5 dB plus fort qu'un Puck.js, soit une dizaine de dB de marge à 7 m là où le Puck n'en garde que 2 à 3. L'essai du même jour a montré qu'Espruino fonctionne sur le XIAO (version 2v29.586) : émission à +8 dBm, stockage, service de commande, LEDs et sortie pour le piézo répondent. Le firmware balise peut donc y tourner presque tel quel, en gardant la logique commune, les tests et la future mise à jour par la montre.

## What Changes

- **Deux matériels de balise pris en charge en parallèle** : le Puck.js reste utilisable, le XIAO nRF52840 s'y ajoute. Un même bracelet peut être appairé à des balises des deux types.
- **Un seul firmware balise pour les deux cartes** : il reconnaît la carte au démarrage et adapte ce qui diffère.

  | | Puck.js | XIAO nRF52840 |
  |---|---|---|
  | Puissance d'émission | +4 dBm | +8 dBm |
  | Piézo | entre D1 et D2 | entre D1 et D0 |
  | Fréquence du piézo | 4 kHz | 2,9 kHz (disque de 3 cm, valeur provisoire) |
  | Bouton | bouton intégré | bouton externe sur D2, relié à la masse |
  | LEDs | allumées en écrivant 1 | allumées en écrivant 1 (Espruino inverse ces broches) |
  | Alimentation | pile CR2032 | batterie LiPo rechargeable par USB |
  | Niveau d'énergie | fourni par Espruino | calculé à partir de la tension de la batterie |

  Les broches du XIAO ont été relevées sur le montage le 2026-12-05 : la carte numérote ses plots à partir de D0.
- **Correction de l'arrêt du son** : pour faire taire le piézo, le firmware écrivait un zéro sur la broche. Sur le XIAO, cela ne coupe pas le signal ; il faut reconfigurer la broche en sortie. Le Puck.js utilise la même famille de puce : la correction s'applique aux deux cartes.
- **Calibration par balise** : chaque balise publie dans sa trame sa puissance de référence à 1 m (-75 dBm pour le Puck, -67 dBm pour le XIAO, d'après les relevés). Le bracelet s'en sert pour estimer la distance. Sans cet octet, il utilise la valeur du Puck : les balises déjà en service restent compatibles.
- **Seuil de contact inchangé** : il était prévu de le dériver de la puissance de référence. La mesure du 2026-12-05 montre que le XIAO collé à la montre atteint le seuil actuel, et qu'une règle dérivée l'aurait empêché de s'appairer. Le seuil reste commun aux deux cartes.
- **Procédure d'installation du XIAO** : installation d'Espruino par copie d'un fichier UF2, puis envoi du firmware balise ; retour possible au firmware Arduino.
- **Résultats de l'essai Espruino sur XIAO** consignés dans `firmware/VALIDATION.md`.

Hors périmètre :
- le boîtier du XIAO ;
- la mise à jour des balises par la montre (change `puck-fw-update-via-bracelet`), qui devra seulement tenir compte du nouvel octet de trame ;
- le mode longue portée du nRF52840 ;
- le support officiel : Espruino sur XIAO est une carte maintenue par la communauté, sans assistance de l'éditeur.

## Capabilities

### New Capabilities
<!-- aucune -->

### Modified Capabilities
- `ble-protocol` : « Trame d'advertising de la balise » gagne l'octet de puissance de référence.
- `proximity-alert` : « Estimation de distance lissée » utilise la puissance de référence publiée par la balise.
- `beacon-indicators` :
  - nouvelle exigence « Matériels de balise pris en charge » ;
  - « Buzzer piézo externe » et « Bouton de la balise » ne citent plus le seul Puck.js ;
  - « Autonomie de la balise » et « Niveau de pile consultable » couvrent aussi une balise sur batterie.

## Impact

- **Code** :
  - `firmware/puck/kc-tag.js` : reconnaissance de la carte et table des différences matérielles ; le fichier généré `puck/dist/kc-tag.js` sert aux deux cartes ;
  - `firmware/common/kccommon.js` : octet de puissance de référence dans la trame, distance et seuil de contact par balise ;
  - `firmware/tools/emulate-puck.js` : second passage en configuration XIAO.
- **Documentation** : nouveau `firmware/xiao/README.md` (installation, câblage, recharge), `firmware/README.md`, `README.md` racine, `firmware/VALIDATION.md`, contexte de `openspec/config.yaml`.
- **Compatibilité** : un bracelet à jour fonctionne avec les Puck déjà installés. Pour bénéficier de la calibration par balise, les Puck sont à réinstaller, sans urgence.
- **Autres changes ouverts** :
  - `tag-commands-by-connection` modifie la même exigence de trame : ce change part de son texte et doit être archivé après lui ;
  - `puck-fw-update-via-bracelet` ajoute lui aussi un octet à la trame (la version du firmware) : il sera réaligné pour placer son octet après celui-ci.
- **Risques matériels à lever en premier** : sens d'allumage des LEDs, lecture de la tension de batterie, signal du XIAO au contact de la montre, consommation au repos sous Espruino.
