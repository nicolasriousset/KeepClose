# Balise KeepClose — Seeed XIAO nRF52840

Le XIAO nRF52840 est une seconde carte possible pour la balise, à côté du Puck.js. Il émet plus fort (+8 dBm contre +4) : la montre le reçoit environ 7,5 dB au-dessus d'un Puck.js (relevés du 2026-12-05, `../VALIDATION.md`). Il fonctionne sur batterie LiPo rechargeable par USB.

Le firmware est **le même fichier** que pour le Puck.js : `../puck/dist/kc-tag.js`. Il reconnaît la carte au démarrage.

> **Espruino sur XIAO n'est pas une configuration officielle.** La carte est maintenue par la communauté, sans assistance de l'éditeur. Version validée pour KeepClose : **2v29.586** (`espruino_2v29.586_xiaoble.uf2`). Conserver ce fichier : une compilation plus récente peut se comporter autrement.

## Câblage

Connecteur USB en haut, la carte numérote ses plots à partir de **D0** (premier plot en haut à gauche).

| Élément | Plots |
|---|---|
| Piézo (disque céramique nu) | entre **D0** et **D1**, sans polarité |
| Bouton | entre **D2** et **GND** (pas de résistance : tirage interne) |
| Batterie LiPo 3,7 V | plots **BAT+** et **BAT−**, au dos de la carte |

Le piézo sonne à 2 900 Hz, fréquence relevée sur un disque de 3 cm posé à plat. Elle est à refaire une fois le disque collé dans son boîtier (`piezoFreq` dans `../puck/kc-tag.js`).

Ne rien placer contre l'extrémité de la carte opposée au connecteur USB : c'est l'antenne. Une batterie posée dessous réduit la portée.

## Installation

### 1. Installer Espruino (une seule fois par carte)

1. Brancher le XIAO en USB et appuyer **deux fois rapidement** sur son bouton RST. Un lecteur `XIAO-SENSE` apparaît.
2. **Copier `CURRENT.UF2`** de ce lecteur vers le PC, par exemple sous le nom `xiao-arduino-sauvegarde.uf2`. C'est le firmware actuellement installé : il permet de revenir en arrière.
3. Copier `espruino_2v29.586_xiaoble.uf2` sur le lecteur, sans le renommer. Le fichier vient de https://www.espruino.com/binaries/travis/master/ (compilations automatiques).
4. Le lecteur disparaît avant la fin de la copie et Windows affiche une erreur : c'est normal, la carte redémarre.

### 2. Envoyer le firmware KeepClose

1. Ouvrir l'[Espruino Web IDE](https://www.espruino.com/ide/) dans Chrome, cliquer sur l'icône de connexion, choisir **Web Serial**, puis le port « Périphérique série USB ». S'il n'apparaît pas, débrancher et rebrancher le câble.
2. Vider l'éditeur de droite et y coller le contenu de `firmware/puck/dist/kc-tag.js`. Vérifier les premières lignes : le Web IDE peut garder en mémoire l'ancien contenu d'un fichier déjà ouvert.
3. Dans le petit menu à côté du bouton d'envoi, choisir **Flash**, puis envoyer.
4. Taper `kcStatus()` dans la console : la réponse doit commencer par `KeepClose balise XIAO`.
5. Déconnecter le Web IDE.

## Utilisation

Identique au Puck.js (voir `../puck/README.md`) : aucune LED au repos, flash bleu (non appairée) ou vert (appairée) à l'appui du bouton, double flash rouge sous 15 % de batterie, appairage en collant la balise 3 s contre la montre.

- **Recharge** : brancher le XIAO en USB. Le niveau de batterie est donné par `kcStatus()`.
- **Console sans câble** : le Web IDE peut aussi se connecter par Bluetooth (la balise s'appelle `KC-Tag`). Tant qu'il est connecté, la montre ne peut pas se connecter à la balise.

## Points encore à vérifier sur la carte

Vérifié le 2026-12-05 : les broches, le bouton, le piézo, le sens des LEDs et l'appairage au contact. Restent provisoires dans le firmware (change OpenSpec `xiao-tag-port`, groupe 1) :

- la mesure de la batterie : elle ne fonctionne pas en l'état, le firmware annonce toujours 100 % et ne signale donc pas une batterie faible ;
- la consommation au repos, donc l'autonomie.

## Revenir au firmware Arduino

Appuyer deux fois sur RST, puis recopier la sauvegarde `xiao-arduino-sauvegarde.uf2` sur le lecteur `XIAO-SENSE`. À défaut de sauvegarde, téléverser un sketch depuis l'IDE Arduino. Cette procédure de retour n'a pas encore été essayée sur cette carte.
