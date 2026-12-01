# Spec Delta

## MODIFIED Requirements

### Requirement: Déclenchement de la sonnerie depuis le bracelet
Quand l'action utilisateur demande une sonnerie (mode N.I.C.O.), le bracelet SHALL choisir la balise appairée la plus proche parmi les balises vivantes, ou à défaut une balise appairée connue. Il SHALL se connecter à cette balise et lui commander de sonner. Sans balise appairée, ou si la connexion n'aboutit pas en 8 s, aucune balise ne sonne et le bracelet SHALL le signaler à l'utilisateur.

#### Scenario: Retrouver la canne posée
- **WHEN** l'utilisateur déclenche l'action sans alerte en cours, avec une balise appairée vivante
- **THEN** cette balise commence à sonner en moins de 5 s

#### Scenario: Aucune balise appairée
- **WHEN** l'utilisateur déclenche l'action alors qu'aucune balise n'est appairée
- **THEN** aucune balise ne sonne et le bracelet émet un retour indiquant l'échec (vibration longue unique)

#### Scenario: Balise injoignable
- **WHEN** l'utilisateur déclenche l'action et que la balise choisie est hors de portée radio
- **THEN** au plus 8 s plus tard, le bracelet émet le retour d'échec (vibration longue unique)

### Requirement: Durée maximale de sonnerie
En mode N.I.C.O., une sonnerie demandée par le bracelet SHALL s'arrêter automatiquement 10 s après que la balise a commencé à sonner : le bracelet commande l'arrêt et ferme la connexion. L'action utilisateur pendant la sonnerie SHALL l'arrêter de la même façon.

#### Scenario: Arrêt automatique
- **WHEN** la balise sonne depuis 10 s
- **THEN** la balise cesse de sonner en moins de 1 s

#### Scenario: Annulation par l'utilisateur
- **WHEN** l'utilisateur déclenche l'action pendant une sonnerie
- **THEN** la balise se tait en moins de 1 s

### Requirement: Sonnerie sur la balise
Une balise SHALL sonner à réception d'une commande « sonner » portant l'identifiant de son bracelet propriétaire, pendant la durée demandée (30 s au plus par commande, renouvelable). Elle SHALL cesser de sonner à la commande d'arrêt, à l'expiration de la durée ou à la fin de la connexion. Le motif SHALL être un « bip-bip » d'une période de 1 s : 100 ms de son, 100 ms de silence, 100 ms de son, 700 ms de silence.

#### Scenario: Balise désignée
- **WHEN** la balise reçoit de son bracelet propriétaire la commande de sonner 10 s
- **THEN** elle émet le motif bip-bip en moins de 1 s

#### Scenario: Ordre venant d'un autre bracelet
- **WHEN** une balise reçoit une commande « sonner » portant un identifiant qui n'est pas celui de son propriétaire
- **THEN** la balise ne sonne pas

#### Scenario: Bracelet hors de portée
- **WHEN** la connexion avec le bracelet est perdue pendant une sonnerie
- **THEN** la balise cesse de sonner dès qu'elle constate la perte, et au plus tard à l'expiration de la durée demandée

### Requirement: Acquittement sur la balise
Un appui sur le bouton de la balise pendant qu'elle sonne SHALL la faire taire jusqu'à la fin de la connexion en cours, même si le bracelet renouvelle la commande. Une sonnerie demandée par une nouvelle connexion SHALL à nouveau la faire sonner.

#### Scenario: Balise retrouvée et acquittée
- **WHEN** l'utilisateur appuie sur le bouton de la balise qui sonne
- **THEN** la balise se tait, même si le bracelet renouvelle la commande de sonner

#### Scenario: Nouvelle demande après acquittement
- **WHEN** le bracelet a fermé la connexion puis se reconnecte et commande de sonner
- **THEN** la balise sonne à nouveau
