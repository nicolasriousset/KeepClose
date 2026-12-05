# Balise KeepClose — Puck.js

## Matériel

- Un **Puck.js** (v2 ou v2.1) et une pile CR2032.
- Un **buzzer piézo passif** (piézo nu, sans oscillateur intégré), raccordé ainsi :

```
  Puck.js D1 ──────── piézo (+)
  Puck.js D2 ──────── piézo (−)      (D2 est maintenue à 0)
```

Les broches sont définies en tête de `kc-tag.js` (`PIEZO_A`, `PIEZO_B`). Elles restent à confirmer selon la révision du Puck : voir la tâche 1.2 du change OpenSpec `validation-terrain-bangle-puck`. Après modification, relancer `node firmware/tools/build.js`.

## Installation

1. Ouvrir l'[Espruino Web IDE](https://www.espruino.com/ide/) dans Chrome et se connecter au Puck (icône Bluetooth en haut à gauche). Une balise déjà installée s'appelle `KC-Puck` (ou `KC-Tag` avec un firmware plus ancien) ; un XIAO s'appelle `KC-Xiao`. Un Puck neuf porte son nom d'origine, `Puck.js xxxx`.
2. Dans *Settings → Communications*, régler **Save on Send** sur **Direct to Flash (execute code at boot)**.
3. Ouvrir `firmware/puck/dist/kc-tag.js`. C'est le fichier **généré**, et non `kc-tag.js` à la racine de `puck/`. Vérifier les premières lignes dans l'éditeur : le Web IDE peut garder en mémoire l'ancien contenu d'un fichier déjà ouvert. En cas de doute, vider l'éditeur et y coller le contenu du fichier.
4. Dans le petit menu à côté du bouton *Send to Espruino*, choisir **Flash** (et non *RAM*), puis cliquer sur *Send to Espruino*. La console affiche `KeepClose balise prete, CRC=0x…`. Un envoi en RAM sature la mémoire du Puck (`LOW_MEMORY`, puis `Can't read property 'C' of undefined`).
5. Taper `kcStatus()` dans la console : une ligne `KeepClose balise CRC=…` confirme que le nouveau firmware tourne.
6. Déconnecter le Web IDE. La balise n'allume aucune LED au repos ; un appui sur son bouton donne un flash bleu (non appairée) ou vert (appairée). Tant que le Web IDE reste connecté, la montre ne peut pas se connecter à la balise.

Pour repartir de zéro (Puck réinitialisé) : taper `require("Storage").eraseAll(); reset();` dans la console, puis reprendre à l'étape 3.

## Utilisation

Au repos, la balise n'allume **aucune LED** et n'écoute pas la radio : elle émet seulement sa trame, pour économiser la pile. Les LEDs ne s'allument qu'à la demande :

| LED | Quand | Signification |
|---|---|---|
| Flash bleu | Appui sur le bouton | Balise non appairée |
| Flash vert | Appui sur le bouton | Balise appairée |
| Double flash rouge après le flash d'état | Appui sur le bouton | Pile sous 15 % |
| Vert fixe 1 s | Appairage | La balise a adopté le bracelet |
| Blanc clignotant, deux éclats par seconde | Pendant une sonnerie | La montre fait sonner cette balise |

La balise ne sait pas si le bracelet est à portée : cet état se lit sur la montre.

- **Appairer** : coller la balise contre la montre pendant 3 s. La montre se connecte à la balise, qui n'accepte que si elle mesure elle-même un signal « au contact ».
- **Bouton** :
  - pendant une sonnerie, il coupe le son jusqu'à la fin de la connexion en cours (acquittement) ;
  - sinon, il fait flasher l'état.
- **Sonnerie** : elle dure tant que la montre reste connectée. Si la connexion est perdue, la balise se tait. Les LEDs clignotent en blanc au rythme des bips, même sans piézo : c'est ce qui permet de voir quelle balise la montre a choisie.
- **Diagnostic** : dans la console du Web IDE, taper `kcStatus()` pour afficher la pile, le propriétaire, la sonnerie et le signal de la connexion.

## Mise à jour depuis une version précédente

Cette version change le protocole : **la montre et toutes les balises doivent être mises à jour ensemble**. Réinstaller chaque balise par la procédure ci-dessus (étapes 1 à 6), mettre à jour l'app de la montre, puis reposer chaque balise 3 s contre la montre.

## Pile

La balise retient son bracelet propriétaire en mémoire flash (`kctag.json`) : après un changement de pile, elle reprend sans nouvel appairage.
