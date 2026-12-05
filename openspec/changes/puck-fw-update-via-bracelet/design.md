# Design

## Context

Voir `proposal.md` pour la motivation. État actuel du code qui conditionne l'approche :

- **Installation de la balise** : le firmware balise est installé avec le Web IDE, en mode « Flash ». Le code est alors écrit dans le fichier Storage `.bootcde`, exécuté à chaque démarrage. Le fichier généré `firmware/puck/dist/kc-tag.js` fait environ 12,5 Ko : la partie de `kccommon` utile à la balise y est inlinée et les commentaires conservés. Un envoi « en RAM » sature déjà la mémoire du Puck (voir `firmware/puck/README.md`).
- **État persistant de la balise** : le bracelet propriétaire est stocké dans `kctag.json`, distinct de `.bootcde`.
- **Absence de version** : la balise publie `[4B 43 02 | owner(2)]`, sans version. `kccommon.decode` accepte les trames de 5 octets ou plus, donc un octet de plus est ignoré par le code actuel.
- **Prérequis** : ce design suppose le change `tag-commands-by-connection` implémenté. La balise n'a alors plus aucun timer au repos, elle expose un service de commande, et la montre dispose d'un module de liaison (`keepclose.link.js`) qui gère une seule connexion à la fois. `build.js` retire déjà du firmware balise la logique réservée au bracelet (environ 12,5 Ko générés).
- **Côté montre** :
  - l'appairage au contact repose sur `pairStart` dans `createBracelet().onTagFrame`, qui émet `pairRequest` pour les balises non appairées uniquement ;
  - la montre scanne en continu, n'émet plus de trame KeepClose, et le code boot est relancé à chaque changement d'app.
- **UART du Puck** : le Puck expose l'UART Nordic d'Espruino (REPL), ouvert. Tout appareil connecté peut y exécuter du code. Ce change s'appuie sur ce point, dont il assume le risque (voir Risques).
- **Pièges Espruino déjà connus** : pas de hoisting global, `clearInterval(undefined)` efface tous les timers, mémoire du Puck d'environ 2 500 blocs.

## Goals / Non-Goals

**Goals :**
- Mettre à jour une balise, quelle que soit sa version de départ (y compris la version 0 actuelle, qui ignore tout de la mise à jour), par un simple contact avec la montre.
- Ne jamais laisser une balise sans firmware fonctionnel : en cas d'échec à n'importe quelle étape, l'ancien firmware redémarre.
- Garder la logique de décision (quand mettre à jour, état « en mise à jour ») dans `kccommon`, testée sous Node, et le transfert dans un module de la montre chargé seulement quand il sert.

**Non-Goals :**
- Authentifier ou chiffrer le transfert, fermer l'UART du Puck (change ultérieur).
- Mettre à jour plusieurs balises en parallèle, ou à distance sans contact.
- Mettre à jour `kctag.json` ou migrer son format.

## Decisions

### D1 — La version est une constante du firmware balise, publiée dans la trame
- `kc-tag.js` déclare `var FW_VERSION = <n>;`, un entier de 1 à 255. Le firmware actuel, qui ne publie rien, vaut 0.
- `encodeTag(owner, refPower, version)` ajoute l'octet de version après la puissance de référence (change `xiao-tag-port`), et `decode` renvoie `version: data[6]`, ou 0 si l'octet est absent.
- Le firmware balise est le même pour le Puck.js et le XIAO nRF52840 : la mise à jour par la montre doit donc valoir pour les deux cartes. Sur le XIAO, le code de démarrage est aussi dans `.bootcde` ; ce point reste à vérifier par le spike S2, sur chaque carte.
- `createBracelet` garde `b.fwVersion` par balise.

*Alternative écartée* : une version lue par GATT. Elle imposerait une connexion à chaque contrôle.

