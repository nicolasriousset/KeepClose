# Proposal

## Why

Pendant les essais de portée du 2026-12-05, l'écran principal de l'app s'est révélé difficile à lire. Il n'affiche que la distance des balises appairées, sans dire de quelle balise il s'agit ni quel est son signal. Les balises non appairées n'y figurent pas : pour comparer un XIAO de test au Puck, il fallait passer par la vue de diagnostic et lire de petits caractères.

## What Changes

- **Une ligne par balise détectée**, appairée ou non, sur l'écran principal de l'app.
- **Trois informations par ligne** :
  - un identifiant de la balise (les 4 derniers chiffres de son adresse, par exemple `2a:8c`) ;
  - sa distance estimée ;
  - son signal (RSSI lissé, en dBm).
- **Un code couleur** :
  - vert : appairée, à portée ;
  - rouge : appairée, hors de portée ;
  - bleu : non appairée.
- **Mesure des balises non appairées** : le bracelet estime désormais aussi la distance des balises qu'il reçoit sans les avoir appairées. Cette mesure sert uniquement à l'affichage : elle ne déclenche ni alerte ni sonnerie.
- Les états déjà affichés (en sonnerie, connexion en cours, sourdine, atteinte) restent en fin de ligne. Une balise appairée qui n'est plus reçue garde son affichage actuel : dernière distance et temps écoulé, en rouge.
- La vue de diagnostic liste les mêmes balises, avec le signal brut et lissé ; ses petites lignes « non appairée » deviennent inutiles et disparaissent.

Hors périmètre : l'estimation de distance elle-même et sa calibration, qui ne changent pas.

## Capabilities

### New Capabilities
<!-- aucune -->

### Modified Capabilities
- `bracelet-interface` :
  - « App de consultation » : une ligne par balise détectée, appairée ou non, avec identifiant, distance et signal ;
  - « Affichage de la distance » : code couleur à trois états, ligne complète.

## Impact

- **Code** :
  - `firmware/common/kccommon.js` : mesure de toutes les balises reçues, nouvelle liste pour l'affichage ;
  - `firmware/bangle/keepclose/keepclose.app.js` : dessin des lignes, couleurs adaptées au thème de la montre ;
  - `keepclose.boot.js` : accès à la nouvelle liste.
- **Outils** : tests Node et `emulate-bangle.js` (captures d'écran).
- **Documentation** : `firmware/bangle/README.md`.
- **Autres changes ouverts** : `app-back-and-diagnostic-menu` ajoute l'exigence « Vue de diagnostic », que ce change ne contredit pas. Aucun autre change ne modifie ces deux exigences.
