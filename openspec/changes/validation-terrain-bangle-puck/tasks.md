# Tasks

Reprise des vérifications du change archivé `2026-11-30-port-bangle-puck` (numéros d'origine entre parenthèses). Chaque résultat est consigné dans `firmware/VALIDATION.md`.

## 1. Spikes matériel restants

- [ ] 1.1 (1.1) Vérifier avec nRF Connect que la trame KC de la Bangle.js 2 reste visible pendant une connexion (App Loader ou Gadgetbridge) ; consigner le résultat et la version du firmware Espruino (D4)
- [ ] 1.2 (1.3) Vérifier qu'une fenêtre de scan de 600 ms toutes les 2,5 s du Puck.js capte la trame de la Bangle dans au moins 95 % des fenêtres (adoption du propriétaire, LED verte ou rouge selon l'état)
- [ ] 1.3 (1.4) Raccorder le piézo au Puck.js (broches à confirmer selon la révision), vérifier qu'il est audible à 3 m et que le motif bip-bip suit 100/100/100/700 ms ; mettre à jour `PIEZO_A` / `PIEZO_B` si besoin

## 2. Vérifications matériel du code déjà écrit

- [ ] 2.1 (3.2, 3.3) Balise : vérifier sur la console la réception des trames du bracelet, puis chaque couleur de LED (vert à portée, rouge en alerte, vert 1 s à l'adoption, double flash rouge sous 15 % de pile)
- [ ] 2.2 (3.4) Balise : acquittement d'une sonnerie par le bouton, et flash d'état à la demande hors sonnerie
- [ ] 2.3 (4.3) Montre : vérifier chaque motif haptique (vibration longue en cas d'échec de sonnerie, ×2 longue en fin de trajet, 50 ms d'accusé d'action)
- [ ] 2.4 (4.4) Montre : arrêt d'une sonnerie par le bouton depuis le cadran, et aucune action du bouton hors alerte
- [ ] 2.5 (4.5, 4.6) Montre : widget rouge avec une balise hors du périmètre ; tri des balises par distance dans l'app avec deux balises
- [ ] 2.6 (4.7) Montre : la désactivation fait disparaître la trame KC dans nRF Connect ; le mode et le périmètre persistent après redémarrage
- [ ] 2.7 (4.8, 3.6) Dérouler les procédures d'installation des README sur une montre et un Puck réinitialisés

## 3. Calibration

- [ ] 3.1 (5.1) Mesurer avec l'écran de débogage, Puck à +4 dBm, le RSSI lissé à 0,5 / 1 / 2 / 3 / 5 m face à la balise puis dos à la balise ; reporter P1M et n dans `kccommon.js` et l'effet du corps en écran dans `VALIDATION.md`
- [ ] 3.2 (5.1) Mesurer le RSSI au contact et fixer `PAIRING_RSSI` ; vérifier qu'un appairage n'aboutit pas à 20 cm sans contact

## 4. Validation de bout en bout

- [ ] 4.1 (5.2) Dérouler les scénarios N.I.C.O. avec la balise sur une canne : appairage, sortie du périmètre, snooze par le bouton, retour, sonnerie, annulation, acquittement sur la balise
- [ ] 4.2 (5.3) Dérouler un parcours Ti Poucet avec 3 balises : guidage, atteinte, fin de trajet, nouveau trajet, pause
- [ ] 4.3 (5.4) Vérifier le désappairage automatique avec deux Bangle, ou une Bangle et un faux bracelet émis depuis nRF Connect
- [ ] 4.4 (5.5) Mesurer l'autonomie : courant moyen du Puck (cible de plusieurs semaines sur CR2032) et décharge de la Bangle sur 24 h (cible ≥ 2 jours) ; ajuster la fenêtre et la période de scan du Puck si besoin (par exemple 300 ms toutes les 3 s) avec `TAG_STALE_MS`, puis relancer tests et émulations
