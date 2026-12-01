# Spec Delta

## MODIFIED Requirements

### Requirement: Alerte vibrante
En mode N.I.C.O., tant qu'au moins une balise appairée, non mise en sourdine et non en cours de mise à jour de firmware est hors de portée, le bracelet SHALL vibrer 200 ms toutes les secondes. Cette alerte SHALL fonctionner quel que soit l'écran affiché sur la montre.

#### Scenario: La canne s'éloigne
- **WHEN** la balise de la canne dépasse le seuil éloigné pendant que la montre affiche son cadran
- **THEN** la montre vibre 200 ms chaque seconde jusqu'au retour de la balise ou à sa mise en sourdine

#### Scenario: Balise muette pendant sa mise à jour
- **WHEN** une balise cesse d'émettre parce qu'elle reçoit une mise à jour de son firmware
- **THEN** la montre ne déclenche pas d'alerte pour cette balise
