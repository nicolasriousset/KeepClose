# Design

## Context

Voir `proposal.md` pour la motivation. Dans `firmware/common/kccommon.js`, l'état « hors de portée » de chaque balise appairée est tenu par `updateOut(b, now)` :

- `alive(b)` : une trame reçue depuis moins de `ALIVE_MS` (6 s) ;
- `measured(b)` : vivante et dotée d'une mesure lissée ;
- une balise non mesurée est aussitôt hors de portée ; sinon l'hystérésis s'applique sur la distance (`FAR_RATIO` pour sortir, `NEAR_RATIO` pour revenir) ;
- `b.out` vaut `true` à la création de la balise : au démarrage du code boot, relancé à chaque changement d'app, toute balise appairée est donc hors de portée jusqu'à sa première trame.

La levée de la sourdine teste séparément `measured(b) && dist <= périmètre × NEAR_RATIO`. Le Ti Poucet, le choix de la balise à faire sonner et l'affichage utilisent `alive` / `measured`, et pas `b.out`.

Deux constats des essais du 2026-12-02 : vers 6 m, la montre ne reçoit qu'une fraction des trames ; et la balise émet toutes les 500 ms, soit 12 trames attendues en 6 s.

## Goals / Non-Goals

**Goals :**
- Un état « à portée / hors de portée » qui ne bascule plus sur une trame isolée ni sur un trou de réception court.
- Aucune régression au démarrage du code boot : pas de vibration à chaque changement d'app.
- Une logique qui reste pure et testable sous Node, avec des durées regroupées dans les constantes.

**Non-Goals :**
- Changer l'estimation de distance (moyenne lissée, calibration) ou la notion de balise vivante.
- Modifier le firmware de la balise ou le protocole.
- Garantir une portée supérieure à celle du matériel.

## Decisions

### D1 — Deux mémoires de plus par balise
- `b.seen` : les instants des `RETURN_FRAMES` (3) dernières trames reçues, mis à jour dans `onTagFrame` pour toute balise, appairée ou non.
- `b.since` : l'instant où le bracelet a commencé à surveiller cette balise sans l'avoir encore reçue. Il est fixé au premier passage dans `updateOut`, car `createBracelet` ne connaît pas l'heure.

### D2 — Règle de `updateOut`
Soit `silence = now − (b.lastSeen, ou b.since si aucune trame)`.

- **Balise à portée** (`b.out === false`) : elle passe hors de portée si `silence >= LOST_MS` (10 s), ou si elle a une mesure et que `b.dist > périmètre × FAR_RATIO`.
- **Balise hors de portée** : elle revient à portée si elle a reçu `RETURN_FRAMES` trames dont la plus ancienne date de moins de `RETURN_MS` (5 s), et si `b.dist <= périmètre × NEAR_RATIO`.

Entre 6 s et 10 s sans trame, une balise à portée n'est plus « vivante » (l'affichage donne sa dernière distance et son ancienneté), mais elle ne déclenche pas d'alerte.

*Alternatives écartées* :
- allonger simplement `ALIVE_MS` : cela changerait aussi le Ti Poucet, le choix de la balise à sonner et l'affichage, et ne règle pas l'arrêt de l'alerte sur une trame isolée ;
- une temporisation fixe avant d'arrêter l'alerte : elle ne distingue pas une trame isolée d'un vrai retour, et retarde tous les arrêts de la même durée.

### D3 — État initial : à portée, sauf les balises en sourdine
`b.out` vaut désormais `false` à la création. Une balise appairée jamais reçue depuis le démarrage passe hors de portée au bout de `LOST_MS`, par la règle D2.

Exception : une balise mémorisée **en sourdine** est créée avec `b.out = true`. Elle était hors de portée quand l'utilisateur l'a mise en sourdine. Sans cette exception, un changement d'app la ferait passer « à portée », ce qui lèverait la sourdine, puis déclencherait une nouvelle alerte 10 s plus tard.

### D4 — La levée de sourdine suit `b.out`
Dans `tick()`, une balise en sourdine en sort quand `updateOut` la donne à portée. Il n'y a plus de condition séparée, donc plus de risque que les deux divergent.

### D5 — Appairage
Une balise au contact reçoit des trames en continu : à `confirmPair`, `b.seen` est plein et la distance est très inférieure au seuil proche. Elle est donc à portée immédiatement, comme l'exige le test existant « balise tout juste appairée ». `pairFailed` vide `b.seen` avec la mesure.

### D6 — Constantes
`LOST_MS = 10000`, `RETURN_FRAMES = 3`, `RETURN_MS = 5000`, ajoutées à `C` dans `kccommon.js`, dans la section `@bracelet-only` (elles sont inutiles à la balise). `ALIVE_MS` reste à 6000.

## Risks / Trade-offs

- **[Risque] Alerte tardive quand l'utilisateur s'éloigne vite.** La moyenne lissée a du retard : si la réception cesse avant que la distance estimée ait franchi le périmètre, l'alerte ne vient que de la perte de signal, donc au bout de 10 s au lieu de 6 s. À 1,2 m/s, cela représente environ 5 m de plus. → `LOST_MS` est une constante ; la tâche 3.2 mesure ce délai en conditions réelles. La vraie réponse est un estimateur plus réactif, hors périmètre de ce change.
- **[Risque] Trois trames en 5 s restent trop faciles à obtenir à la limite de portée**, et l'alternance persiste. → Mesuré par la tâche 3.1 ; `RETURN_FRAMES` et `RETURN_MS` s'ajustent sans toucher au reste.
- **[Trade-off]** Après un changement d'app, une alerte de perte en cours s'interrompt jusqu'à 10 s avant de reprendre. Accepté : c'est le prix de l'absence de vibration à chaque changement d'app quand la balise est là.
- **[Trade-off]** Quand la balise revient vraiment, l'alerte s'arrête 1 à 2 s plus tard qu'aujourd'hui (le temps de recevoir 3 trames).
- **[Limite]** La distance affichée n'est pas corrigée par ce change.

## Migration Plan

Mise à jour de l'app montre seule (version suivante dans `metadata.json`). La balise et le protocole ne changent pas. `keepclose.json` garde son format.

**Rollback** : réinstaller la version précédente de l'app.

## Open Questions

- Valeurs définitives de `LOST_MS`, `RETURN_FRAMES` et `RETURN_MS` : à régler après les essais du groupe 3. Elles ne changent pas la structure du code.
