# Design

## Context

Voir `proposal.md` pour la motivation. État du code qui conditionne l'approche :

- **Balise** (`firmware/puck/kc-tag.js`) : un `setInterval` de 2,5 s lance une fenêtre de scan de 600 ms (`scanWindow`) et un flash d'état (`flashState`). Les trames du bracelet alimentent `createTag().onBraceletFrame`, qui gère l'adoption du propriétaire, l'état d'alerte, la demande de sonnerie et la péremption à 6 s.
- **Bracelet** (`keepclose.boot.js`) :
  - scan continu ;
  - `tick()` toutes les 500 ms, qui calcule `alertCrc` et `ringCrc` et les publie par `NRF.setAdvertising` (option `whenConnected`) ;
  - un chien de garde qui réapplique scan et advertising toutes les 10 s.
- **Logique partagée** (`kccommon.js`) : `createBracelet` appaire seul une balise au bout de 3 s de contact, sans accord de la balise. La sonnerie N.I.C.O. est un `ringCrc` borné à 10 s ; en Ti Poucet, `trailRing` désigne la cible à chaque tick.
- **UART du Puck** : le Puck expose déjà l'UART Nordic d'Espruino, ouvert. Aucun service GATT propre à KeepClose n'existe.
- **Contraintes Espruino** :
  - une seule connexion centrale à la fois sur la montre ;
  - mémoire du Puck d'environ 2 500 blocs, dont environ 40 % utilisés aujourd'hui ;
  - code boot de la montre relancé à chaque changement d'app, ce qui coupe toute connexion en cours.

## Goals / Non-Goals

**Goals :**
- Supprimer toute réception radio périodique sur la balise.
- Garder les mêmes gestes pour l'utilisateur : contact de 3 s pour appairer, action unique pour sonner ou arrêter.
- Garder la logique de décision dans `kccommon` (tests Node), et isoler la connexion dans un module de liaison de la montre, réutilisable par la mise à jour des balises.

**Non-Goals :**
- Réduire le scan de la montre ; détecter l'oubli par le mouvement ; changer l'estimateur de distance.
- Authentifier les commandes ou fermer l'UART.
- Compatibilité avec les balises au firmware actuel.

## Decisions

### D1 — Un service GATT de commande sur la balise
La balise déclare par `NRF.setServices` un service KeepClose (UUID 128 bits défini dans `kccommon`), avec une caractéristique en écriture avec réponse. L'UART Espruino est conservé (`{uart: true}`), pour le Web IDE et la future mise à jour.

Commandes, en octets :

| Commande | Octets | Effet |
|---|---|---|
| Arrêter | `00` | fin de la sonnerie |
| Sonner | `01` · CRC bracelet (2, LE) · durée en s (1) | sonne si le CRC est celui du propriétaire ; durée bornée à 30 s |
| Appairer | `02` · CRC bracelet (2, LE) | adopte ce bracelet si le signal de la connexion est « au contact » |

Un refus (mauvais propriétaire, pas au contact) est signalé par une seconde caractéristique en lecture, « dernier résultat » (`00` accepté, `01` refusé), que le bracelet lit après une commande d'appairage.

*Alternatives écartées* :
- appeler des fonctions par le REPL de l'UART : analyse de texte plus lente et plus gourmande en mémoire, et dépendance durable à l'UART ouvert ;
- refuser par une erreur GATT sur l'écriture : à ma connaissance, Espruino ne permet pas de rejeter une écriture depuis `onWrite` (à confirmer pendant le spike S3 ; si c'est possible, la caractéristique de résultat devient inutile).

### D2 — La sonnerie dure le temps de la connexion
Le bracelet se connecte, écrit « sonner » et **garde la connexion ouverte**. Il renouvelle la commande avant l'expiration (durée de 15 s, renouvelée toutes les 10 s), puis écrit « arrêter » et se déconnecte. La balise arrête aussi de sonner sur l'événement `disconnect` et à l'expiration de la durée.

