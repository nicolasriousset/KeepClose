# Validation sur le matériel

Relevés et observations faits sur le vrai matériel (Bangle.js 2, Puck.js, XIAO nRF52840). Chaque entrée donne la date, les conditions et la version de l'app, pour pouvoir refaire la mesure.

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
