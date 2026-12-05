# Spec Delta

<!-- Ce delta s'applique aux exigences telles que les laisse le change `tag-commands-by-connection`,
     qui doit être archivé avant celui-ci. -->

## MODIFIED Requirements

### Requirement: LEDs d'état à la demande
Hors mise à jour de son firmware, la balise SHALL n'allumer aucune LED tant qu'on ne le lui demande pas. Sur un appui du bouton hors sonnerie, elle SHALL émettre un flash bref (≤ 50 ms) de la couleur de son état :
- bleu : non appairée ;
- vert : appairée.

Pendant une mise à jour du firmware, les signaux de mise à jour SHALL remplacer ce comportement.

#### Scenario: Balise au repos
- **WHEN** personne n'appuie sur le bouton et qu'aucun appairage, aucune sonnerie ni aucune mise à jour n'a lieu
- **THEN** aucune LED de la balise ne s'allume

#### Scenario: Balise neuve
- **WHEN** l'utilisateur appuie sur le bouton d'une balise non appairée
- **THEN** elle émet un flash bleu

#### Scenario: Balise appairée
- **WHEN** l'utilisateur appuie sur le bouton d'une balise appairée et silencieuse
- **THEN** elle émet un flash vert, que le bracelet soit à portée ou non

#### Scenario: Pendant une mise à jour
- **WHEN** la balise reçoit une mise à jour de son firmware
- **THEN** elle affiche le clignotement bleu rapide, puis le vert ou le rouge prolongé de fin de mise à jour, sans appui sur le bouton
