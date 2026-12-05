# Validation sur le matériel

Relevés et observations faits sur le vrai matériel (Bangle.js 2, Puck.js, XIAO nRF52840). Chaque entrée donne la date, les conditions et la version de l'app, pour pouvoir refaire la mesure.

## 2026-12-05 — Mise à jour des balises par la montre (change `puck-fw-update-via-bracelet`)

- Montre en app 0.18, embarquant le firmware balise version 1 (7 163 octets allégés).
- Un XIAO nRF52840 puis un Puck.js, tous deux en version 0 (firmware du commit `5cdaf74`), tenus contre la montre : les deux mises à jour ont abouti au premier essai.
- La montre écrit donc bien sur la console Bluetooth des deux cartes et en reçoit les réponses, et le remplacement de `.bootcde` suivi d'un redémarrage fonctionne sur les deux.
- Durée du transfert : moins de 30 s (observation, sans chronométrage), pour un objectif de 60 s.
- Non relevé : la place libre en mémoire flash du Puck.js, la surveillance d'une autre balise pendant le transfert, et les cas d'échec (montre éloignée en cours de transfert).

## 2026-12-05 — Constats d'usage (app 0.18, Puck.js et XIAO en firmware version 1)

- Flèche de retour, réglage Diagnostic conservé, lignes par balise lisibles et de la bonne couleur : conformes.
- Sonnerie N.I.C.O. : démarrage en moins de 5 s, arrêt à l'annulation, arrêt automatique à 10 s, acquittement par le bouton de la balise.
- Limite de portée : pas d'à-coups de l'alerte, pas de fausse alerte en port normal. Délai d'alerte en s'éloignant jugé satisfaisant, non chiffré.
- **Ti Poucet : ne fonctionne pas correctement.** Symptômes non relevés ; à reprendre avec la vue de diagnostic.

## 2026-12-05 — Espruino sur XIAO nRF52840

### Installation

