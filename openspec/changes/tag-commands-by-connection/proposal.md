# Proposal

## Why

La balise Puck.js écoute aujourd'hui la radio 600 ms toutes les 2,5 s pour recevoir les ordres du bracelet. Cette écoute représente environ 1,3 mA en moyenne, soit 40 fois le coût de l'émission de sa trame (environ 30 µA) : d'après les fiches techniques, une pile CR2032 ne tiendrait qu'environ une semaine, loin de l'objectif de plusieurs semaines. Or une balise connectable écoute déjà, pour un coût presque nul, pendant quelques centaines de microsecondes après chacune de ses trames. Le bracelet peut donc lui parler en se connectant à elle, seulement quand il a quelque chose à dire. Ces chiffres sont des ordres de grandeur calculés, à confirmer par la mesure.

## What Changes

- **La balise n'écoute plus la radio** (**BREAKING**) : elle ne scanne plus du tout. Elle émet sa trame et accepte les connexions du bracelet.
- **Commandes par connexion** : le bracelet se connecte à la balise pour la faire sonner ou pour l'appairer. Chaque commande est acquittée par la connexion, alors qu'aujourd'hui le bracelet diffuse l'ordre en espérant qu'une fenêtre d'écoute de la balise le capte.
- **Sonnerie** :
  - la balise sonne tant que le bracelet reste connecté et renouvelle l'ordre ;
  - elle se tait dès la fin de la connexion (arrêt demandé, annulation, bracelet hors de portée) ;
  - l'arrêt devient quasi immédiat ; le démarrage dépend du temps de connexion (objectif : 5 s au plus, contre 3 s aujourd'hui).
- **Appairage** : le geste ne change pas (balise tenue 3 s contre la montre). La montre se connecte alors à la balise et lui transmet son identifiant. La balise n'accepte que si elle mesure elle-même un signal « au contact », et l'appairage n'est confirmé sur la montre qu'une fois accepté par la balise.
- **Le bracelet n'émet plus de trame KeepClose** (**BREAKING**) : plus personne ne l'écoute. La trame de type 0x01 et la publication de la « balise en alerte » sont supprimées.
- **LEDs de la balise à la demande** :
  - plus de flash périodique : un flash toutes les 2,5 s coûte à peu près autant que l'émission radio ;
  - plus d'état vert/rouge « bracelet à portée / en alerte » : la balise ne sait plus où est le bracelet ;
  - un appui sur le bouton fait flasher l'état : bleu (non appairée) ou vert (appairée), suivi du double flash rouge si la pile est faible ;
  - la LED verte de confirmation d'appairage est conservée.
- **La balise continue d'émettre sa trame pendant une connexion**, pour que le bracelet continue de mesurer sa distance pendant une sonnerie (indispensable au guidage Ti Poucet).

Hors périmètre :
- réduction du scan de la montre et détection par le mouvement (leviers 2 et 3 de l'analyse du 2026-12-01) ;
- signalement de la pile faible de la balise sur la montre ;
- authentification des commandes : comme aujourd'hui, la balise ne vérifie que l'identifiant de son propriétaire.

## Capabilities

### New Capabilities
<!-- aucune -->

### Modified Capabilities
- `ble-protocol` :
  - suppression de la trame du bracelet et de l'échange sans connexion ;
  - ajout des commandes par connexion ;
  - la trame de la balise devient connectable et continue pendant une connexion.
- `beacon-ring` : déclenchement, durée, arrêt et acquittement de la sonnerie par connexion.
- `pairing` : appairage confirmé par la balise, via une connexion au contact.
- `beacon-indicators` : LEDs à la demande, plus d'écoute radio, nouvel objectif d'autonomie.
- `proximity-alert` : suppression de la publication de la balise en alerte.
- `trail-guidance` : la balise visée sonne par connexion.
- `bracelet-interface` : le bracelet n'émet plus de trame ; désactivé, il ne se connecte plus aux balises.

## Impact

- **Code** :
  - `firmware/common/kccommon.js` : machine d'état de la balise réécrite (commandes au lieu de trames) ; côté bracelet, demande d'appairage et cible de sonnerie au lieu des champs de trame ; suppression de `encodeBracelet` ;
  - `firmware/puck/kc-tag.js` : suppression du scan et du cycle de flash, service GATT de commande, émission maintenue pendant une connexion ;
  - `firmware/bangle/keepclose/` : nouveau module de liaison (connexion, commandes, une seule connexion à la fois), suppression de l'advertising KC dans le code boot ;
  - tests Node, `simulate-bangle.js`, `emulate-bangle.js` et `emulate-puck.js` adaptés.
- **Compatibilité** : les balises et la montre doivent être mises à jour ensemble. Les balises existantes sont réinstallées par le Web IDE, puisque la mise à jour par la montre n'existe pas encore.
- **Autres changes ouverts** :
  - `puck-fw-update-via-bracelet` : ses deltas portent sur des exigences supprimées ou modifiées ici (« Échange sans connexion », « LEDs d'état en flash », « Trame d'advertising de la balise »). Il sera réaligné, et il réutilisera le module de liaison ;
  - `validation-terrain-bangle-puck` : les tâches sur la trame de la montre et sur la fenêtre de scan du Puck deviennent sans objet et seront remplacées.
- **Matériel** : aucun changement. Trois points sont à vérifier par spike : connexion de la montre pendant qu'elle scanne, émission de la balise pendant une connexion, mesure du signal par la balise pendant une connexion.
