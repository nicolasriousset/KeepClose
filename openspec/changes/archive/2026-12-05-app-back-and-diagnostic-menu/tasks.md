# Tasks

## 1. Réglage mémorisé

- [x] 1.1 Ajouter à `kccommon.js` le réglage `diag` (faux par défaut, `setDiag`, présent dans `toJSON`) ; les tests Node vérifient la valeur par défaut, la mémorisation et le rechargement
- [x] 1.2 Ajouter `KC.setDiag` au code boot et l'entrée « Diagnostic » à `keepclose.settings.js`, y compris quand le code boot n'est pas chargé (écriture directe dans `keepclose.json`) ; vérifier dans `emulate-bangle.js` que le réglage est persisté

## 2. App

- [x] 2.1 Dans `keepclose.app.js`, afficher la flèche de retour (`back` de `Bangle.setUI`) qui ramène au cadran, en gardant le bouton physique sur l'action ; vérifier dans l'émulateur qu'un appui sur le bouton exécute l'action sans fermer l'app, et qu'une capture d'écran montre la flèche
- [x] 2.2 Piloter la vue de diagnostic par le réglage `diag` et supprimer le glissement ; vérifier dans l'émulateur que la vue suit le réglage, qu'elle reste active après relance de l'app, et qu'un glissement ne change rien
- [x] 2.3 Incrémenter `version`, compléter `ChangeLog`, mettre à jour `firmware/bangle/README.md` et le `README.md` racine (retour au cadran, entrée « Diagnostic ») ; vérifier que tests, simulation et émulations passent

## 3. Validation sur le matériel

- [x] 3.1 Sur la montre : toucher la flèche ramène au cadran ; activer « Diagnostic », fermer et rouvrir l'app : la vue de diagnostic est toujours là Constaté par l'utilisateur sur le matériel le 2026-12-05.
