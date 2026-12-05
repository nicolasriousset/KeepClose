# Tasks

## 1. Spikes matériel (avant tout développement)

- [x] 1.1 (S1) Sur la Bangle.js 2, avec le scan KeepClose actif : ouvrir `NRF.connect()` vers un Puck, écrire sur une caractéristique et garder la connexion 30 s ; vérifier que le scan continue de recevoir les trames d'un second Puck pendant toute la connexion. Refaire l'essai avec Gadgetbridge ou l'App Loader connecté. Mesurer le temps entre la demande de connexion et la première écriture acquittée (objectif ≤ 5 s). Consigner les résultats dans `design.md` ; si le scan s'interrompt, s'arrêter et demander l'arbitrage de l'utilisateur Acquis par l'usage (2026-12-02 à 2026-12-05) : la montre garde une connexion ouverte pendant une sonnerie et continue de mesurer les balises, à condition d'arrêter puis de relancer le scan.
- [x] 1.2 (S2) Sur le Puck.js, émettre la trame avec `whenConnected: true` et vérifier depuis la montre (ou nRF Connect) que la trame reste reçue pendant une connexion ; consigner le résultat et, en cas d'échec, retenir le repli D3 Acquis par l'usage : la distance de la balise qui sonne reste mesurée pendant la connexion.
- [ ] 1.3 (S3) Sur le Puck.js, déclarer un service avec `NRF.setServices` (UART conservé) et relever `NRF.setRSSIHandler` pendant une connexion de la montre, au contact puis à 1 m et 3 m ; consigner les valeurs, fixer `TAG_PAIRING_RSSI`, et vérifier s'il est possible de refuser une écriture depuis `onWrite`

## 2. Logique partagée `kccommon`

