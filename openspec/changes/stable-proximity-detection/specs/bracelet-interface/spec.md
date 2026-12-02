# Spec Delta

<!-- Ce delta part du texte laissé par le change `tag-commands-by-connection`, qui doit être archivé avant celui-ci. -->

## MODIFIED Requirements

### Requirement: Surveillance en arrière-plan
Le bracelet SHALL scanner et produire les alertes en permanence, quelle que soit l'app affichée (cadran, lanceur, autre app). Un changement d'app SHALL interrompre la surveillance moins de 5 s. Après un changement d'app, une balise qui n'est plus reçue du tout SHALL de nouveau déclencher l'alerte au plus 10 s après la reprise. Une sonnerie en cours pourra être interrompue par un changement d'app.

#### Scenario: Cadran affiché
- **WHEN** la montre affiche son cadran et qu'une balise appairée sort du périmètre
- **THEN** l'alerte vibrante se déclenche sans que l'utilisateur ait ouvert l'app KeepClose

#### Scenario: Changement d'app, balise à portée
- **WHEN** l'utilisateur change d'app alors que la balise appairée est dans le périmètre
- **THEN** la montre ne vibre pas à la reprise de la surveillance

#### Scenario: Changement d'app pendant une alerte de perte
- **WHEN** l'utilisateur change d'app alors que la balise appairée n'est plus reçue et que l'alerte vibre
- **THEN** l'alerte reprend au plus 10 s après le changement d'app