- Fichier `espruino_2v29.586_xiaoble.uf2` (compilations automatiques d'Espruino), copié sur le lecteur `XIAO-SENSE` après un double appui sur RST. Le lecteur disparaît avant la fin de la copie, avec un message d'erreur de Windows : la carte a pourtant bien redémarré sous Espruino.
- La carte répond `process.env.BOARD = "XIAOBLE"`, version `2v29.586`, 14 000 variables. Windows la voit comme un port série USB.
- Ce n'est pas une carte officiellement prise en charge par Espruino.

### Fonctions vérifiées par le port série

| Fonction | Résultat |
|---|---|
| `NRF.setTxPower(8)`, `NRF.setAdvertising` avec *manufacturer data* | sans erreur ; la montre reçoit la trame (-48 dBm au plus près) |
| `Storage` : écriture et relecture d'un fichier | oui, 2 Mo libres |
| `NRF.setServices` avec le service de commande, UART conservé | déclaré sans erreur |
| `NRF.setRSSIHandler`, événements `connect` / `disconnect` | disponibles |
| `analogWrite` sur `D1`, `digitalPulse` sur `LED1` | sans erreur |
| `E.getBattery` | **absent** |

### Relevés sur le montage

- **Broches** : `D0` à `D3` d'Espruino sont les plots D0 à D3 de la carte. `LED1`, `LED2`, `LED3` sont les LEDs rouge, verte et bleue. `BTN` désigne `D1`.
- **Bouton** : sur `D2`, relié à la masse. Tous les plots étaient écoutés : `D2` a compté 5 appuis et 5 relâchements pour 5 appuis, les autres aucun.
- **Piézo** (disque céramique nu de 3 cm) : entre `D0` et `D1`. Son audible avec `D0` à 0 et un signal sur `D1`.
- **Arrêt du son** : écrire 0 sur la broche ne coupe pas le signal ; il faut la reconfigurer en sortie (`pinMode`), ce qui a été confirmé à l'oreille.
- **Fréquence** : sur 2 000 à 5 000 Hz, le plus fort est à 2 500 Hz, avec une vibration désagréable du disque posé à plat ; 2 900 Hz est fort et plus net.

### Sens des LEDs, signal au contact

- **LEDs** : broches en entrée, elles lisent 1 ; tirées vers la masse en interne, 0 ; la broche de la LED verte est à 2,37 V. Les LEDs sont reliées au 3,3 V. Mais Espruino inverse ces broches sur cette carte : pour le programme, une LED s'allume quand on écrit 1. Deux observations le confirment : la séquence de test a donné « rouge, orange, blanc, bleu » (magenta, jaune, blanc, cyan : deux LEDs allumées à chaque étape), et un firmware écrivant 1 pour éteindre laissait la LED blanche allumée en permanence.
- **Contact** : XIAO collé à la montre (app 0.16), la montre a reconnu le contact à son seuil de -38 dBm et s'est connectée 3 fois. Signal de la montre mesuré par le XIAO pendant ces connexions : 40 valeurs de -38 à -52 dBm, médiane -41 dBm.

### Non conclu

- **Batterie** : batterie branchée, `analogRead(D32)` reste à pleine échelle avec `D14` à 0 ; aucune broche de `D3` à `D31`, tirée vers la masse, ne fait baisser la lecture. La mesure n'est pas exploitable en l'état.
- **Consommation au repos** : non mesurée.

## 2026-12-05 — Portée comparée : Puck.js et XIAO nRF52840

### Conditions

- **Montre** : Bangle.js 2, app KeepClose 0.14, au poignet, **bras dégagé** (pas de corps entre la montre et les balises).
- **Balises**, posées côte à côte, en intérieur, à vue directe :
  - Puck.js, firmware KeepClose, émission à +4 dBm, appairé ;
  - XIAO nRF52840 sur plaque d'essai (fils et piézo raccordés), sketch `tools/xiao-range-test/`, émission à +8 dBm, non appairé.
- **Lecture** : signal lissé affiché par l'app sur la ligne de chaque balise, en dBm. Deux lectures par balise et par distance, à 5 s d'intervalle.

### Relevés (dBm)

| Distance | Puck, lecture 1 | Puck, lecture 2 | XIAO, lecture 1 | XIAO, lecture 2 | Puck, moyenne | XIAO, moyenne | Écart |
|---|---|---|---|---|---|---|---|
| 0,05 m | -59 | -59 | -58 | -56 | -59 | -57 | 2 |
| 0,5 m | -74 | -69 | -66 | -64 | -71,5 | -65 | 6,5 |
| 1 m | -71 | -75 | -67 | -65 | -73 | -66 | 7 |
| 2 m | -79 | -81 | -69 | -71 | -80 | -70 | 10 |
| 3 m | -80 | -81 | -72 | -71 | -80,5 | -71,5 | 9 |
| 4 m | -83 | -83 | -75 | -75 | -83 | -75 | 8 |
| 5 m | -85 | -87 | -78 | -77 | -86 | -77,5 | 8,5 |
| 6 m | -84 | -85 | -79 | -82 | -84,5 | -80,5 | 4 |
| 7 m | -86 | -87 | -80 | -78 | -86,5 | -79 | 7,5 |

### Résultats

- **Le XIAO est reçu en moyenne 7,5 dB plus fort que le Puck** (moyenne des écarts de 0,5 à 7 m ; le point à 5 cm est trop proche pour être comparable). La puissance d'émission explique 4 dB ; le reste, environ 3,5 dB, vient de l'antenne ou du montage.
- **Calibration** (régression du signal sur le logarithme de la distance, de 0,5 à 7 m) :

  | Balise | Signal à 1 m (`P1M`) | Exposant de perte (`n`) |
  |---|---|---|
  | Puck.js à +4 dBm | -74,7 dBm | 1,38 |
  | XIAO à +8 dBm | -67,1 dBm | 1,40 |

- **Marge à 7 m** : la montre décroche vers -88 à -90 dBm (observé le 2026-12-02 : réception intermittente à -84 / -88). Le Puck garde 2 à 3 dB de marge, le XIAO une dizaine.

### Distances affichées avec une référence par balise (app 0.16 et suivantes)

Calculées à partir des moyennes ci-dessus, avec la référence publiée par chaque balise (Puck.js -75 dBm, XIAO -67 dBm) et `n` = 1,4. La dernière colonne montre ce qu'afficherait un XIAO traité comme un Puck.js.

| Distance réelle | Puck.js | XIAO | XIAO avec la référence du Puck.js |
|---|---|---|---|
| 1 m | 0,7 m | 0,8 m | 0,2 m |
| 3 m | 2,5 m | 2,1 m | 0,6 m |
| 5 m | 6,1 m | 5,6 m | 1,5 m |
| 7 m | 6,6 m | 7,2 m | 1,9 m |

Les deux balises donnent des distances proches l'une de l'autre et de la réalité. Constat sur la montre en 0.16, les deux balises appairées : le calcul de distance est plus juste. Ces valeurs sont calculées, non relues sur l'écran à chaque distance.

### Suites données

- `P1M` passe de -72 à **-75 dBm** dans `common/kccommon.js` (app 0.15). L'ancienne valeur surestimait les distances d'environ 50 %. `PATH_LOSS_N` reste à 1,4.
- Les deux types de balise n'ont pas la même calibration : si des XIAO sont utilisés, la montre devra distinguer les deux, par exemple en lisant une valeur de référence publiée par chaque balise.

### Ce qui reste à mesurer

- Les mêmes distances **bras devant la montre** (corps en écran), pour les deux balises.
- Au moins une distance **au-delà de 7 m**.
- Le XIAO dans son boîtier définitif, sur batterie : le montage sur plaque d'essai fausse peut-être le résultat de quelques dB.

## 2026-12-02 — Connexions montre → balise (change `tag-commands-by-connection`)

Résumé ; le détail est dans `openspec/changes/tag-commands-by-connection/design.md`, section « Résultats des essais sur matériel ».

- Appairage par connexion et commande de sonnerie : fonctionnent (apps 0.07 à 0.10).
- Intervalle de connexion par défaut : découverte du service en 10 s environ. Avec `{minInterval: 7.5, maxInterval: 15}`, l'appairage aboutit.
- Une connexion arrête le scan de la montre : il faut l'arrêter explicitement (`NRF.setScan()`) avant de le relancer.
- Vers 6 m, Puck à -84 / -88 dBm : réception intermittente, et le poignet devant la montre suffit à la couper.