### D2 — Le firmware balise est un fichier de l'app montre, produit par `build.js`
`build.js` produit, en plus de `puck/dist/kc-tag.js` :
- `bangle/keepclose/kctagfw.js` : le même code, **allégé** par un retrait prudent des commentaires de ligne et de bloc, des lignes vides et de l'indentation. Le contenu des chaînes est préservé par un petit lexeur (chaînes, regex simples). Cible : moins de 8 Ko, à confirmer par mesure.
- `bangle/keepclose/kctagfw.json` : `{ version, size, crc }`, où `crc` est le CRC32 standard, identique à `E.CRC32` d'Espruino.

Les deux fichiers sont ajoutés aux entrées `storage` de `metadata.json`.

Une **garde de build** empêche d'oublier d'incrémenter la version : si le CRC du firmware généré diffère de celui du manifeste commité alors que `FW_VERSION` n'a pas changé, `build.js` échoue avec le message « incrémenter FW_VERSION ».

*Alternatives écartées* :
- un minifieur externe (uglify, terser) : dépendance npm, et risque sur les particularités Espruino ;
- transférer le fichier non allégé : environ 12,5 Ko, soit un transfert plus long et plus de place en flash.

### D3 — Décision de mise à jour dans `kccommon`
`createBracelet(ownCrc, saved, emit, opts)` reçoit `opts.fwVersion`, la version embarquée.

Dans `onTagFrame`, un **minuteur de contact** (`contactStart`) suit désormais **toutes** les balises, appairées ou non :
- si le RSSI reste au-dessus du seuil pendant `PAIRING_MS`, une balise non appairée fait l'objet d'une demande d'appairage (`pairRequest`), comme aujourd'hui ; la mise à jour n'est envisagée qu'une fois l'appairage confirmé par la balise ;
- ensuite, si `b.fwVersion < opts.fwVersion`, qu'aucune mise à jour n'est en cours et que ce contact n'en a pas déjà déclenché une, le module émet `emit("updateNeeded", addr)`.

Il faut rompre le contact (RSSI sous le seuil) pour réarmer le déclenchement. Ainsi, un échec ne relance pas une boucle de tentatives tant que la balise reste posée.

API ajoutée :
- `startUpdate(addr, now)` et `endUpdate(addr, ok, now)` ;
- `isUpdating(addr)`.

Une balise en cours de mise à jour est exclue de `vibrate` et de la balise publiée en alerte. Elle retrouve la surveillance normale à sa prochaine trame, ou au plus tard `UPDATE_GRACE_MS` (30 s) après `endUpdate`.

### D4 — Transport : REPL Espruino par l'UART Nordic, avec acquittements
La montre se connecte à la balise (`NRF.connect(addr)`), active les notifications sur la caractéristique TX (`6e400003-…`) et écrit sur RX (`6e400002-…`) par tranches de 20 octets. Toutes les commandes commencent par `\x10`, ce qui coupe l'écho.

Séquence :
1. **Prélude** : un court programme qui installe `global.UPD` sur la balise (voir D5).
2. **Blocs** : `UPD.w(<offset>,"<base64>")` pour 384 octets bruts à la fois. La balise répond `ACK <offset>`. La montre n'envoie le bloc suivant qu'à réception de cet accusé (contrôle de flux simple, reprise impossible mais détection fiable des pertes).
3. **Fin** : `UPD.end(<size>,<crc>)`. La balise répond `OK` ou `FAIL <raison>`, puis redémarre.

Les deux appareils appliquent un délai d'attente :
- la montre : 10 s par accusé et 120 s au total ;
- la balise : 15 s sans bloc (D5).

*Alternatives écartées* :
- un service GATT dédié à la mise à jour : il doit déjà exister sur la balise, donc inutilisable pour la première mise à jour depuis la version 0 ;
- le DFU Nordic : il remplace le firmware Espruino lui-même, ce qui n'est pas le besoin ici.

