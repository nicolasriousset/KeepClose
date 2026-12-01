# Spec Delta

## ADDED Requirements

### Requirement: Commandes par connexion
Le bracelet SHALL transmettre ses commandes à une balise par une connexion BLE qu'il ouvre vers elle, et uniquement ainsi. Le bracelet SHALL n'entretenir qu'une connexion vers une balise à la fois, et la fermer dès qu'elle ne sert plus. Les commandes sont :
- appairer (identifiant du bracelet) ;
- sonner (identifiant du bracelet, durée en secondes) ;
- arrêter la sonnerie.

#### Scenario: Aucune commande en attente
- **WHEN** aucune sonnerie ni appairage n'est en cours
- **THEN** le bracelet n'a aucune connexion ouverte vers une balise

#### Scenario: Bracelet connecté à un téléphone
- **WHEN** la Bangle.js 2 est connectée à un téléphone (Gadgetbridge ou App Loader)
- **THEN** le bracelet peut toujours se connecter à une balise pour lui transmettre une commande

### Requirement: Balise sans écoute radio
La balise SHALL ne jamais scanner. Elle ne reçoit d'information du bracelet que par les commandes d'une connexion.

#### Scenario: Balise au repos
- **WHEN** aucune connexion n'est ouverte vers la balise
- **THEN** sa seule activité radio est l'émission de sa trame

## MODIFIED Requirements

### Requirement: Trame d'advertising de la balise
La balise SHALL émettre en continu, toutes les 500 ms au plus, une trame connectable dont le champ *manufacturer data* (company ID 0xFFFF) commence par l'octet `0x4B 0x43` (« KC »), suivi du type d'appareil `0x02` (balise). Viennent ensuite, sur 2 octets en petit-boutiste, l'identifiant du bracelet propriétaire, ou 0x0000 si la balise n'est pas appairée. La balise SHALL continuer d'émettre cette trame pendant qu'un bracelet lui est connecté.

#### Scenario: Balise non appairée
- **WHEN** une balise neuve est alimentée
- **THEN** elle émet une trame KC de type 0x02 dont le champ « bracelet propriétaire » vaut 0x0000

#### Scenario: Balise appairée
- **WHEN** une balise est appairée au bracelet d'identifiant 0x1A2B
- **THEN** sa trame contient les octets `0x2B 0x1A` dans le champ « bracelet propriétaire »

#### Scenario: Pendant une sonnerie
- **WHEN** le bracelet est connecté à la balise pour la faire sonner
- **THEN** le bracelet continue de recevoir la trame de cette balise et d'estimer sa distance

### Requirement: Reconnaissance par trame et non par nom
Le bracelet SHALL reconnaître une balise KeepClose uniquement par le préfixe *manufacturer data* `0xFFFF` + `KC` + type `0x02`. Il SHALL ignorer les trames dont le préfixe ou le type ne correspond pas.

#### Scenario: Appareil BLE étranger
- **WHEN** le bracelet reçoit une trame d'un appareil qui n'est pas une balise KeepClose
- **THEN** cet appareil n'apparaît pas dans la liste des balises et n'influence aucune alerte

## REMOVED Requirements

### Requirement: Trame d'advertising du bracelet
**Reason**: la balise n'écoute plus la radio ; plus aucun appareil ne lit la trame du bracelet.
**Migration**: l'ordre de sonnerie passe par la commande « sonner » d'une connexion. L'état « balise en alerte » n'est plus transmis à la balise.

### Requirement: Échange sans connexion
**Reason**: l'écoute permanente qu'il impose à la balise épuise sa pile en une semaine environ.
**Migration**: voir « Commandes par connexion » et « Balise sans écoute radio ». Les balises et la montre doivent être mises à jour ensemble.
