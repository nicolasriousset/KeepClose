# Spec Delta

## MODIFIED Requirements

### Requirement: Guidage vers la balise suivante
En mode Ti Poucet, le bracelet SHALL faire sonner en continu la balise appairée, vivante et non atteinte la plus proche : il reste connecté à elle et renouvelle la commande de sonner. Si la connexion échoue ou est perdue, le bracelet SHALL réessayer tant que cette balise reste la plus proche non atteinte.

#### Scenario: Départ du retour
- **WHEN** trois balises appairées sont vivantes et aucune n'est atteinte
- **THEN** la plus proche sonne

#### Scenario: Connexion perdue pendant le guidage
- **WHEN** la connexion à la balise visée est perdue alors qu'elle est toujours la plus proche non atteinte
- **THEN** le bracelet se reconnecte et la balise sonne de nouveau, sans action de l'utilisateur
