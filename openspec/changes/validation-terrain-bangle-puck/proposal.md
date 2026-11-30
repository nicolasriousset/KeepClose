# Proposal

## Why

Le change `port-bangle-puck` a été archivé le 2026-11-30, avant la fin de sa validation terrain : le code est écrit, testé sous Node et dans l'interpréteur Espruino réel, et ses fonctions principales ont été essayées sur une Bangle.js 2 et un Puck.js (appairage, alerte, bouton, distances, périmètre). Il reste des vérifications sur le matériel et des mesures qui conditionnent les réglages du produit (seuil de contact, autonomie, portée réelle avec le corps en écran). Ce change les regroupe pour qu'elles ne se perdent pas.

## What Changes

- Terminer les spikes matériel restants : trame KC de la montre visible pendant une connexion, fiabilité du scan intermittent du Puck, piézo audible.
- Vérifier sur le matériel les comportements dont seul le code a été validé : couleurs de la balise, motifs haptiques, widget, tri à deux balises, persistance des réglages, procédures d'installation.
- Mesurer et reporter dans `kccommon` : seuil d'appairage au contact, P1M à +4 dBm, effet du corps en écran ; vérifier qu'un appairage n'aboutit pas à 20 cm sans contact.
- Dérouler les scénarios N.I.C.O. et Ti Poucet de bout en bout, le désappairage automatique, et mesurer l'autonomie ; consigner les résultats dans `firmware/VALIDATION.md`.
- Ajuster les constantes (calibration, fenêtre et période de scan) quand une mesure l'exige, sans changer le comportement spécifié.

Aucun comportement nouveau : si une mesure impose de changer une exigence (par exemple le périmètre par défaut), elle fera l'objet d'un change séparé.

## Capabilities

### New Capabilities
<!-- aucune -->

### Modified Capabilities
<!-- aucune : validation et calibration uniquement (skip_specs: true) -->

## Impact

- `firmware/common/kccommon.js` (constantes de calibration), `firmware/puck/kc-tag.js` (fenêtre et période de scan), fichiers générés par `build.js`.
- Nouveau `firmware/VALIDATION.md` ; `design.md` du change archivé `port-bangle-puck` pour référence (D4, D7, D10).
- Matériel : Bangle.js 2, Puck.js (et piézo), une seconde Bangle ou nRF Connect pour le désappairage, un multimètre ou un PPK pour l'autonomie.
