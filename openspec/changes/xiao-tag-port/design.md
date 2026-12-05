# Design

## Context

Voir `proposal.md` pour la motivation, et `firmware/VALIDATION.md` pour les relevés du 2026-12-05.

État du code :

- **Firmware balise** (`firmware/puck/kc-tag.js`) : il suppose un Puck.js.
  - `LED1`, `LED2`, `LED3` allumées à l'état haut ;
  - `BTN` intégré, front montant ;
  - piézo entre `D1` (PWM) et `D2` (maintenue à 0) ;
  - `E.getBattery()` ;
  - `NRF.setTxPower(4)`.

  Depuis le change `tag-commands-by-connection`, il ne scanne plus et n'a aucun timer au repos. `build.js` produit un fichier unique, `puck/dist/kc-tag.js`.
- **Logique commune** (`kccommon.js`) : `distance(rssi)` utilise la constante `C.P1M` (-75 dBm), et le contact se décide sur la constante `C.PAIRING_RSSI` (-38 dBm, RSSI brut). La trame balise fait 5 octets : `4B 43 02 | owner(2)`.
- **Ancien firmware Arduino du XIAO** (`legacy/xiao-firmware/`) : buzzer sur `D1`, bouton sur `D2` (relié à la masse, résistance de tirage interne), tension de batterie lue derrière un diviseur par deux, commandé par une broche d'activation, et pourcentage linéaire de 3,2 V à 4,2 V. Le commentaire de ce code signale que les broches de mesure restaient « à vérifier ».

Ce que l'essai du 2026-12-05 a établi sur le XIAO sous Espruino 2v29.586 (carte `XIAOBLE`) :
- `NRF.setTxPower(8)`, `NRF.setAdvertising` avec *manufacturer data*, `NRF.setServices`, `NRF.setRSSIHandler`, `Storage` (2 Mo libres), `analogWrite` sur `D1`, `digitalPulse` sur `LED1` : pas d'erreur ;
- `LED1`, `LED2`, `LED3` et `BTN` sont définis ;
- `E.getBattery` **n'existe pas** ;
- `analogRead(D32)` renvoie une valeur proche de 1, carte alimentée par USB ;
- la montre reçoit la trame émise sous Espruino (-48 dBm au plus près).

Ce que l'essai n'a **pas** établi : le sens d'allumage des LEDs, la correspondance entre les noms `D1`/`D2` d'Espruino et les plots de la carte, la broche et le facteur de la mesure de batterie, le signal reçu au vrai contact, et la consommation au repos.

Contrainte : Espruino sur XIAO est une carte maintenue par la communauté. Seules les compilations automatiques fournissent un firmware prêt à l'emploi.

## Goals / Non-Goals

**Goals :**
- Un seul fichier de firmware balise pour les deux cartes, sans duplication de la logique.
- Une distance et un appairage au contact corrects quel que soit le type de balise, y compris mélangés sur un même bracelet.
- Aucune régression pour les Puck.js déjà installés, réinstallés ou non.

**Non-Goals :**
- Boîtier, mode longue portée, mise à jour par la montre.
- Optimisation fine de la consommation du XIAO au-delà de l'objectif de la spec.
- Prise en charge d'autres cartes.

## Decisions

### D1 — Reconnaissance de la carte à l'exécution, table des différences
`kc-tag.js` lit `process.env.BOARD` et choisit une entrée dans une table `HW` :

| Champ | `PUCKJS` | `XIAOBLE` |
|---|---|---|
| `name` (nom Bluetooth) | `KC-Puck` | `KC-Xiao` |
| `txPower` | 4 | 8 |
| `refPower` (publiée) | -75 | -67 |
| `piezo` | `D1`, avec `D2` à 0 | `D1`, avec `D0` à 0 |
| `piezoFreq` | 4000 | 2900 (provisoire) |
| `button` | `BTN`, front montant | `D2`, tirage interne, front descendant |
| `ledOn` | 1 | 1 (Espruino inverse ces broches) |
| `battery()` | `E.getBattery()` | tension → pourcentage (D3) |
| `tagPairingRssi` | `C.TAG_PAIRING_RSSI` | selon le spike S3 |

Une carte inconnue utilise l'entrée du Puck. Pour les tests, une variable globale `KC_BOARD` prime sur `process.env.BOARD` : l'émulateur se présente comme une Bangle.js 2.

Le fichier généré reste `puck/dist/kc-tag.js`. Les dossiers ne sont pas renommés, pour ne pas toucher aux chemins cités par les autres changes ouverts.

*Alternatives écartées* :
- deux fichiers générés, un par carte : deux artefacts à maintenir et à embarquer dans la montre pour la future mise à jour ;
- deux sources séparées : duplication, contraire à l'objectif.

### D2 — La balise publie sa puissance de référence
La trame devient `4B 43 02 | owner(2) | refPower(1)`, où `refPower` est un octet signé en dBm. `encodeTag(owner, refPower)` l'ajoute ; `decode` renvoie `ref`, ou `undefined` si l'octet est absent.