### D5 — Le prélude prend la main sur la balise, quelle que soit sa version
Le prélude est envoyé par la montre. Il ne dépend donc d'aucun crochet dans l'ancien firmware. Il :
- arrête l'ancien firmware : `clearInterval()` et `clearTimeout()` sans argument, ce qui est **volontaire** et efface tous les timers ; `clearWatch()` ; `NRF.setScan()` ; LEDs et piézo à 0 ;
- démarre le clignotement bleu à 200 ms et le chien de garde de 15 s ;
- définit `UPD.w`, qui écrit dans le fichier `kctag.new` par `Storage.write(name, data, offset, size)` et réarme le chien de garde ;
- définit `UPD.end`, qui contrôle `size` et `E.CRC32(Storage.read("kctag.new"))`.

En cas de succès, la bascule se fait par `Storage.write(".bootcde", Storage.read("kctag.new"))`. La lecture est mappée en mémoire et ne charge pas le fichier en RAM. Suivent l'effacement de `kctag.new`, la LED verte 3 s, puis `E.reboot()`.

En cas d'échec (CRC, taille, chien de garde) : effacement de `kctag.new`, LED rouge 3 s, `E.reboot()`. `.bootcde` n'a pas été touché, l'ancien firmware redémarre.

`kctag.json` n'est jamais écrit par le prélude.

### D6 — Module de transfert chargé à la demande sur la montre
`keepclose.upd.js` est un fichier Storage évalué seulement quand `updateNeeded` survient. Cela épargne la RAM du code boot. La connexion est demandée au module de liaison `keepclose.link.js`, qui reçoit une troisième sorte d'opération (« mise à jour ») : elle passe après un appairage en attente, interrompt une sonnerie en cours, et aucune autre connexion n'est ouverte pendant le transfert. Ce module :
- appelle `core.startUpdate`, puis vibre selon le motif de début ;
- obtient la connexion du module de liaison, envoie le prélude, puis les blocs, en exposant `KC.update = { addr, pct }` pour l'app ;
- appelle `core.endUpdate`, vibre selon le motif de succès ou d'échec et ferme la connexion dans tous les cas.

L'app affiche « MAJ xx % » sur la ligne de la balise concernée. Le scan continu de la montre n'est **pas** arrêté, sous réserve du spike S1.

### D7 — Vérification sans matériel
- **`kccommon`** : tests Node (version dans les trames, déclenchement, réarmement, exclusion de l'alerte, délai de grâce).
- **`build.js`** : le firmware allégé s'exécute dans l'interpréteur Espruino, et la garde de version échoue quand elle le doit.
- **`emulate-puck.js`** : dans l'interpréteur réel, sur le firmware **version 0 actuel** puis sur le nouveau :
  - prélude, blocs, `end` ;
  - CRC faux ;
  - chien de garde ;
  - `.bootcde` remplacé ou intact ;
  - `kctag.json` conservé.

  `E.reboot` est intercepté.
- **`emulate-bangle.js`** : le module de transfert, face à un faux GATT qui relaie vers une seconde instance de l'interpréteur, ou qui simule les accusés.

## Écarts constatés à l'implémentation (2026-12-05)

- **Noms et format des fichiers embarqués (D2)** : `kctagfw.txt` (firmware allégé, 7 163 octets, installé sous le nom `kctagfw`) et `kctagpre.txt` (prélude allégé, installé sous le nom `kctagpre`), et non `kctagfw.js`. L'App Loader transforme les fichiers `.js` qu'il installe (allègement, pré-analyse) : les octets transférés aux balises auraient changé. Le firmware allégé doit rester en ASCII, ce que `build.js` vérifie.
- **Taille et somme de contrôle (D2, D4)** : la montre les calcule sur le fichier réellement installé (`Storage.read("kctagfw")`, `E.CRC32`), au lieu de les lire dans le manifeste. Une conversion de fins de ligne en route reste ainsi sans effet. Le manifeste `kctagfw.json` sert à la version et à la garde de build.
- **Prélude (D5)** : c'est un fichier source, `firmware/puck/kc-update-prelude.js`, allégé par `build.js`. Fonctions : `UPD.b(taille)` (arrêt de l'ancien firmware, compactage de la mémoire flash si la place manque, clignotement bleu, chien de garde), `UPD.w(position, base64)`, `UPD.e(crc)`. Réponses : `KC:R;`, `KC:A<position>;`, `KC:OK;`, `KC:F<raison>;`, écrites par `Bluetooth.print`.
- **Premier appairage (D3)** : le contact qui a servi à l'appairage vaut pour la mise à jour. Elle est demandée à la première trame au contact qui suit la confirmation de l'appairage, sans nouveau délai de 3 s.
- **Reprise du scan (D6)** : le module de liaison relance le scan une fois la balise prête (`KC:R;`), pendant le transfert. Ce point n'est vérifiable que sur le matériel (spike S1).
- **Vibrations** : les séquences de la montre se suivent désormais sans se mélanger (appairage, puis début de mise à jour).
- **Changement d'app pendant un transfert** : le code boot de la montre est relancé et la connexion coupée. La mise à jour échoue, la balise garde son ancien firmware ; il faut la reposer contre la montre.
- **Firmware de version 0 dans `emulate-puck.js`** : c'est celui du commit `5cdaf74`, relu dans l'historique git. Sans git, cet essai est sauté et seul le firmware courant est mis à jour.

