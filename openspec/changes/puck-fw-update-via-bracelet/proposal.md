# Proposal

## Why

Aujourd'hui, mettre à jour le firmware d'une balise Puck.js exige un ordinateur, le Web IDE et une manipulation technique (envoi « en Flash »). C'est hors de portée d'un utilisateur malvoyant, et même d'un accompagnant non technicien. La montre embarque déjà l'app KeepClose, que l'App Loader met à jour. Si la montre transporte aussi le firmware balise, il suffit de poser une balise contre la montre pour la mettre à niveau : c'est le geste déjà appris pour l'appairage.

## What Changes

- **Firmware balise embarqué dans l'app montre** : `build.js` produit le firmware balise sous forme de fichier de l'app Bangle, avec son numéro de version. Une mise à jour de l'app par l'App Loader apporte donc aussi la nouvelle version des balises.
- **Version publiée par la balise** : la trame balise (type 0x02) gagne un 7ᵉ octet, la version du firmware, après la puissance de référence ajoutée par le change `xiao-tag-port`. Une trame sans cet octet vaut version 0, ce qui couvre les balises actuelles. Le changement reste compatible : un bracelet d'avant ce change ignore l'octet supplémentaire.
- **Déclenchement au contact (option C)** : quand une balise est tenue au contact de la montre pendant le délai d'appairage, la montre lui transfère son firmware si la version de la balise est plus ancienne que la version embarquée. Cela vaut pour un premier appairage comme pour un réappairage volontaire d'une balise déjà appairée. Il n'y a jamais de mise à jour en arrière-plan ni de retour à une version antérieure.
- **Transfert sûr** : connexion BLE ponctuelle de la montre vers la balise, puis écriture dans un fichier temporaire, contrôle d'intégrité, et seulement ensuite remplacement du firmware et redémarrage. En cas d'échec, l'ancien firmware reste en place. Le bracelet propriétaire mémorisé par la balise est conservé.
- **Retours pendant la mise à jour** :
  - sur la balise, pour l'accompagnant : bleu clignotant rapide pendant le transfert, vert prolongé en cas de succès, rouge prolongé en cas d'échec ;
  - sur la montre, pour l'utilisateur : vibrations distinctes au début, au succès et à l'échec, et progression affichée dans l'app ;
  - la balise en cours de mise à jour ne déclenche pas d'alerte de sortie de périmètre.
- **Compléments aux exigences existantes** : la connexion unique du bracelet vers une balise, déjà utilisée pour appairer et faire sonner, sert aussi à la mise à jour. Les LEDs de la balise, normalement éteintes hors appui sur le bouton, s'allument pendant et juste après une mise à jour.

Ce change s'appuie sur `tag-commands-by-connection` (balise sans écoute radio, commandes par connexion), qui doit être implémenté et archivé avant lui.

Hors périmètre :
- authentification du transfert : en v1, il passe par l'UART Espruino ouvert du Puck. Fermer l'UART et mettre en place un service de mise à jour signé fera l'objet d'un change ultérieur, avec la gestion de clé ;
- mise à jour de la montre elle-même : l'App Loader s'en charge déjà ;
- diffusion simultanée à plusieurs balises.

## Capabilities

### New Capabilities
- `beacon-firmware-update` : livraison du firmware balise avec l'app montre, déclenchement au contact selon la version, transfert avec contrôle d'intégrité et bascule, signaux sur la balise et la montre, comportement en cas d'échec ou d'interruption.

### Modified Capabilities
- `ble-protocol` :
  - « Trame d'advertising de la balise » gagne l'octet de version du firmware ;
  - « Commandes par connexion » : la connexion unique sert aussi à la mise à jour.
- `beacon-indicators` : « LEDs d'état à la demande » admet les signaux de mise à jour, sans appui sur le bouton.
- `proximity-alert` : « Alerte vibrante » exclut la balise en cours de mise à jour.

## Impact

- **Code** :
  - `firmware/common/kccommon.js` : encodage et décodage de la version, décision de mise à jour, état « en mise à jour » ;
  - `firmware/puck/kc-tag.js` : constante de version, publiée dans la trame ;
  - `firmware/bangle/keepclose/` : nouveau module de transfert qui passe par le module de liaison `keepclose.link.js` (une seule connexion à la fois), fichier firmware et manifeste dans `metadata.json`, retours dans l'app ;
  - `firmware/tools/build.js` : firmware balise allégé (commentaires retirés) et manifeste version/taille/CRC.
- **Outils** : `emulate-puck.js` et `emulate-bangle.js` couvrent le nouveau parcours, avec une connexion simulée.
- **Matériel** : aucun ajout. À vérifier par spike : connexion centrale de la Bangle.js 2 pendant qu'elle est connectée à un téléphone, et débit du transfert.
- **Sécurité** : tout appareil BLE proche peut toujours reprogrammer un Puck dont l'UART est ouvert. Ce change n'aggrave pas ce risque, mais ne le corrige pas non plus.
- **Documentation** : `firmware/puck/README.md` (procédure Web IDE réservée à la première installation et au dépannage) et `firmware/bangle/README.md`.
