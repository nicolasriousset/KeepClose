# Spec Delta

## MODIFIED Requirements

### Requirement: Appairage par contact côté bracelet
Quand le RSSI brut d'une balise non appairée reste supérieur ou égal au seuil d'appairage (configurable) pendant au moins 3 s sans interruption, le bracelet SHALL se connecter à cette balise et lui envoyer la commande d'appairage. La balise n'est appairée au bracelet qu'une fois la commande acceptée par la balise. Si le RSSI repasse sous le seuil avant 3 s, ou si la balise refuse ou reste injoignable, le délai SHALL repartir de zéro.

#### Scenario: Contact maintenu 3 s
- **WHEN** l'utilisateur colle une balise non appairée contre la montre pendant 3 s
- **THEN** la balise est appairée au bracelet en moins de 5 s supplémentaires

#### Scenario: Contact rompu trop tôt
- **WHEN** la balise est éloignée après 2 s de contact
- **THEN** la balise n'est pas appairée, et un nouveau contact doit à nouveau durer 3 s

#### Scenario: Balise qui n'accepte pas
- **WHEN** la connexion échoue ou que la balise refuse la commande d'appairage
- **THEN** la balise n'est pas appairée, le bracelet n'émet pas la confirmation d'appairage, et il réessaie si le contact se poursuit 3 s de plus

### Requirement: Appairage par contact côté balise
La balise SHALL adopter comme bracelet propriétaire le bracelet qui lui envoie la commande d'appairage, à condition qu'elle mesure elle-même, sur cette connexion, un signal supérieur ou égal à son seuil de contact. Elle SHALL sinon refuser la commande. Elle SHALL ensuite publier l'identifiant du nouveau propriétaire dans sa trame. Un appairage accepté avec un autre bracelet SHALL remplacer le propriétaire.

#### Scenario: Changement de propriétaire
- **WHEN** une balise appairée au bracelet A est collée contre le bracelet B
- **THEN** la balise publie l'identifiant du bracelet B

#### Scenario: Tentative à distance
- **WHEN** un bracelet situé à plusieurs mètres envoie la commande d'appairage à la balise
- **THEN** la balise refuse et conserve son propriétaire
