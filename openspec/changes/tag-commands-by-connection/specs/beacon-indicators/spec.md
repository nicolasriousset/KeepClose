# Spec Delta

## ADDED Requirements

### Requirement: LEDs d'état à la demande
La balise SHALL n'allumer aucune LED tant qu'on ne le lui demande pas. Sur un appui du bouton hors sonnerie, elle SHALL émettre un flash bref (≤ 50 ms) de la couleur de son état :
- bleu : non appairée ;
- vert : appairée.

#### Scenario: Balise au repos
- **WHEN** personne n'appuie sur le bouton et qu'aucun appairage ni aucune sonnerie n'a lieu
- **THEN** aucune LED de la balise ne s'allume

#### Scenario: Balise neuve
- **WHEN** l'utilisateur appuie sur le bouton d'une balise non appairée
- **THEN** elle émet un flash bleu

#### Scenario: Balise appairée
- **WHEN** l'utilisateur appuie sur le bouton d'une balise appairée et silencieuse
- **THEN** elle émet un flash vert, que le bracelet soit à portée ou non

## MODIFIED Requirements

### Requirement: Confirmation d'appairage sur la balise
Quand la balise adopte un nouveau bracelet propriétaire, elle SHALL allumer sa LED verte pendant 1 s.

#### Scenario: Contact avec le bracelet
- **WHEN** la balise vient d'adopter un bracelet
- **THEN** la LED verte s'allume 1 s, puis s'éteint

### Requirement: Autonomie de la balise
La balise SHALL ne jamais scanner et ne faire aucun flash périodique. Hors connexion et hors sonnerie, sa consommation moyenne SHALL rester compatible avec plusieurs mois d'autonomie sur CR2032 (objectif : 60 µA au plus en moyenne, à confirmer par la mesure).

#### Scenario: Latence de sonnerie
- **WHEN** le bracelet, à portée, se connecte à la balise pour la faire sonner
- **THEN** la balise commence à sonner en moins de 5 s après l'action de l'utilisateur

#### Scenario: Consommation au repos
- **WHEN** la balise est appairée, sans connexion ni sonnerie, pendant 10 min
- **THEN** sa consommation moyenne mesurée est inférieure ou égale à 60 µA

### Requirement: Niveau de pile consultable
La balise SHALL exposer son niveau de pile en pourcentage sur la console Espruino. Quand ce niveau est sous 15 %, elle SHALL ajouter un double flash rouge au flash d'état demandé par le bouton.

#### Scenario: Pile faible
- **WHEN** l'utilisateur appuie sur le bouton d'une balise silencieuse dont la pile est sous 15 %
- **THEN** le flash d'état est suivi d'un double flash rouge

## REMOVED Requirements

### Requirement: LEDs d'état en flash
**Reason**: sans écoute radio, la balise ne sait plus si le bracelet est à portée ni si elle est en alerte ; et un flash toutes les 2,5 s coûte à peu près autant que l'émission radio.
**Migration**: voir « LEDs d'état à la demande ». L'état « à portée / hors de portée » se lit sur la montre (widget et app).