Côté bracelet, chaque balise garde `b.ref`, initialisée à `C.P1M` et mise à jour à chaque trame. `distance(rssi, ref)` l'utilise. La puissance de référence appartient ainsi à la balise : ajouter une carte ou recalibrer ne demande pas de mettre à jour la montre.

*Alternative écartée* : publier un simple code de type de balise, avec une table dans la montre. Chaque nouvelle carte ou recalibration imposerait alors une mise à jour de la montre.

Ordre des octets avec le change `puck-fw-update-via-bracelet`, qui prévoyait la version du firmware en sixième octet : la puissance de référence prend la sixième place, la version passera en septième. Ce change réaligne l'autre (tâche 5.2).

### D3 — Niveau de batterie du XIAO
`HW.battery()` active le diviseur si la carte en a un, lit la tension par `analogRead`, la convertit en volts, puis en pourcentage linéaire de 3,2 V (0 %) à 4,2 V (100 %), borné entre 0 et 100. C'est la règle de l'ancien firmware Arduino. La broche de mesure, la broche d'activation et le facteur de conversion sont fixés par le spike S2 ; le fichier de carte d'Espruino désigne `D32` pour la tension.

La mesure n'a lieu qu'à la demande (appui sur le bouton, `kcStatus()`), jamais périodiquement.

### D4 — Seuil de contact : inchangé (décision du 2026-12-05)
**Décision après le spike S3** : le seuil de contact de la montre reste la constante `C.PAIRING_RSSI` (-38 dBm), commune aux deux cartes. Au contact, le signal dépend surtout de la position des antennes l'une contre l'autre, pas de la puissance de référence à 1 m : le XIAO, pourtant 8 dB plus fort à distance, atteint tout juste ce seuil. Le texte ci-dessous décrit la règle envisagée au départ, abandonnée.

Côté bracelet, le contact est reconnu quand `rssi >= b.ref + C.CONTACT_GAIN_DB`. Avec `CONTACT_GAIN_DB = 37`, le Puck garde exactement son seuil actuel (-75 + 37 = -38 dBm). Pour le XIAO, cela donne -30 dBm.

Cette valeur n'est pas acquise : le 2026-12-05, le XIAO a été lu à -48 dBm « très proche » de la montre, sans que le vrai contact ait été mesuré. Le spike S3 relève le signal brut du XIAO collé à la montre, dans plusieurs orientations.

- Si le XIAO atteint -30 dBm au contact, la règle est retenue telle quelle.
- Sinon, la balise publie un second octet, son signal attendu au contact, et le bracelet l'utilise à la place de la règle. C'est le repli, à décider avant d'écrire le code du groupe 2.

Côté balise, le seuil `tagPairingRssi`, mesuré par la balise sur la connexion, est une valeur propre à chaque carte dans la table `HW`. Il est fixé par le même spike.

### D5 — Vérification sans matériel
- **Tests Node** : octet de référence (encodage signé, absence), distance avec deux références, seuil de contact par balise, compatibilité avec une trame de 5 octets.
- **`emulate-puck.js`** : second passage avec `KC_BOARD = "XIAOBLE"` et les mêmes interceptions. Il vérifie la puissance à 8, l'octet de référence, le bouton sur `D2` en front descendant avec tirage, le sens des LEDs, le pourcentage calculé depuis une tension simulée, et le double flash sous 15 %.

### D6 — Installation et retour en arrière
`firmware/xiao/README.md` décrit :
1. la sauvegarde de `CURRENT.UF2` ;
2. la copie du fichier UF2 d'Espruino (le nom exact et la version validée y sont notés) ;
3. l'envoi de `puck/dist/kc-tag.js` par le Web IDE en USB, en mode Flash ;
4. le câblage (piézo, bouton, batterie) et la recharge ;
5. le retour au firmware Arduino par recopie de la sauvegarde.

## Résultats des spikes (2026-12-05, XIAO sous Espruino 2v29.586, par le port série)

