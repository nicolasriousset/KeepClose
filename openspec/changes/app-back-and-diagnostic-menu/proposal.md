# Proposal

## Why

Aux essais du 2026-12-02, deux points de l'app KeepClose se sont révélés difficiles à deviner. On ne voit pas comment revenir au cadran : seul un appui long sur le bouton le permet, car l'appui court déclenche l'action. Et la vue de diagnostic s'ouvre par un glissement que rien n'indique, et qui se déclenche parfois par erreur. De plus, cette vue se referme à chaque réouverture de l'app, ce qui gêne pendant les essais.

## What Changes

- **Flèche de retour** : l'app affiche en haut à gauche la flèche de retour standard de la montre. La toucher ramène au cadran. Le bouton physique garde son rôle dans l'app (l'action) ; l'appui long continue de fonctionner.
- **Entrée « Diagnostic » dans les réglages** : elle active ou désactive la vue de diagnostic de l'app. Le choix est mémorisé : la vue reste active quand on rouvre l'app ou qu'on redémarre la montre.
- **Suppression du glissement** qui basculait la vue de diagnostic.
- La vue de diagnostic elle-même ne change pas (réception des trames, état de la liaison, balises vues non appairées, journal des connexions). Elle entre dans la spec, où elle n'était pas décrite.

Hors périmètre : le contenu de la vue normale, et l'accès aux réglages depuis l'app (toucher le haut de l'écran), qui restent tels quels.

## Capabilities

### New Capabilities
<!-- aucune -->

### Modified Capabilities
- `bracelet-interface` : deux exigences ajoutées, « Retour au cadran depuis l'app » et « Vue de diagnostic ». Aucune exigence existante n'est modifiée.

## Impact

- **Code** :
  - `firmware/bangle/keepclose/keepclose.app.js` : flèche de retour, suppression du glissement, vue de diagnostic pilotée par le réglage ;
  - `keepclose.settings.js` : entrée « Diagnostic » ;
  - `firmware/common/kccommon.js` : réglage `diag` mémorisé avec les autres dans `keepclose.json` ;
  - `keepclose.boot.js` : méthode `KC.setDiag`.
- **Outils** : tests Node, `emulate-bangle.js` (le glissement y est simulé aujourd'hui).
- **Documentation** : `firmware/bangle/README.md` et `README.md` racine.
- **Autres changes ouverts** : aucun conflit, car ce change n'ajoute que des exigences.
