# Tasks

## 1. Firmware balise

- [x] 1.1 Dans `kc-tag.js`, faire suivre le piézo par les trois LEDs (allumées pendant un bip, éteintes pendant un silence et à l'arrêt), pour les deux cartes ; relancer `build.js` et vérifier dans `emulate-puck.js`, en configuration Puck.js puis XIAO : LEDs allumées puis éteintes pendant la sonnerie, éteintes après l'arrêt, après la fin de connexion, après l'expiration et après un acquittement, et aucune LED au repos
- [x] 1.2 Compléter le scénario « Balise au repos » de l'exigence « LEDs d'état à la demande » dans les changes `tag-commands-by-connection` et `puck-fw-update-via-bracelet` (ni appui, ni appairage, ni sonnerie) ; mettre à jour `firmware/puck/README.md` et `firmware/xiao/README.md` ; vérifier avec `openspec validate --all --strict`

## 2. Validation sur le matériel

- [x] 2.1 Sur le XIAO puis sur le Puck.js réinstallés : demander une sonnerie depuis la montre et vérifier le clignotement blanc au rythme des bips, puis son arrêt ; avec les deux balises à portée, vérifier que seule la plus proche clignote
