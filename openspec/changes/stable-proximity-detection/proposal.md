# Proposal

## Why

Aux essais du 2026-12-02, vers 6 m, la montre ne reçoit plus qu'une partie des trames de la balise, et l'alerte alterne : elle vibre, s'arrête, puis reprend. La logique actuelle réagit en effet à chaque trame isolée. Six secondes sans trame suffisent à déclarer la balise perdue, et une seule trame reçue suffit à la déclarer revenue. Côté radio, il ne reste presque aucune marge : le Puck.js émet déjà à sa puissance maximale et ne prend pas en charge le mode longue portée. La stabilité doit donc venir de la décision.

## What Changes

- **Retour confirmé** : une balise hors de portée ne redevient « à portée » qu'après plusieurs trames reçues en peu de temps (3 trames en 5 s) et une distance estimée revenue sous le seuil proche. Une trame isolée ne suffit plus à arrêter l'alerte ni à lever une sourdine.
- **Trous de réception tolérés** : une balise à portée n'est déclarée perdue qu'après 10 s sans trame, au lieu de 6 s. En contrepartie, une perte réelle de signal est signalée 4 s plus tard. Le passage hors de portée par la distance reste immédiat.
- **Pas de fausse alerte au démarrage de la surveillance** : après un redémarrage de la montre ou un changement d'app, une balise appairée n'est déclarée perdue qu'au bout de ces mêmes 10 s sans trame. Aujourd'hui, elle est hors de portée tant qu'aucune trame n'est arrivée ; avec le retour confirmé, ce défaut durerait plus longtemps à chaque changement d'app.
- Les trois durées sont des constantes, à ajuster après essais.

Ce qui ne change pas : la notion de balise « vivante » (une trame dans les 6 dernières secondes), toujours utilisée pour choisir la balise à faire sonner, pour le guidage Ti Poucet et pour l'affichage.

Hors périmètre :
- un nouvel estimateur de distance (meilleur signal récent au lieu de la moyenne lissée) et la recalibration : la distance affichée reste celle d'aujourd'hui ;
- une émission plus fréquente de la balise, qui coûterait de l'autonomie ;
- la détection par le mouvement.

## Capabilities

### New Capabilities
<!-- aucune -->

### Modified Capabilities
- `proximity-alert` :
  - « Balise vivante » : la perte de signal d'une balise à portée passe de 6 s à 10 s, y compris au démarrage de la surveillance ;
  - « Périmètre avec hystérésis » : le retour à portée exige une confirmation par plusieurs trames ;
  - « Levée automatique du snooze » : elle suit le retour confirmé.
- `bracelet-interface` : « Surveillance en arrière-plan » précise le délai de reprise d'une alerte après un changement d'app.

## Impact

- **Code** : `firmware/common/kccommon.js` (état « à portée / hors de portée » de chaque balise, constantes) et ses tests ; fichiers générés par `build.js`. Aucun changement sur la balise ni sur le protocole.
- **Outils** : `simulate-bangle.js` et `emulate-bangle.js`, dont plusieurs scénarios reposent sur les délais actuels.
- **Autres changes ouverts** :
  - `tag-commands-by-connection` supprime « Publication de la balise en alerte » dans la même spec ; il n'y a pas de conflit ;
  - `puck-fw-update-via-bracelet` modifie « Alerte vibrante », que ce change ne touche pas.
- **Comportement utilisateur** :
  - l'alerte ne s'interrompt plus sur une trame isolée ;
  - elle s'arrête 1 à 2 s plus tard qu'aujourd'hui quand la balise revient vraiment ;
  - une perte de signal brutale est signalée au bout de 10 s au lieu de 6 s.
