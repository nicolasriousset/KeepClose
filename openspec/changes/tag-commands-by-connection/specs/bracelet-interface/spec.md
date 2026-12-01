# Spec Delta

## MODIFIED Requirements

### Requirement: Surveillance en arrière-plan
Le bracelet SHALL scanner et produire les alertes en permanence, quelle que soit l'app affichée (cadran, lanceur, autre app). Un changement d'app SHALL interrompre la surveillance moins de 5 s. Une sonnerie en cours pourra être interrompue par un changement d'app.

#### Scenario: Cadran affiché
- **WHEN** la montre affiche son cadran et qu'une balise appairée sort du périmètre
- **THEN** l'alerte vibrante se déclenche sans que l'utilisateur ait ouvert l'app KeepClose

### Requirement: Réglages
Le bracelet SHALL proposer des réglages accessibles depuis le menu Réglages de la montre et depuis l'app :
- choix du mode (N.I.C.O. / Ti Poucet) ;
- choix du périmètre N.I.C.O. (0,5 / 1 / 2 / 5 / 10 / 20 m) ;
- « Nouveau trajet » (mode Ti Poucet) ;
- « Oublier les balises » ;
- activation ou désactivation de KeepClose.

Désactivé, le bracelet SHALL cesser de scanner, de se connecter aux balises et d'alerter.

#### Scenario: Désactivation
- **WHEN** l'utilisateur désactive KeepClose dans les réglages pendant une sonnerie
- **THEN** la connexion à la balise est fermée, la balise se tait, et le bracelet ne vibre plus pour les balises
