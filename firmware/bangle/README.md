# Bracelet KeepClose — Bangle.js 2

L'app se trouve dans `keepclose/` et est installée via un App Loader. La surveillance tourne en arrière-plan : la montre garde son cadran habituel.

## Installation

Avec un **App Loader local** (recommandé) :

1. Cloner [espruino/BangleApps](https://github.com/espruino/BangleApps) et lancer son App Loader en local (voir son README : `npm install` puis serveur web sur le dossier).
2. Copier ou lier `firmware/bangle/keepclose/` dans `BangleApps/apps/keepclose/`.
3. Ouvrir l'App Loader local dans Chrome, se connecter à la montre et installer **KeepClose**.

Ou avec le **Web IDE**, pour un test rapide : téléverser chaque fichier listé dans `metadata.json` sous son nom Storage (`kccommon`, `keepclose.boot.js`, …), puis redémarrer la montre (appui long sur le bouton).

Avant d'installer, relancer `node firmware/tools/build.js` si `firmware/common/kccommon.js` a changé.

**Mise à jour** : à chaque modification de l'app, incrémenter `version` dans `keepclose/metadata.json` et ajouter une ligne au fichier `keepclose/ChangeLog`. L'App Loader propose alors **Update** dans l'onglet *Installed*, ce qui conserve `keepclose.json` (appairages et réglages). Sans changement de version, il faut désinstaller puis réinstaller, ce qui efface les appairages.

Pour repartir de zéro : désinstaller l'app depuis l'App Loader (cela supprime aussi `keepclose.json`), puis la réinstaller.

## Utilisation

| Widget (en haut à droite) | Signification |
|---|---|
| Cercle bleu vide | Aucune balise appairée |
| Rond vert ✓ | Toutes les balises sont à portée (également 5 s après un appairage) |
| Triangle rouge ! | Au moins une balise est hors de portée |
| Tiret gris | KeepClose désactivé |

- **Appairer** : coller la balise contre la montre pendant 3 s. La montre se connecte à la balise ; quand la balise a accepté, la montre vibre 3 fois (quelques secondes de plus au total).
- **Bouton de la montre**, c'est l'action unique. Depuis n'importe quel écran, il agit **pendant une alerte ou une sonnerie** ; le reste du temps, il garde son rôle habituel et l'action se fait depuis l'app KeepClose :
  - **N.I.C.O.** :
    - si une sonnerie est en cours, l'arrêter ;
    - sinon, si l'alerte vibre, la mettre en sourdine jusqu'au retour de la balise ;
    - sinon, faire sonner la balise la plus proche (10 s maximum). La montre se connecte à la balise : la sonnerie démarre en quelques secondes, et l'app affiche « ... » puis « SON ».
  - **Ti Poucet** : mettre le guidage en pause, ou le reprendre (depuis l'app).
  - Montre verrouillée : l'appui qui la déverrouille déclenche aussi l'action, un seul appui suffit.
  - Chaque action est confirmée par une vibration brève. Une vibration longue signale qu'il n'y a aucune balise à faire sonner, ou que la balise est injoignable (au bout de 8 s).
- **App KeepClose** (lanceur) :
  - une ligne par balise détectée, avec son identifiant (les 4 derniers chiffres de son adresse), sa distance estimée et son signal lissé en dBm, par exemple `2a:8c 1.2m -60` :
    - **vert** : balise appairée à portée ;
    - **rouge** : balise appairée hors de portée ; si elle n'est plus reçue, la ligne donne sa dernière distance et le temps écoulé, par exemple `2a:8c ~6.2m 12s` ;
    - **bleu** : balise KeepClose reçue mais non appairée (elle ne déclenche ni alerte ni sonnerie) ;
    - en fin de ligne : `...` connexion en cours, `SON` la balise sonne, `zZ` en sourdine, `OK` atteinte (Ti Poucet) ;
  - les balises appairées viennent en premier, de la plus proche à la plus lointaine ; l'écran affiche 4 lignes au plus ;
  - batterie de la montre en haut à droite ;
  - grand bouton d'action en bas (le bouton physique fait la même chose, pour toutes les actions) ;
  - **flèche en haut à gauche** : retour au cadran. Dans l'app, le bouton physique déclenche l'action ; il ne ferme pas l'app (un appui long de 2 s ramène aussi au cadran) ;
  - toucher le haut de l'écran, sous la barre des widgets, pour ouvrir les réglages ;
  - avec le réglage **Diagnostic** activé, la liste est remplacée par la vue de diagnostic : signal brut et lissé de chaque balise, appairée ou non (utile pour calibrer), nombre de trames reçues, état de la liaison et journal des connexions (étapes, refus de la balise, erreurs). Le même journal se lit dans la console avec `KC.log`.
- **Réglages** (app, ou *Réglages → Apps → KeepClose*) : Actif, Mode (N.I.C.O. / Ti Poucet), Périmètre (0,5 / 1 / 2 / 5 / 10 / 20 m, 5 m par défaut), Diagnostic (vue de diagnostic de l'app, mémorisé), Nouveau trajet, Oublier balises.

## Mise à jour des balises

L'app embarque le firmware des balises. Une balise au firmware plus ancien, tenue 3 s contre la montre, le reçoit : 2 vibrations courtes au début, « MAJ xx% » sur sa ligne dans l'app, puis 3 vibrations courtes (succès) ou 1 longue (échec). Pendant le transfert, cette balise ne déclenche pas d'alerte ; les autres restent surveillées. Ne pas changer d'app sur la montre pendant le transfert : il serait interrompu. Voir `../puck/README.md`.

## À la limite de portée

Le signal Bluetooth entre le Puck.js et la montre porte à quelques mètres, moins si le corps fait écran. Pour que l'alerte ne s'allume et ne s'éteigne pas par à-coups :

- une balise à portée n'est déclarée perdue qu'après **10 s sans aucune trame** (un trou de réception plus court est ignoré) ; le dépassement du périmètre mesuré par la distance, lui, déclenche l'alerte sans délai ;
- une balise hors de portée ne redevient « à portée » qu'après **3 trames reçues en 5 s**, avec une distance revenue sous le périmètre × 0,9. L'alerte s'arrête donc 1 à 2 s après un vrai retour, et une trame isolée ne l'interrompt pas ni ne lève une sourdine ;
- après un redémarrage de la montre ou un changement d'app, la montre ne vibre pas tant que 10 s ne se sont pas écoulées sans trame.

Ces durées sont les constantes `LOST_MS`, `RETURN_FRAMES` et `RETURN_MS` de `firmware/common/kccommon.js`. La vue de diagnostic (ligne `trames N, derniere X s`) montre la réception en direct.

## Incompatibilités connues

- **Apps qui scannent le Bluetooth** (`NRF.setScan`) : elles remplacent le scan KeepClose. KeepClose le relance automatiquement si aucune trame n'a été reçue depuis 10 s, mais l'autre app perd alors le sien.
- **Apps qui se connectent à un appareil Bluetooth** (`NRF.connect`) : la montre ne tient qu'une connexion sortante à la fois. Pendant qu'une telle app est connectée, KeepClose ne peut ni appairer ni faire sonner une balise.
- La montre doit pouvoir scanner pendant qu'elle est connectée à une balise, y compris quand un téléphone lui est connecté. C'est à vérifier sur votre version du firmware Espruino (tâche 1.1 du change `tag-commands-by-connection`).
- **Changer d'app pendant une sonnerie** la coupe (le code d'arrière-plan est relancé). En Ti Poucet, le guidage se reconnecte seul.

## Mise à jour depuis une version précédente

La version 0.05 change le protocole : **la montre et toutes les balises doivent être mises à jour ensemble** (voir `../puck/README.md`). La montre n'émet plus de trame KeepClose ; elle se connecte aux balises pour les appairer et les faire sonner.