Conséquences :
- l'arrêt est immédiat, puisque la connexion est déjà ouverte ;
- la règle « bracelet hors de portée → silence » découle de la perte de connexion, sans écoute radio ;
- un acquittement par le bouton vaut jusqu'à la fin de la connexion : `acked` est remis à zéro sur `disconnect`.

Les 10 s de la sonnerie N.I.C.O. sont comptées à partir de l'acquittement de la première commande, et non à partir de l'action.

*Alternative écartée* : une connexion par commande (sonner, déconnexion, puis reconnexion pour arrêter). L'arrêt prendrait alors plusieurs secondes, et la balise ne saurait pas que le bracelet est parti.

### D3 — La balise continue d'émettre pendant une connexion
`NRF.setAdvertising` reçoit l'option `whenConnected: true` sur le Puck. Le bracelet continue ainsi de recevoir la trame de la balise connectée et d'estimer sa distance. C'est indispensable au Ti Poucet, qui doit détecter la balise « atteinte » pendant qu'elle sonne.

*Repli si le spike S2 échoue* : le bracelet lit le RSSI de la connexion (`gatt.setRSSIHandler`) et l'injecte dans le registre à la place des trames.

### D4 — Appairage : demandé par le bracelet, décidé par la balise
- **Côté bracelet** (`kccommon`) : au bout de 3 s de contact, `onTagFrame` émet `pairRequest(addr)` au lieu d'appairer. Le module de liaison se connecte, écrit « appairer », lit le résultat, puis appelle `confirmPair(addr)` ou `pairFailed(addr)`. `confirmPair` déclenche l'événement `paired` existant (vibrations, widget). `pairFailed` remet le minuteur de contact à zéro, d'où une nouvelle tentative après 3 s de contact supplémentaires.
- **Côté balise** : `NRF.setRSSIHandler` relève le RSSI de la connexion en cours. La commande n'est acceptée que si ce RSSI est supérieur ou égal à `TAG_PAIRING_RSSI`, une nouvelle constante, calibrée séparément de `PAIRING_RSSI` car la mesure se fait dans l'autre sens. La propriété « on n'adopte qu'au contact » est ainsi conservée sans scan.

Le désappairage automatique ne change pas : il repose sur le champ « propriétaire » de la trame de la balise.

### D5 — Machine d'état de la balise réécrite
`createTag(ownCrc, ownerCrc, emit)` expose désormais :
- `onCommand(bytes, rssi, now)` → `"ok"` ou `"refused"` ;
- `onDisconnect()` ;
- `isRinging(now)` ;
- `button(now)` ;
- `color()` → `"blue"` ou `"green"`.

`onBraceletFrame`, `alert`, `lastSeen` et `TAG_STALE_MS` disparaissent. `encodeBracelet` et le type `0x01` sont supprimés de `kccommon`.

