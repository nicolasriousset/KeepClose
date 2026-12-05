# Spec Delta

## MODIFIED Requirements

### Requirement: App de consultation
L'app plein écran KeepClose SHALL afficher :
- le mode actif ;
- une ligne par balise détectée : d'abord les balises appairées, triées par distance croissante (les balises non vivantes en dernier), puis les balises reçues mais non appairées, la plus proche d'abord ;
- sur chaque ligne, un identifiant de la balise (les 4 derniers chiffres hexadécimaux de son adresse), sa distance (voir « Affichage de la distance »), son signal lissé en dBm, et ses états sourdine / atteinte / en sonnerie ;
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
