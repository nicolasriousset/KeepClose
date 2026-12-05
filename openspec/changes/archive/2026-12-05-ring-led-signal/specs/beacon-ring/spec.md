# Spec Delta

## ADDED Requirements

### Requirement: Signal lumineux pendant la sonnerie
Tant qu'elle sonne, la balise SHALL faire clignoter ses trois LEDs ensemble (blanc), allumées pendant les bips et éteintes pendant les silences. Elle SHALL les éteindre dès que la sonnerie cesse, quelle qu'en soit la cause, y compris un acquittement par le bouton. Ce signal SHALL fonctionner sur une balise sans piézo.

#### Scenario: Balise qui sonne
- **WHEN** la balise sonne sur commande de son bracelet propriétaire
- **THEN** ses LEDs clignotent en blanc au rythme des bips, soit deux éclats par seconde

#### Scenario: Fin de la sonnerie
- **WHEN** la sonnerie s'arrête (commande d'arrêt, durée écoulée ou fin de connexion)
- **THEN** les LEDs sont éteintes et le restent

#### Scenario: Sonnerie acquittée
- **WHEN** l'utilisateur appuie sur le bouton de la balise qui sonne
- **THEN** le son et les LEDs s'arrêtent ensemble

#### Scenario: Vérifier quelle balise réagit
- **WHEN** deux balises appairées sont à portée et que l'utilisateur demande une sonnerie
- **THEN** seule la balise choisie par le bracelet clignote
