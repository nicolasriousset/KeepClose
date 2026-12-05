# Spec Delta

## ADDED Requirements

### Requirement: Retour au cadran depuis l'app
L'app plein écran KeepClose SHALL afficher une flèche de retour en haut à gauche de l'écran. Toucher cette flèche SHALL fermer l'app et ramener au cadran. Dans l'app, un appui court sur le bouton physique SHALL continuer de déclencher l'action, et non le retour.

#### Scenario: Sortie par la flèche
- **WHEN** l'utilisateur touche la flèche de retour dans l'app KeepClose
- **THEN** la montre affiche son cadran et la surveillance continue en arrière-plan

#### Scenario: Le bouton ne ferme pas l'app
- **WHEN** l'utilisateur appuie brièvement sur le bouton physique dans l'app KeepClose
- **THEN** l'action est exécutée et l'app reste affichée

### Requirement: Vue de diagnostic
Les réglages SHALL proposer une entrée « Diagnostic », désactivée par défaut et mémorisée. Activée, l'app SHALL remplacer la liste normale par une vue de diagnostic : signal brut et lissé de chaque balise appairée, balises vues mais non appairées avec leur signal, nombre de trames reçues et ancienneté de la dernière, état de la liaison, et journal des dernières connexions. Aucun geste de glissement ne SHALL activer cette vue.

#### Scenario: Activation depuis les réglages
- **WHEN** l'utilisateur active « Diagnostic » dans les réglages puis revient à l'app
- **THEN** l'app affiche la vue de diagnostic

#### Scenario: Réglage mémorisé
- **WHEN** « Diagnostic » est activé et que l'utilisateur ferme puis rouvre l'app, ou redémarre la montre
- **THEN** l'app affiche toujours la vue de diagnostic

#### Scenario: Glissement sans effet
- **WHEN** l'utilisateur glisse le doigt sur l'écran de l'app
- **THEN** la vue affichée ne change pas
