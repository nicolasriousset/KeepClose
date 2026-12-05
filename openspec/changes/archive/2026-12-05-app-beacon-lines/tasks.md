# Tasks

## 1. Logique partagée

- [x] 1.1 Dans `kccommon.js`, mesurer (signal lissé et distance) toutes les balises reçues, appairées ou non, et ajouter une liste pour l'affichage : balises appairées triées comme aujourd'hui, puis balises non appairées vivantes, la plus proche d'abord ; les tests Node vérifient l'ordre, la mesure d'une balise non appairée, sa disparition quand elle n'est plus reçue, et qu'elle ne déclenche ni alerte ni sonnerie

## 2. App

- [x] 2.1 Dessiner une ligne par balise dans `keepclose.app.js` : identifiant, distance, signal lissé, états ; vert / rouge / bleu, avec des teintes lisibles sur thème clair comme sur thème sombre ; taille de police réduite si la ligne dépasse la largeur ; vérifier sur une capture de l'émulateur montrant les trois couleurs Couleurs vérifiées sur la montre le 2026-12-05, faute de capture en couleur dans l'émulateur.
- [x] 2.2 Faire lister les mêmes balises par la vue de diagnostic (signal brut / lissé) et retirer ses lignes « non appairée » devenues redondantes ; vérifier sur une capture de l'émulateur
- [x] 2.3 Incrémenter `version`, compléter `ChangeLog`, mettre à jour `firmware/bangle/README.md` ; vérifier que tests, simulation et émulations passent

## 3. Validation sur le matériel

- [x] 3.1 Sur la montre, avec un Puck appairé et un XIAO de test non appairé : vérifier que les deux lignes sont lisibles à bout de bras, avec la bonne couleur, et que la ligne du Puck passe au rouge hors du périmètre Constaté par l'utilisateur sur le matériel le 2026-12-05.
