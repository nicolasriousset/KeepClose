# Tasks

## 1. Logique partagée `kccommon`

- [x] 1.1 Ajouter les constantes `LOST_MS`, `RETURN_FRAMES` et `RETURN_MS` (section `@bracelet-only`), les mémoires `b.seen` et `b.since`, et la nouvelle règle de `updateOut` (D2) ; les tests Node reprennent les scénarios de la spec `proximity-alert` : « Balise éteinte » (10 s), « Trou de réception » (8 s sans trame, pas d'alerte), « Trame isolée à la limite de portée », « Retour confirmé », et les trois scénarios d'hystérésis existants
- [x] 1.2 Passer l'état initial à « à portée », sauf pour les balises mémorisées en sourdine (D3) ; les tests couvrent « Démarrage de la surveillance, balise présente », « balise absente » (alerte à 10 s), et un redémarrage avec une balise en sourdine toujours absente (sourdine conservée, aucune alerte)
- [x] 1.3 Faire dépendre la levée de sourdine de `updateOut` (D4) ; les tests couvrent « Canne récupérée puis reperdue » et « Trame isolée pendant une sourdine »
- [x] 1.4 Adapter les tests existants qui reposaient sur les anciens délais (balise jamais vue aussitôt hors de portée, perte à 6 s) et vérifier que `node --test "firmware/common/test/*.test.js"` passe entièrement, y compris « balise tout juste appairée : aucune alerte parasite » (D5) et les tests Ti Poucet, qui ne doivent pas changer de comportement

## 2. Outils, app et documentation

- [x] 2.1 Relancer `build.js`, puis adapter `simulate-bangle.js` et `emulate-bangle.js` aux nouveaux délais ; y ajouter un scénario « trame isolée pendant une alerte » (l'alerte ne s'interrompt pas) et vérifier que les trois scripts passent, ainsi que `emulate-puck.js` (firmware balise inchangé en comportement)
- [x] 2.2 Incrémenter `version` dans `metadata.json`, compléter `ChangeLog`, et décrire dans `firmware/bangle/README.md` et le `README.md` racine le comportement à la limite de portée (retour confirmé, perte à 10 s) ; vérifier que les liens et commandes cités existent

## 3. Validation sur le matériel

- [x] 3.1 À la limite de portée (vers 6 m, périmètre de 5 m), montre déconnectée du PC : vérifier pendant 2 min que l'alerte ne s'interrompt plus par à-coups ; relever dans la vue débogage le nombre de trames reçues par minute et consigner le résultat dans `firmware/VALIDATION.md` ; ajuster `RETURN_FRAMES` / `RETURN_MS` si l'alternance persiste Constaté par l'utilisateur sur le matériel le 2026-12-05, sans relevé chiffré des trames.
- [ ] 3.2 Balise posée, s'éloigner à pas normal jusqu'à 15 m : chronométrer le délai entre le départ et la première vibration, et le consigner ; ajuster `LOST_MS` si ce délai est jugé trop long Essai fait le 2026-12-05, jugé satisfaisant ; **délai non chiffré**.
- [x] 3.3 Balise dans le périmètre (2 à 4 m), 5 min de port normal avec quelques changements d'app : vérifier qu'aucune fausse alerte ne se produit, puis que l'alerte s'arrête en 1 à 2 s quand on revient vers une balise hors de portée Constaté par l'utilisateur sur le matériel le 2026-12-05.

## Workflow follow-up

- Archiver ce change après `tag-commands-by-connection` : son delta sur « Surveillance en arrière-plan » part du texte que ce dernier laisse.
