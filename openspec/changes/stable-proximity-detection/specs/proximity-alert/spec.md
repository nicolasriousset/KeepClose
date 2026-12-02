# Spec Delta

## MODIFIED Requirements

### Requirement: Balise vivante
Une balise SHALL être considérée comme vivante si le bracelet a reçu une de ses trames au cours des 6 dernières secondes. Une balise appairée à portée SHALL passer hors de portée quand le bracelet n'a reçu aucune de ses trames depuis 10 s. Ce délai court depuis la dernière trame reçue ou, pour une balise pas encore reçue, depuis le démarrage de la surveillance.

#### Scenario: Balise éteinte
- **WHEN** une balise appairée à portée n'est plus reçue depuis 10 s
- **THEN** elle est considérée hors de portée

#### Scenario: Trou de réception
- **WHEN** une balise à portée n'est pas reçue pendant 8 s, puis est de nouveau reçue dans le périmètre
- **THEN** elle reste à portée pendant tout ce temps et aucune alerte ne se déclenche

#### Scenario: Démarrage de la surveillance, balise présente
- **WHEN** la surveillance démarre (redémarrage de la montre ou changement d'app) et que la balise appairée est reçue dans le périmètre moins de 10 s après
- **THEN** aucune alerte ne se déclenche

#### Scenario: Démarrage de la surveillance, balise absente
- **WHEN** la surveillance démarre et qu'aucune trame de la balise appairée n'arrive pendant 10 s
- **THEN** la balise passe hors de portée au bout de ces 10 s

### Requirement: Périmètre avec hystérésis
Une balise à portée SHALL passer hors de portée quand sa distance estimée dépasse le seuil éloigné, égal au périmètre × 1,1. Une balise hors de portée SHALL redevenir à portée seulement quand deux conditions sont réunies : le bracelet a reçu au moins 3 de ses trames au cours des 5 dernières secondes, et sa distance estimée est inférieure ou égale au seuil proche (périmètre × 0,9).

#### Scenario: Oscillation autour du seuil
- **WHEN** le périmètre vaut 0,5 m et que la distance d'une balise oscille entre 0,48 m et 0,52 m après être passée hors de portée
- **THEN** la balise reste hors de portée

#### Scenario: Retour dans le périmètre
- **WHEN** le périmètre vaut 0,5 m et que la distance d'une balise hors de portée, reçue régulièrement, descend à 0,40 m
- **THEN** la balise redevient à portée

#### Scenario: Périmètre de 5 m
- **WHEN** le périmètre vaut 5 m et qu'une balise à portée s'éloigne à 5,2 m, puis à 7 m
- **THEN** elle reste à portée à 5,2 m et passe hors de portée à 7 m

#### Scenario: Trame isolée à la limite de portée
- **WHEN** une balise hors de portée n'est reçue qu'une fois en 5 s, avec un signal qui correspond à une distance sous le seuil proche
- **THEN** la balise reste hors de portée et l'alerte continue sans interruption

#### Scenario: Retour confirmé
- **WHEN** une balise hors de portée est reçue 3 fois en 5 s avec une distance estimée sous le seuil proche
- **THEN** la balise redevient à portée

### Requirement: Levée automatique du snooze
Une balise en sourdine SHALL sortir de sourdine automatiquement dès qu'elle redevient à portée, c'est-à-dire après un retour confirmé par plusieurs trames. Elle pourra alors déclencher une nouvelle alerte si elle ressort du périmètre.

#### Scenario: Canne récupérée puis reperdue
- **WHEN** le périmètre vaut 0,5 m et qu'une balise en sourdine revient à 0,3 m puis repart à 1 m
- **THEN** l'alerte vibrante se déclenche à nouveau

#### Scenario: Trame isolée pendant une sourdine
- **WHEN** une balise en sourdine, à la limite de portée, n'est reçue qu'une fois en 5 s
- **THEN** elle reste en sourdine et aucune nouvelle alerte ne se déclenche
