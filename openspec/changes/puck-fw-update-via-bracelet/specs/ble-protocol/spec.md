# Spec Delta

<!-- Ce delta s'applique aux exigences telles que les laissent les changes `tag-commands-by-connection`
     puis `xiao-tag-port`, qui doivent être archivés avant celui-ci. -->

## MODIFIED Requirements

### Requirement: Trame d'advertising de la balise
La balise SHALL émettre en continu, toutes les 500 ms au plus, une trame connectable dont le champ *manufacturer data* (company ID 0xFFFF) commence par l'octet `0x4B 0x43` (« KC »), suivi du type d'appareil `0x02` (balise). Viennent ensuite l'identifiant du bracelet propriétaire (2 octets petit-boutiste, 0x0000 si non appairée), la puissance de référence de la balise à 1 m (1 octet signé, en dBm), puis la version du firmware (1 octet). Une trame plus courte SHALL être acceptée : sans octet de version, la version vaut 0. La balise SHALL continuer d'émettre pendant qu'un bracelet lui est connecté.

#### Scenario: Balise non appairée
- **WHEN** une balise neuve est alimentée
- **THEN** elle émet une trame KC de type 0x02 dont le champ « bracelet propriétaire » vaut 0x0000

#### Scenario: Balise appairée
- **WHEN** une balise est appairée au bracelet d'identifiant 0x1A2B
- **THEN** sa trame contient les octets `0x2B 0x1A` dans le champ « bracelet propriétaire »

#### Scenario: Pendant une sonnerie
- **WHEN** le bracelet est connecté à la balise pour la faire sonner
- **THEN** le bracelet continue de recevoir la trame de cette balise et d'estimer sa distance

#### Scenario: Version publiée
- **WHEN** une balise exécute le firmware de version 3
- **THEN** le septième octet de sa trame, après la puissance de référence, vaut `0x03`

#### Scenario: Balise d'avant ce changement
- **WHEN** le bracelet reçoit une trame balise de 5 ou 6 octets, sans octet de version
- **THEN** il traite la balise normalement et considère sa version comme 0

#### Scenario: Puissance de référence publiée
- **WHEN** une balise XIAO dont la puissance de référence vaut -67 dBm émet sa trame
- **THEN** le sixième octet de la trame vaut `0xBD` (-67 en octet signé)

### Requirement: Commandes par connexion
Le bracelet SHALL transmettre ses commandes à une balise par une connexion BLE qu'il ouvre vers elle, et uniquement ainsi. Le bracelet SHALL n'entretenir qu'une connexion vers une balise à la fois, et la fermer dès qu'elle ne sert plus. Les commandes sont :
- appairer (identifiant du bracelet) ;
- sonner (identifiant du bracelet, durée en secondes) ;
- arrêter la sonnerie.

Cette même connexion unique sert aussi au transfert d'une mise à jour du firmware de la balise.

#### Scenario: Aucune commande en attente
- **WHEN** aucune sonnerie, aucun appairage ni aucune mise à jour n'est en cours
- **THEN** le bracelet n'a aucune connexion ouverte vers une balise

#### Scenario: Bracelet connecté à un téléphone
- **WHEN** la Bangle.js 2 est connectée à un téléphone (Gadgetbridge ou App Loader)
- **THEN** le bracelet peut toujours se connecter à une balise pour lui transmettre une commande

#### Scenario: Mise à jour pendant une sonnerie
- **WHEN** une mise à jour doit démarrer alors qu'une autre balise sonne
- **THEN** le bracelet arrête d'abord la sonnerie et ferme sa connexion, puis ouvre celle de la mise à jour
