# Spec Delta

<!-- Les exigences « Autonomie de la balise » et « Niveau de pile consultable » partent du texte laissé par le
     change `tag-commands-by-connection`, qui doit être archivé avant celui-ci. -->

## ADDED Requirements

### Requirement: Matériels de balise pris en charge
Le firmware balise SHALL fonctionner sur le Puck.js et sur le XIAO nRF52840, avec le même comportement vu de l'utilisateur et du bracelet. Il SHALL reconnaître la carte au démarrage et adapter seul ce qui diffère : puissance d'émission (maximum de la carte), puissance de référence publiée, broches du piézo et du bouton, sens d'allumage des LEDs, mesure du niveau d'énergie.

#### Scenario: Même firmware sur les deux cartes
- **WHEN** le même fichier de firmware est installé sur un Puck.js et sur un XIAO nRF52840
- **THEN** chacune des deux balises émet sa trame, s'appaire au contact, sonne sur commande et flashe son état à l'appui du bouton

#### Scenario: Balises mélangées
- **WHEN** un bracelet est appairé à un Puck.js et à un XIAO
- **THEN** il surveille les deux et affiche pour chacune une distance cohérente avec sa distance réelle

## MODIFIED Requirements

### Requirement: Buzzer piézo externe
La balise SHALL produire la sonnerie au moyen d'un buzzer piézo externe raccordé à des broches documentées pour chaque carte. La fréquence SHALL se situer dans la plage de résonance du piézo, autour de 4 kHz. Hors sonnerie, le buzzer SHALL être silencieux et ses broches au repos.

#### Scenario: Hors sonnerie
- **WHEN** la balise n'est pas désignée à sonner
- **THEN** le buzzer n'émet aucun son

### Requirement: Bouton de la balise
Le bouton de la balise (bouton intégré du Puck.js, bouton externe du XIAO) SHALL être traité avec un anti-rebond d'environ 50 ms. Un appui pendant une sonnerie SHALL l'acquitter. Hors sonnerie, un appui SHALL déclencher un flash de l'état courant, pour permettre une vérification à la demande.

#### Scenario: Vérification de l'état
- **WHEN** l'utilisateur appuie sur le bouton d'une balise silencieuse
- **THEN** la balise flashe immédiatement la couleur de son état

### Requirement: Autonomie de la balise
La balise SHALL ne jamais scanner et ne faire aucun flash périodique. Hors connexion et hors sonnerie, sa consommation moyenne SHALL rester compatible avec plusieurs mois d'autonomie sur CR2032 pour un Puck.js (objectif : 60 µA au plus), et avec au moins deux semaines sur une batterie de 250 mAh pour un XIAO (objectif : 700 µA au plus). Ces objectifs sont à confirmer par la mesure.

#### Scenario: Latence de sonnerie
- **WHEN** le bracelet, à portée, se connecte à la balise pour la faire sonner
- **THEN** la balise commence à sonner en moins de 5 s après l'action de l'utilisateur

#### Scenario: Consommation au repos
- **WHEN** un Puck.js est appairé, sans connexion ni sonnerie, pendant 10 min
- **THEN** sa consommation moyenne mesurée est inférieure ou égale à 60 µA

#### Scenario: Consommation au repos d'un XIAO
- **WHEN** un XIAO sur batterie, débranché de l'USB, est appairé, sans connexion ni sonnerie, pendant 10 min
- **THEN** sa consommation moyenne mesurée est inférieure ou égale à 700 µA

### Requirement: Niveau de pile consultable
La balise SHALL exposer son niveau de pile ou de batterie en pourcentage sur la console Espruino. Sur un XIAO, ce niveau SHALL être calculé à partir de la tension de la batterie. Quand le niveau est sous 15 %, la balise SHALL ajouter un double flash rouge au flash d'état demandé par le bouton.

#### Scenario: Pile faible
- **WHEN** l'utilisateur appuie sur le bouton d'une balise silencieuse dont la pile est sous 15 %
- **THEN** le flash d'état est suivi d'un double flash rouge

#### Scenario: Batterie d'un XIAO
- **WHEN** la batterie d'un XIAO est à 3,7 V
- **THEN** la console indique un niveau d'environ 50 %