- **Broches** (S1) : `D0`, `D1`, `D2`, `D3` d'Espruino sont les plots D0 à D3 de la carte (P0.02, P0.03, P0.28, P0.29). `LED1`, `LED2`, `LED3` sont `D11`, `D13`, `D12`, soit les LEDs rouge, verte et bleue de la carte.
- **`BTN` désigne `D1`** sur cette carte, c'est-à-dire la broche du piézo. Le firmware ne doit jamais utiliser `BTN` sur le XIAO.
- **Bouton** : il est sur `D2`, relié à la masse. Vérifié en écoutant tous les plots : `D2` a compté 5 fronts descendants et 5 montants pour 5 appuis, les autres aucun.
- **Piézo** : il est entre `D0` et `D1`. Avec `D0` à 0 et `analogWrite(D1, 0.5, {freq})`, le son est audible.
- **Arrêt du son** : `digitalWrite(D1, 0)`, `analogWrite(D1, 0)` et `D1.reset()` laissent la broche en mode `af_output` et le son continue. Seul `pinMode(D1, "output")` suivi de `digitalWrite(D1, 0)` l'arrête, ce que l'utilisateur a confirmé à l'oreille. `kc-tag.js` fait aujourd'hui `digitalWrite(PIEZO_A, 0)` : sur le XIAO, la sonnerie ne s'arrêterait pas. À vérifier aussi sur le Puck.js, dont le piézo n'a pas encore été branché pendant les essais.
- **Fréquence** : sur un disque céramique nu de 3 cm posé à plat, le plus fort est à 2 500 Hz, avec une vibration désagréable ; 2 900 Hz est fort et plus net. 2 900 Hz est retenu provisoirement ; à refaire avec le disque collé dans son boîtier.
- **Batterie** (S2, non conclu) : `analogRead(D32)` reste à pleine échelle, que `D14` soit à 0 ou non. Avec la résistance de tirage interne vers la masse, la broche descend à 0,04, ce qui indique une source très faible. Le convertisseur fonctionne (vérifié sur `D3`). Il reste à savoir si une batterie était branchée, et à refaire la mesure sur batterie, USB débranché, avec un multimètre.
- **Sens des LEDs** (S1, conclu par mesure électrique) : broches configurées en entrée, elles lisent 1 ; avec la résistance de tirage interne vers la masse, elles lisent 0 ; la broche de la LED verte est à 2,37 V. Les LEDs sont donc reliées au 3,3 V. **Mais Espruino inverse lui-même ces broches sur cette carte** : pour le programme, une LED s'allume quand on écrit 1 (`ledOn = 1`), comme sur le Puck.js. La première observation visuelle (« rouge, orange, blanc, bleu ») correspondait exactement à ce comportement. Le firmware installé avec `ledOn = 0` laissait les trois LEDs allumées en permanence (blanc), ce que l'utilisateur a constaté : la mesure électrique ne suffisait pas, il fallait l'observation.
- **Signal au contact** (S3, conclu) : XIAO collé à la montre, la montre a reconnu le contact avec son seuil actuel de -38 dBm et s'est connectée 3 fois. Pendant ces connexions, le XIAO a mesuré le signal de la montre : 40 valeurs entre -38 et -52 dBm, médiane -41 dBm. **Décision** : le seuil de contact de la montre reste une constante commune aux deux cartes (-38 dBm) ; la règle dérivée de la puissance de référence est abandonnée, car elle aurait exigé -30 dBm du XIAO. Côté balise, le seuil de -50 dBm convient aux deux cartes.
- **Batterie** (S2, toujours non conclu) : batterie branchée, `analogRead(D32)` reste à pleine échelle avec `D14` à 0, et aucune broche de `D3` à `D31`, tirée vers la masse, ne fait baisser la lecture. La mesure de batterie n'est pas exploitable en l'état sur cette carte sous Espruino.
- **Consommation** (S4) : non mesurée.

## Risks / Trade-offs

- **[Risque] Espruino sur XIAO n'est pas une configuration officielle** : une compilation automatique peut régresser, et il n'y a pas d'assistance. → Le README fige la version validée (2v29.586) et la tâche 1.4 conserve le fichier UF2 utilisé hors du dépôt, pour pouvoir le réinstaller à l'identique.
- **[Risque] La consommation au repos sous Espruino dépasse l'objectif de 700 µA** (USB, flash externe, régulateur). → Mesurée par le spike S4 avant le développement. Au-delà de l'objectif, on s'arrête pour décider : accepter une autonomie plus courte, ou chercher les réglages de veille.
- **[Risque] La mesure de batterie n'est pas exploitable** (broche inadaptée, diviseur toujours actif). → Spike S2. En repli, la balise expose seulement la tension de la puce (`NRF.getBattery`, si disponible) et l'alerte de batterie faible repose sur elle.
- **[Risque] Le XIAO n'atteint pas le seuil de contact dérivé.** → Spike S3 et repli décrit en D4.
- **[Trade-off]** La puissance de référence est mesurée avec une montre donnée, bras dégagé. Une autre montre, ou un boîtier, peut la décaler de quelques dB : elle sera remesurée une fois le boîtier choisi.
- **[Trade-off]** Un Puck non réinstallé ne publie pas sa référence. Il garde la valeur par défaut, qui est justement la sienne : aucune différence visible.
- **[Trade-off]** Une balise sur batterie doit être rechargée par l'utilisateur ou son accompagnant, ce qu'une pile bouton évite.

## Migration Plan

1. Spikes S1 à S4 sur le XIAO sous Espruino ; arrêt et arbitrage si S4 est négatif.
2. Logique commune et firmware, vérifiés sous Node et dans l'émulateur.
3. Mise à jour de l'app montre (elle lit le nouvel octet), puis installation du firmware sur le XIAO. Les Puck existants continuent de fonctionner sans intervention.
4. Validation avec un Puck et un XIAO appairés au même bracelet.

**Rollback** : remettre le firmware Arduino sur le XIAO par recopie de la sauvegarde UF2. Côté montre et Puck, revenir à la version précédente de l'app : un octet de trame en plus est ignoré par l'ancien code.

## Open Questions

- Valeur définitive de `refPower` du XIAO : -67 dBm mesurés sur plaque d'essai, à remesurer dans le boîtier. Elle ne change que la table `HW`.