## Risks / Trade-offs

- **[Risque] La Bangle.js 2 ne peut pas se connecter en central pendant qu'elle scanne, ou pendant qu'elle est connectée à un téléphone.** → **Spike S1**, déjà prévu par `tag-commands-by-connection` (sa tâche 1.1) : reprendre son résultat. Repli si le scan doit être suspendu : la surveillance des autres balises s'interrompt pendant le transfert (moins de 60 s). Cela contredirait l'exigence « Surveillance maintenue », qu'il faudrait alors amender dans ce change, avec l'accord de l'utilisateur.
- **[Risque] Le Puck manque de place en flash pour `.bootcde` et `kctag.new` à la fois.** → **Spike S2** (`Storage.getFree()`) ; l'allègement (D2) réduit la taille. Repli : `Storage.compact()` avant le transfert, puis, en dernier recours, effacement de `.bootcde` juste avant la bascule (fenêtre de risque courte, documentée).
- **[Risque] Une balise installée par `save()` en RAM plutôt qu'en « Flash » redémarre sur son ancien état sauvegardé au lieu du nouveau `.bootcde`.** → Le spike S2 vérifie l'ordre de démarrage. Le prélude efface l'état sauvegardé si nécessaire. Le README impose déjà le mode Flash.
- **[Risque] Débit BLE trop faible.** → **Spike S3** : mesurer le temps de transfert d'environ 12 Ko. L'objectif est de moins de 60 s ; la limite de 120 s laisse de la marge.
- **[Risque] Le lexeur d'allègement corrompt une chaîne ou une regex.** → Garde : le firmware allégé doit passer `emulate-puck.js` à l'identique du firmware complet.
- **[Risque de sécurité] UART ouvert : n'importe qui à portée peut reprogrammer une balise.** → Le risque est préexistant et accepté pour le prototype. Il sera traité par un change dédié (UART fermé, service signé, gestion de clé).
- **[Trade-off]** Il faut rompre le contact pour retenter après un échec. C'est un geste de plus, mais cela évite les boucles et les vibrations répétées.

## Migration Plan

1. Publier l'app montre avec le firmware balise version 1, celui de ce change.
2. Les balises actuelles publient la version 0. Au prochain contact (réappairage volontaire), elles sont mises à jour par le prélude, qui ne dépend pas de leur firmware.
3. **Rollback** : réinstaller une app montre embarquant une version supérieure qui contient l'ancien code, puisqu'il n'y a jamais de rétrogradation. En dépannage, utiliser le Web IDE comme aujourd'hui.

## Open Questions

- Taille finale du firmware allégé et durée réelle du transfert : mesures des spikes S2 et S3. Elles n'affectent pas l'architecture.
