# Spec Delta

## MODIFIED Requirements

### Requirement: LEDs d'état en flash
En fonctionnement normal, la balise SHALL signaler son état par un flash bref (≤ 50 ms) toutes les 3 s environ, et jamais par une LED allumée en continu :
- bleu : non appairée ;
- vert : appairée, bracelet reçu depuis moins de 6 s et balise non désignée en alerte ;
- rouge : appairée, et soit désignée en alerte par son bracelet, soit sans trame du bracelet depuis 6 s ou plus.

Seule une mise à jour du firmware SHALL suspendre ces flashs, au profit des signaux de mise à jour.

#### Scenario: Balise neuve
- **WHEN** une balise non appairée est alimentée
- **THEN** elle émet un flash bleu toutes les 3 s environ

#### Scenario: Canne hors du périmètre
- **WHEN** le bracelet propriétaire désigne la balise comme balise en alerte
- **THEN** la balise émet des flashs rouges

#### Scenario: Pendant une mise à jour
- **WHEN** la balise reçoit une mise à jour de son firmware
- **THEN** les flashs d'état sont suspendus et remplacés par le clignotement bleu rapide, puis par le vert ou le rouge prolongé de fin de mise à jour
