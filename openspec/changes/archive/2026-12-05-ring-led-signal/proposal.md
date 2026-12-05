# Proposal

## Why

Quand la montre fait sonner une balise, rien ne se voit sur celle-ci : seul le piézo réagit. Pendant les essais, cela pose deux problèmes. Une balise sans piézo, comme le Puck.js de test, ne donne aucun signe de la sonnerie. Et avec plusieurs balises à portée, on ne peut pas vérifier d'un coup d'œil laquelle a été choisie, alors que la montre est censée faire sonner la plus proche.

## What Changes

- **Signal lumineux pendant la sonnerie** : tant qu'une balise sonne, ses trois LEDs clignotent ensemble, en blanc, au même rythme que les bips. Elles s'éteignent dès que la sonnerie s'arrête (commande d'arrêt, durée écoulée, fin de connexion) ou qu'elle est acquittée par le bouton.
- Le blanc est choisi parce qu'il ne se confond avec aucune couleur d'état (bleu, vert, rouge) et qu'il est le plus visible.
- Au repos, rien ne change : aucune LED ne s'allume sans appui sur le bouton.

Hors périmètre : un réglage pour désactiver ce signal, et tout changement côté montre.

## Capabilities

### New Capabilities
<!-- aucune -->

### Modified Capabilities
- `beacon-ring` : nouvelle exigence « Signal lumineux pendant la sonnerie ».

## Impact

- **Code** : `firmware/puck/kc-tag.js` (les LEDs suivent le piézo), fichier généré, `firmware/tools/emulate-puck.js`.
- **Documentation** : `firmware/puck/README.md` et `firmware/xiao/README.md`.
- **Consommation** : les LEDs ne s'allument que pendant une sonnerie, 200 ms par seconde ; l'effet sur l'autonomie est négligeable.
- **Autres changes ouverts** : l'exigence « LEDs d'état à la demande », ajoutée par `tag-commands-by-connection` et reprise par `puck-fw-update-via-bracelet`, précise qu'aucune LED ne s'allume au repos. Leur scénario « Balise au repos » est complété pour exclure la sonnerie.
- **Installation** : les balises sont à réinstaller pour en bénéficier (Web IDE pour le Puck.js, USB pour le XIAO).
