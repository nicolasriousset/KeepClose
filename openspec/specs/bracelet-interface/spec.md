# bracelet-interface Specification

## Purpose
Définit comment le bracelet Bangle.js 2 s'intègre à la montre : surveillance permanente en arrière-plan, état lisible d'un coup d'œil, geste d'action accessible sans regarder l'écran, app de consultation et réglages.

## Requirements

### Requirement: Surveillance en arrière-plan
Le bracelet SHALL scanner, émettre sa trame et produire les alertes en permanence, quelle que soit l'app affichée (cadran, lanceur, autre app). Un changement d'app SHALL interrompre la surveillance moins de 5 s.

#### Scenario: Cadran affiché
- **WHEN** la montre affiche son cadran et qu'une balise appairée sort du périmètre
- **THEN** l'alerte vibrante se déclenche sans que l'utilisateur ait ouvert l'app KeepClose

### Requirement: Continuité de l'état entre apps
Le mode, les appairages, les mises en sourdine et l'état « atteinte » du mode Ti Poucet SHALL être conservés lors d'un changement d'app sur la montre. Les mesures RSSI pourront être réinitialisées.

#### Scenario: Snooze conservé
- **WHEN** une balise est en sourdine et que l'utilisateur ouvre puis ferme une autre app
- **THEN** la balise est toujours en sourdine

### Requirement: Widget d'état
Le bracelet SHALL afficher dans la barre de widgets un indicateur d'état qui reprend les couleurs de la LED du bracelet XIAO :
- bleu : aucune balise appairée ;
- vert : toutes les balises appairées sont à portée ;
- rouge : au moins une balise appairée est hors de portée ;
- vert pendant 5 s après un appairage.

L'indicateur SHALL aussi différer par sa forme, pour ne pas reposer sur la couleur seule.

#### Scenario: Canne hors de portée
- **WHEN** une balise appairée est hors de portée
- **THEN** le widget affiche l'état rouge avec un pictogramme distinct de l'état vert

### Requirement: Geste d'action
Le geste d'action SHALL reposer sur le bouton physique et MUST NOT reposer sur l'accéléromètre. Pendant une alerte vibrante ou une sonnerie N.I.C.O., le bouton SHALL déclencher l'action depuis n'importe quel écran. Hors de ces situations, il SHALL garder son rôle système, et l'action SHALL être déclenchable dans l'app KeepClose (bouton physique et grand bouton tactile).

#### Scenario: Snooze sans regarder la montre
- **WHEN** l'alerte vibre et que l'utilisateur appuie sur le bouton de la montre, depuis le cadran
- **THEN** l'alerte passe en sourdine

#### Scenario: Arrêt d'une sonnerie depuis le cadran
- **WHEN** une sonnerie N.I.C.O. est en cours et que l'utilisateur appuie sur le bouton de la montre
- **THEN** la sonnerie s'arrête

#### Scenario: Bouton hors alerte
- **WHEN** aucune alerte ni sonnerie n'est en cours et que l'utilisateur appuie sur le bouton depuis le cadran
- **THEN** KeepClose ne déclenche aucune action et le bouton garde son comportement système

#### Scenario: Pas d'action déclenchée par le vibreur
- **WHEN** la montre vibre (alerte ou confirmation) sans appui sur le bouton
- **THEN** aucune action n'est exécutée

### Requirement: Confirmation de l'action
Un appui SHALL déclencher au plus une action. Chaque déclenchement SHALL être confirmé par une vibration brève (environ 50 ms).

#### Scenario: Appui dans l'app
- **WHEN** l'utilisateur appuie sur le bouton physique alors que l'app KeepClose est ouverte
- **THEN** une seule action est exécutée et la montre vibre brièvement

### Requirement: App de consultation
L'app plein écran KeepClose SHALL afficher :
- le mode actif ;
- une ligne par balise détectée : les appairées d'abord, par distance croissante (non vivantes en dernier), puis les non appairées ;
- sur chaque ligne : identifiant (4 derniers chiffres hexadécimaux de l'adresse), distance, signal lissé en dBm, états sourdine / atteinte / en sonnerie ;
- le niveau de batterie de la montre.

Les textes SHALL utiliser une police de grande taille.

#### Scenario: Consultation des balises
- **WHEN** l'utilisateur ouvre l'app avec deux balises appairées, l'une à 0,3 m et l'autre jamais mesurée
- **THEN** la balise à 0,3 m apparaît en premier avec son identifiant, sa distance et son signal, et l'autre apparaît avec son identifiant et la mention « hors portée »

#### Scenario: Balise non appairée à proximité
- **WHEN** une balise KeepClose non appairée est reçue pendant que l'app est ouverte
- **THEN** elle apparaît sur sa propre ligne, après les balises appairées, avec son identifiant, sa distance estimée et son signal

#### Scenario: Balise non appairée sans effet sur la surveillance
- **WHEN** une balise non appairée est reçue, proche ou lointaine
- **THEN** elle ne déclenche aucune alerte et n'est jamais choisie pour une sonnerie

### Requirement: Affichage de la distance
Chaque ligne de balise SHALL être colorée selon son état : vert pour une balise appairée à portée, rouge pour une balise appairée hors de portée, bleu pour une balise non appairée. Pour une balise reçue, la ligne SHALL donner sa distance estimée. Pour une balise appairée qui n'est plus reçue, elle SHALL donner en rouge sa dernière distance estimée et le temps écoulé depuis sa dernière trame. Une balise appairée jamais mesurée SHALL être affichée « hors portée ».

#### Scenario: Balise hors du périmètre mais reçue
- **WHEN** le périmètre vaut 5 m et qu'une balise appairée reçue est estimée à 7 m
- **THEN** sa ligne est rouge et donne la distance « 7.0m »

#### Scenario: Balise perdue
- **WHEN** une balise appairée estimée à 6,2 m n'est plus reçue depuis 12 s
- **THEN** sa ligne, en rouge, donne sa dernière distance et l'ancienneté, par exemple « ~6.2m 12s »

#### Scenario: Trois états, trois couleurs
- **WHEN** l'app affiche une balise appairée à portée, une balise appairée hors de portée et une balise non appairée
- **THEN** leurs lignes sont respectivement verte, rouge et bleue

### Requirement: Réglages
Le bracelet SHALL proposer des réglages accessibles depuis le menu Réglages de la montre et depuis l'app :
- choix du mode (N.I.C.O. / Ti Poucet) ;
- choix du périmètre N.I.C.O. (0,5 / 1 / 2 / 5 / 10 / 20 m) ;
- « Nouveau trajet » (mode Ti Poucet) ;
- « Oublier les balises » ;
- activation ou désactivation de KeepClose.

Désactivé, le bracelet SHALL cesser de scanner, d'émettre sa trame KeepClose et d'alerter.

#### Scenario: Désactivation
- **WHEN** l'utilisateur désactive KeepClose dans les réglages
- **THEN** le bracelet n'émet plus de trame KC et ne vibre plus pour les balises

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
