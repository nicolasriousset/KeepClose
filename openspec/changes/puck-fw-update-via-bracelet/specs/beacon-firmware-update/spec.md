# Spec Delta

## Purpose

Permet de mettre à jour le firmware d'une balise Puck.js sans ordinateur : la montre transporte la dernière version du firmware balise et la transfère à une balise posée à son contact, de façon sûre et avec des retours compréhensibles par l'utilisateur et son accompagnant.

## ADDED Requirements

### Requirement: Firmware balise livré avec l'app montre
L'app montre SHALL embarquer un firmware balise complet, avec son numéro de version (entier de 1 à 255), sa taille et une somme de contrôle. Installer ou mettre à jour l'app montre SHALL suffire pour disposer de la nouvelle version du firmware balise, sans autre manipulation.

#### Scenario: Nouvelle version publiée
- **WHEN** l'app montre est mise à jour avec un firmware balise de version 3
- **THEN** la montre connaît la version 3 comme version embarquée, sans autre action de l'utilisateur

### Requirement: Déclenchement au contact
La montre SHALL lancer une mise à jour quand une balise reste au contact (RSSI ≥ seuil d'appairage) pendant le délai d'appairage et que la version qu'elle publie est inférieure à la version embarquée. Ce déclenchement s'applique à une balise qu'on appaire comme à une balise déjà appairée qu'on repose contre la montre.

#### Scenario: Premier appairage d'une balise ancienne
- **WHEN** une balise neuve publiant la version 1 est tenue 3 s contre une montre qui embarque la version 2
- **THEN** la balise est appairée, puis sa mise à jour démarre

#### Scenario: Réappairage volontaire
- **WHEN** une balise déjà appairée publiant la version 1 est reposée 3 s contre la montre qui embarque la version 2
- **THEN** sa mise à jour démarre

#### Scenario: Balise à jour
- **WHEN** une balise publiant la même version que la version embarquée est tenue contre la montre
- **THEN** aucune mise à jour n'a lieu

### Requirement: Pas de mise à jour hors contact ni de retour en arrière
La montre SHALL ne jamais lancer de mise à jour en dehors du contact décrit ci-dessus, et ne jamais installer une version inférieure ou égale à celle que publie la balise. Une seule mise à jour à la fois SHALL être en cours.

#### Scenario: Balise plus récente que la montre
- **WHEN** une balise publiant la version 4 est tenue contre une montre qui embarque la version 3
- **THEN** aucune mise à jour n'a lieu

#### Scenario: Balise ancienne à distance
- **WHEN** une balise appairée publiant une version ancienne reste à 2 m de la montre
- **THEN** aucune mise à jour n'a lieu

### Requirement: Transfert avec contrôle d'intégrité
La balise SHALL recevoir le nouveau firmware dans un emplacement temporaire et vérifier sa taille et sa somme de contrôle. Elle SHALL ne remplacer le firmware en service qu'après cette vérification, puis redémarrer sur la nouvelle version. Le bracelet propriétaire mémorisé par la balise SHALL être conservé.

#### Scenario: Mise à jour réussie
- **WHEN** le transfert se termine et que la somme de contrôle est correcte
- **THEN** la balise redémarre, publie la nouvelle version et reste appairée au même bracelet

#### Scenario: Données corrompues
- **WHEN** la somme de contrôle du firmware reçu ne correspond pas
- **THEN** la balise conserve son firmware précédent, efface le fichier temporaire et signale l'échec

### Requirement: Interruption du transfert
Si la balise ne reçoit plus de données pendant 15 s au cours d'un transfert (connexion perdue, montre éloignée), elle SHALL abandonner la mise à jour, signaler l'échec, effacer le fichier temporaire et redémarrer sur son firmware précédent. Si la montre perd la connexion ou dépasse 120 s, elle SHALL considérer la mise à jour comme échouée.

#### Scenario: Montre éloignée pendant le transfert
- **WHEN** la connexion est perdue à mi-transfert
- **THEN** au plus 15 s plus tard, la balise signale l'échec puis reprend son fonctionnement normal avec son ancien firmware

### Requirement: Signaux de la balise pendant la mise à jour
Pendant le transfert, la balise SHALL faire clignoter sa LED bleue rapidement (au moins 2 fois par seconde) à la place des flashs d'état. En fin de mise à jour, elle SHALL allumer la LED verte pendant 3 s en cas de succès, ou la LED rouge pendant 3 s en cas d'échec. Ces signaux SHALL fonctionner même si le firmware en service sur la balise ne connaît pas la mise à jour.

#### Scenario: Accompagnant observant la balise
- **WHEN** une mise à jour est en cours puis réussit
- **THEN** la balise clignote en bleu rapide, puis reste verte 3 s

#### Scenario: Première mise à jour d'une balise ancienne
- **WHEN** une balise dont le firmware publie la version 0 est mise à jour
- **THEN** elle affiche les mêmes signaux bleu, puis vert ou rouge

### Requirement: Retours sur la montre
La montre SHALL émettre une vibration distincte au début de la mise à jour (2 vibrations courtes), au succès (3 vibrations courtes) et à l'échec (1 vibration longue d'environ 1 s). L'app KeepClose SHALL afficher la balise concernée comme « en mise à jour », avec la progression en pourcentage.

#### Scenario: Utilisateur malvoyant
- **WHEN** l'utilisateur pose sa balise contre la montre et que la mise à jour réussit
- **THEN** il ressent 2 vibrations courtes au début et 3 vibrations courtes à la fin

### Requirement: Surveillance maintenue pendant la mise à jour
Pendant une mise à jour, la montre SHALL continuer à surveiller les autres balises appairées. La balise en cours de mise à jour SHALL redevenir surveillée normalement dès qu'elle émet de nouveau, ou au plus tard 30 s après la fin de la mise à jour.

#### Scenario: Deux balises appairées
- **WHEN** la balise A est en cours de mise à jour et que la balise B sort du périmètre
- **THEN** la montre déclenche l'alerte pour la balise B
