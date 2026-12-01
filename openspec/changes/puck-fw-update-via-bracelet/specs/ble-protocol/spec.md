# Spec Delta

## MODIFIED Requirements

### Requirement: Trame d'advertising de la balise
La balise SHALL émettre en continu, toutes les 500 ms au plus, une trame dont le champ *manufacturer data* (company ID 0xFFFF) commence par l'octet `0x4B 0x43` (« KC »), suivi du type d'appareil `0x02` (balise). Viennent ensuite l'identifiant du bracelet propriétaire (2 octets petit-boutiste, 0x0000 si non appairée) et la version du firmware (1 octet). Une trame sans octet de version SHALL être lue comme version 0.

#### Scenario: Balise non appairée
- **WHEN** une balise neuve est alimentée
- **THEN** elle émet une trame KC de type 0x02 dont le champ « bracelet propriétaire » vaut 0x0000

#### Scenario: Balise appairée
- **WHEN** une balise est appairée au bracelet d'identifiant 0x1A2B
- **THEN** sa trame contient les octets `0x2B 0x1A` dans le champ « bracelet propriétaire »

#### Scenario: Version publiée
- **WHEN** une balise exécute le firmware de version 3
- **THEN** le dernier octet de sa trame vaut `0x03`

#### Scenario: Balise d'avant ce changement
- **WHEN** le bracelet reçoit une trame balise de 5 octets, sans octet de version
- **THEN** il traite la balise normalement et considère sa version comme 0

### Requirement: Échange sans connexion
Les commandes d'alerte et de sonnerie SHALL être transmises uniquement par advertising. Aucune connexion BLE entre bracelet et balise ne SHALL être nécessaire au fonctionnement. Une connexion ponctuelle du bracelet vers une balise est admise uniquement pour la mise à jour du firmware de cette balise. Le service GATT « ring » du firmware XIAO n'est pas repris, et l'identification par nom BLE est abandonnée.

#### Scenario: Bracelet connecté à un téléphone
- **WHEN** la Bangle.js 2 est connectée à un téléphone (Gadgetbridge ou App Loader)
- **THEN** les balises continuent de recevoir l'état d'alerte et de sonnerie du bracelet

#### Scenario: Aucune connexion hors mise à jour
- **WHEN** aucune mise à jour de firmware n'est en cours
- **THEN** le bracelet n'établit aucune connexion BLE vers une balise