Deux compléments apportés pendant l'implémentation :
- **Firmware balise sans la logique du bracelet.** `kccommon.js` délimite par des marqueurs `@bracelet-only` les sections inutiles à la balise (décodage des trames, commandes, registre, machine d'état du bracelet), et `build.js` les retire du fichier généré pour le Puck. Sans cela, la réécriture faisait grossir la mémoire occupée sur le Puck. Mesure dans l'interpréteur Espruino : 416 blocs contre 424 avant ce change, et un fichier de 12,5 Ko contre 21 Ko.
- **Mesure dès la demande d'appairage.** Le bracelet lisse le RSSI d'une balise dès l'émission de `pairRequest`. Sinon, la balise tout juste confirmée n'a encore aucune mesure, donc elle est « hors de portée », et la montre émet une vibration d'alerte parasite juste après les vibrations d'appairage (défaut observé dans l'émulateur).

### D6 — Module de liaison sur la montre
`keepclose.link.js` est un fichier Storage chargé à la première demande, puis conservé jusqu'au prochain changement d'app. Il gère **une** connexion à la fois, avec une file à deux niveaux : l'appairage passe avant la sonnerie.

API :
- `link.pair(addr, cb)` ;
- `link.ring(addr, cb)`, qui ouvre et entretient la sonnerie ;
- `link.stop()`.

Délais :
- 8 s pour connecter et découvrir le service ;
- reconnexion automatique en Ti Poucet tant que la cible ne change pas.

Côté `kccommon`, `tick()` renvoie `ringTarget`, une adresse ou `null`, à la place de `ringCrc` et `alertCrc`. `list()` indique pour chaque balise `ringing` (sonnerie établie) et `ringPending` (connexion en cours), que l'app affiche « SON » et « ... ». Le code boot compare cette cible à l'état de la liaison et appelle `link.ring` ou `link.stop`. Les nouveaux événements sont :
- `ringFailed` : vibration longue ; en N.I.C.O., la sonnerie est abandonnée ;
- `ringStarted` : marque le début des 10 s.

L'advertising KeepClose et le chien de garde qui le réappliquait sont retirés du code boot.

### D7 — LEDs et cycle de la balise
Le `setInterval` de 2,5 s disparaît du firmware balise. Il reste :
- le bouton : acquittement d'une sonnerie, ou flash d'état suivi du double flash rouge si la pile est faible ;
- la LED verte 1 s à l'adoption ;
- le minuteur du piézo pendant une sonnerie ;
- un journal console limité aux moments où une console est connectée.

Au repos, la balise n'a plus aucun timer actif.

### D8 — Vérification sans matériel
- **Tests Node** : commandes de la balise (propriétaire, refus, durée, renouvellement, acquittement jusqu'à la déconnexion), demande, confirmation et échec d'appairage, cible de sonnerie N.I.C.O. et Ti Poucet, événements `ringFailed` et `ringStarted`.
- **`emulate-puck.js`** : le firmware généré, avec `NRF.setServices`, `setRSSIHandler` et les événements de connexion interceptés. Le script vérifie l'absence de tout appel à `NRF.setScan` et de tout timer au repos.
- **`emulate-bangle.js`** et **`simulate-bangle.js`** : le module de liaison face à un faux GATT (succès, échec de connexion, perte en cours de sonnerie), et l'absence de trame KC dans l'advertising.

## Résultats des essais sur matériel (2026-12-02)

Essais faits avec une Bangle.js 2 et un Puck.js, apps 0.05 à 0.10. Ils répondent en partie aux spikes S1 et S3 ; le reste est indiqué comme tel.

- **La connexion et le service de commande fonctionnent** : appairage accepté par la balise (LED verte, 3 vibrations), commande de sonnerie acceptée.
- **Intervalle de connexion** : avec l'intervalle par défaut de `NRF.connect`, la découverte du service prenait environ 10 s, au-delà du délai de 8 s. Avec `{minInterval: 7.5, maxInterval: 15}`, l'appairage aboutit. Le temps exact entre l'action et la sonnerie reste à chronométrer.
- **Une connexion arrête le scan de la montre, et le redemander ne suffit pas.** Après une connexion à une balise, la montre ne recevait plus aucune trame ; un nouvel appel à `NRF.setScan(callback)` ne changeait rien, seul un redémarrage rétablissait la réception. Il faut appeler `NRF.setScan()` (arrêt) avant de relancer le scan : c'est ce que fait `startScan()` depuis la 0.10. La relance a lieu une fois les échanges terminés (sonnerie établie, fin d'opération), jamais pendant l'ouverture de la connexion.
- **La balise mesure le signal de la connexion** (`NRF.setRSSIHandler`) : -54 dBm relevés avec un PC à distance, et l'appairage au contact passe le seuil provisoire de -50 dBm. Les valeurs au contact, à 1 m et à 3 m restent à relever pour fixer `TAG_PAIRING_RSSI`.
- **Reste à vérifier** : la réception des trames de la balise pendant qu'une sonnerie est en cours (S1 et S2), le comportement avec un téléphone connecté à la montre, et le délai au bout duquel une tentative de connexion vers une balise injoignable est rejetée.
- **Installation de la balise** : l'éditeur du Web IDE peut conserver l'ancien contenu d'un fichier déjà ouvert. Il faut vérifier l'en-tête du fichier avant l'envoi (documenté dans `firmware/puck/README.md`).

## Risks / Trade-offs

- **[Risque majeur] La Bangle.js 2 ne peut pas scanner pendant qu'elle est connectée en central, ou ne peut pas se connecter pendant qu'elle est connectée à un téléphone.** → **Spike S1**, en premier ; il est partagé avec `puck-fw-update-via-bracelet`. Sans scan pendant une connexion, la surveillance N.I.C.O. s'interromprait pendant chaque sonnerie (10 s), et le Ti Poucet devrait reposer sur le RSSI de la connexion. Dans ce cas, s'arrêter et faire arbitrer par l'utilisateur.
- **[Risque] Une tentative `NRF.connect` vers une balise injoignable ne se solde jamais.** Le module de liaison signale l'échec au bout de 8 s, mais n'ouvre aucune autre connexion tant que la promesse de la tentative précédente n'est ni tenue ni rejetée. → À observer pendant le spike S1 : mesurer au bout de combien de temps Espruino rejette la tentative. Si ce délai est long ou infini, chercher comment annuler une tentative en cours.
- **[Risque] `whenConnected` n'est pas disponible ou pas fiable sur le Puck.** → **Spike S2** ; repli décrit en D3.
- **[Risque] `NRF.setRSSIHandler` ne donne pas un RSSI exploitable côté balise.** → **Spike S3** ; repli : accepter l'appairage sans contrôle côté balise. Le contrôle des 3 s de contact côté bracelet reste, mais un bracelet tiers pourrait s'approprier une balise à distance. Ce risque existe déjà de fait par l'UART ouvert.
- **[Risque] Le temps de connexion et de découverte du service dépasse 5 s.** → Mesuré pendant le spike S1. Leviers : intervalle d'émission de la balise à 375 ms, découverte limitée au service KeepClose. Sinon, amender l'objectif de 5 s.
- **[Risque] L'autonomie réelle reste loin du calcul** (environ 30 µA d'émission à +4 dBm, plus le socle Espruino). → Mesure au repos sur 10 min, tâche 6.4. Leviers : puissance d'émission et intervalle.
- **[Trade-off]** La balise n'indique plus « bracelet à portée / en alerte ». L'information reste sur la montre. Accepté par l'utilisateur le 2026-12-01.
- **[Trade-off]** Un changement d'app sur la montre coupe une sonnerie en cours, car le code boot est relancé. En N.I.C.O., l'utilisateur relance l'action. En Ti Poucet, le guidage se reconnecte seul.
- **[Trade-off]** Rupture de compatibilité : montre et balises doivent être mises à jour ensemble.

## Migration Plan

1. Spikes S1 à S3 sur le matériel ; arbitrage si S1 est négatif.
2. Développement : `kccommon`, puis la balise, puis le module de liaison et le code boot de la montre.
3. Réinstaller chaque balise par le Web IDE (procédure de `firmware/puck/README.md`), mettre à jour l'app montre, puis **réappairer** chaque balise par contact : l'ancien appairage côté balise est conservé, mais le geste valide la chaîne.
4. Réaligner les changes `puck-fw-update-via-bracelet` et `validation-terrain-bangle-puck`.

**Rollback** : revenir au commit précédent, réinstaller les balises et l'app. Aucune donnée n'est migrée : `keepclose.json` et `kctag.json` gardent leur format.

## Open Questions

- Valeur de `TAG_PAIRING_RSSI` : à mesurer pendant le spike S3 (sans effet sur l'architecture).
- Intervalle d'émission définitif de la balise (375 ou 500 ms) : à régler selon le temps de connexion et la consommation mesurés.
