# Spec Delta

## MODIFIED Requirements

### Requirement: Estimation de distance lissée
Pour chaque balise reçue, le bracelet SHALL lisser le RSSI par une moyenne exponentielle (coefficient 0,1), initialisée par la première mesure. La distance SHALL être estimée par `10^((P1m − RSSIlissé) / (10 × n))`. P1m est la puissance de référence à 1 m publiée par la balise ou, à défaut, une valeur par défaut de -75 dBm (Puck.js à +4 dBm, mesuré bras dégagé). L'exposant de perte n vaut 1,4. Les deux valeurs par défaut sont configurables.

#### Scenario: Première mesure
- **WHEN** le bracelet reçoit la première trame d'une balise appairée avec un RSSI égal à P1m
- **THEN** la distance estimée vaut 1,0 m

#### Scenario: Pic de RSSI isolé
- **WHEN** une seule trame arrive avec un RSSI supérieur de 20 dB à la moyenne courante
- **THEN** le RSSI lissé n'augmente que de 2 dB

#### Scenario: Deux types de balise à la même distance
- **WHEN** un Puck.js publiant -75 dBm est reçu à -75 dBm et un XIAO publiant -67 dBm est reçu à -67 dBm
- **THEN** le bracelet estime les deux balises à 1,0 m

#### Scenario: Balise sans puissance de référence
- **WHEN** une balise ne publie pas sa puissance de référence et qu'elle est reçue à -75 dBm
- **THEN** le bracelet l'estime à 1,0 m
