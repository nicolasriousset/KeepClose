# Spec Delta

<!-- Ce delta part du texte laissé par le change `tag-commands-by-connection`, qui doit être archivé avant celui-ci. -->

## MODIFIED Requirements

### Requirement: Trame d'advertising de la balise
La balise SHALL émettre en continu, toutes les 500 ms au plus, une trame connectable dont le champ *manufacturer data* (company ID 0xFFFF) commence par `0x4B 0x43` (« KC ») et le type `0x02` (balise). Viennent ensuite l'identifiant du bracelet propriétaire (2 octets petit-boutiste, 0x0000 si non appairée), puis la puissance de référence de la balise à 1 m (1 octet signé, en dBm). Une trame sans ce dernier octet SHALL être acceptée. La balise SHALL continuer d'émettre pendant qu'un bracelet lui est connecté.

#### Scenario: Balise non appairée
- **WHEN** une balise neuve est alimentée
- **THEN** elle émet une trame KC de type 0x02 dont le champ « bracelet propriétaire » vaut 0x0000

#### Scenario: Balise appairée
- **WHEN** une balise est appairée au bracelet d'identifiant 0x1A2B
- **THEN** sa trame contient les octets `0x2B 0x1A` dans le champ « bracelet propriétaire »

#### Scenario: Pendant une sonnerie
- **WHEN** le bracelet est connecté à la balise pour la faire sonner
- **THEN** le bracelet continue de recevoir la trame de cette balise et d'estimer sa distance

#### Scenario: Puissance de référence publiée
- **WHEN** une balise XIAO dont la puissance de référence vaut -67 dBm émet sa trame
- **THEN** le sixième octet de la trame vaut `0xBD` (-67 en octet signé)

#### Scenario: Balise d'avant ce changement
- **WHEN** le bracelet reçoit une trame de balise de 5 octets, sans puissance de référence
- **THEN** il traite la balise normalement, avec la puissance de référence par défaut