- [x] 2.1 Réécrire la machine d'état de la balise (`onCommand`, `onDisconnect`, `isRinging`, `button`, `color`) et ajouter l'encodage des commandes (arrêter, sonner, appairer) ; les tests Node reprennent les scénarios de la spec `beacon-ring` côté balise (balise désignée, ordre d'un autre bracelet, expiration de la durée, renouvellement, fin de connexion, acquittement jusqu'à la déconnexion puis nouvelle demande) et de la spec `pairing` côté balise (adoption au contact, tentative à distance refusée)
- [x] 2.2 Remplacer l'appairage direct du bracelet par `pairRequest`, `confirmPair` et `pairFailed` ; les tests reprennent « Contact maintenu 3 s », « Contact rompu trop tôt » et « Balise qui n'accepte pas » (pas d'événement `paired`, nouvelle tentative après 3 s de contact supplémentaires) et vérifient que le désappairage automatique est inchangé
- [x] 2.3 Remplacer `alertCrc` / `ringCrc` par `ringTarget` dans `tick()`, avec les événements `ringStarted` et `ringFailed`, les 10 s comptées depuis `ringStarted` et l'abandon de la sonnerie N.I.C.O. sur échec ; supprimer `encodeBracelet`, le type `0x01` et `TAG_STALE_MS` ; les tests couvrent l'arrêt automatique, l'annulation, la balise injoignable, et en Ti Poucet la cible suivante après une balise atteinte, la pause et la reprise
- [x] 2.4 Vérifier que `node --test "firmware/common/test/*.test.js"` passe entièrement et qu'aucun test ne référence plus la trame du bracelet

## 3. Firmware balise

- [x] 3.1 Dans `kc-tag.js`, supprimer `scanWindow`, le cycle de 2,5 s et le flash périodique ; déclarer le service de commande (caractéristique d'écriture et caractéristique « dernier résultat ») en conservant l'UART ; brancher `connect`, `disconnect` et `setRSSIHandler` sur la machine d'état ; émettre la trame avec `whenConnected: true`
- [x] 3.2 Adapter le bouton (acquittement, ou flash bleu/vert suivi du double flash rouge si la pile est faible) et le piézo (minuteur actif seulement pendant une sonnerie)
- [x] 3.3 Relancer `build.js` et adapter `emulate-puck.js` (service, RSSI et événements de connexion interceptés) ; vérifier dans l'interpréteur Espruino : aucun appel à `NRF.setScan`, aucun timer actif au repos, aucune LED sans appui, sonnerie sur commande du propriétaire, silence à la déconnexion, appairage accepté au contact et refusé à distance, propriétaire persisté, mémoire utilisée inférieure ou égale à celle d'avant ce change

## 4. Montre : module de liaison et code boot

- [x] 4.1 Écrire `keepclose.link.js` (une connexion à la fois, file appairage puis sonnerie, délai de 8 s, renouvellement de la commande toutes les 10 s, arrêt puis déconnexion, reconnexion en Ti Poucet) et l'ajouter à `metadata.json` ; vérifier avec un faux GATT dans `emulate-bangle.js` : succès, connexion impossible, perte de connexion pendant une sonnerie, appairage refusé
- [x] 4.2 Dans `keepclose.boot.js`, retirer l'advertising KeepClose et son chien de garde ; brancher `pairRequest`, `ringTarget`, `ringStarted` et `ringFailed` sur le module de liaison ; fermer la connexion à la désactivation ; adapter `simulate-bangle.js` et `emulate-bangle.js`, et vérifier le parcours contact → appairage confirmé → sonnerie → arrêt à 10 s, ainsi que l'absence de trame KC dans l'advertising
- [x] 4.3 Vérifier dans l'émulateur que l'app affiche « SON » pendant une sonnerie établie et que le libellé du bouton d'action reste cohérent pendant la connexion (capture d'écran)
- [x] 4.4 Incrémenter `version` dans `metadata.json`, compléter `ChangeLog`, mettre à jour `firmware/README.md` (protocole : trame de la balise et tableau des commandes), `firmware/bangle/README.md`, `firmware/puck/README.md` (LEDs à la demande, réinstallation obligatoire) et le `README.md` racine ; vérifier que les commandes et liens cités existent
- [x] 4.5 Ajouter un journal de diagnostic des connexions (étapes, refus, erreurs) et la liste des balises vues non appairées avec leur signal, affichés dans la vue débogage de l'app et lisibles par `KC.log` ; vérifier avec `simulate-bangle.js` et `emulate-bangle.js` (ajout décidé pendant les essais sur matériel : un appairage qui échoue ne donnait aucune indication)

## 5. Réalignement des autres changes et du contexte

- [x] 5.1 Mettre à jour `openspec/changes/puck-fw-update-via-bracelet` (deltas sur « Échange sans connexion », « LEDs d'état en flash » et « Trame d'advertising de la balise », réutilisation du module de liaison, spike S1 partagé) ; vérifier avec `openspec validate puck-fw-update-via-bracelet --strict`
- [x] 5.2 Mettre à jour `openspec/changes/validation-terrain-bangle-puck/tasks.md` : retirer ou remplacer les vérifications devenues sans objet (trame KC de la montre, fenêtre de scan du Puck, LEDs vert/rouge de la balise) ; vérifier avec `openspec validate --all`
- [x] 5.3 Mettre à jour le contexte de `openspec/config.yaml` (protocole par connexion, balise sans scan) ; vérifier avec `openspec validate --all`

## 6. Validation sur le matériel

- [ ] 6.1 Appairer une balise réinstallée par contact : 3 vibrations sur la montre, LED verte 1 s sur la balise, propriétaire publié ; vérifier qu'une commande d'appairage envoyée à 2 m est refusée
- [ ] 6.2 N.I.C.O. : sonnerie en moins de 5 s après l'action, arrêt en moins de 1 s sur annulation, arrêt automatique à 10 s, acquittement par le bouton de la balise, vibration longue quand la balise est hors de portée ; consigner les délais dans `firmware/VALIDATION.md` Constaté par l'utilisateur sur le matériel le 2026-12-05 : démarrage en moins de 5 s, arrêt à l'annulation, arrêt automatique à 10 s, acquittement par le bouton de la balise. **Reste** : la vibration longue quand la balise est hors de portée.
- [ ] 6.3 Ti Poucet avec 3 balises : la balise visée sonne, est détectée « atteinte » pendant qu'elle sonne, puis la suivante sonne ; éloigner la montre jusqu'à perdre la connexion, puis revenir : le guidage reprend seul Essayé le 2026-12-05 avec un Puck.js et un XIAO : **Ti Poucet ne fonctionne pas correctement** (constat de l'utilisateur, symptômes non encore relevés). À reprendre.
- [ ] 6.4 Mesurer la consommation moyenne de la balise au repos sur 10 min (objectif ≤ 60 µA) et pendant une sonnerie ; consigner les valeurs et l'autonomie estimée dans `firmware/VALIDATION.md`, et ajuster l'intervalle ou la puissance d'émission si l'objectif n'est pas atteint

## Workflow follow-up

- Après archivage, corriger à la main le `## Purpose` de `openspec/specs/ble-protocol/spec.md`, qui parle encore d'un échange « sans connexion ».
- Archiver ce change avant `puck-fw-update-via-bracelet`.
