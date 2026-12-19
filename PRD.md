# Backend Drive — PRD : applications de collecte et de consultation, données chez l'utilisateur (Google Sheets + Google Drive)

| | |
|---|---|
| **Statut** | Brouillon v0.4 (moteur de fiches §7.4, suivi d'actions §7.5, premier test réel à deux comptes Gmail, modes d'accès §11.1) |
| **Public** | Direction, responsables qualité/production, équipe de développement |
| **Méthode associée** | Skill `app-donnees-chez-utilisateur` et son gabarit de code |
| **Support de présentation** | `index.html` (même dossier) |

> Ce document décrit un **produit-type** : on le décline pour chaque besoin (inspection, contrôle, relevé…) en ne changeant que le schéma de données et les écrans. Ce qui n'a pas été testé en réel est signalé « à valider ».

---

## 1. Contexte et problème

Les équipes terrain collectent des données sur papier, sur des tableurs envoyés par e-mail ou dans des outils lourds. Résultats habituels : saisies perdues, preuves introuvables au moment d'un audit, ressaisie au bureau, pas de vue d'ensemble.

Un logiciel classique demande un serveur, une base de données, la gestion des comptes, l'hébergement et la conformité RGPD, soit un coût et une dépendance disproportionnés pour une application de collecte.

**Idée directrice.** Une application web installable (PWA), publiée comme un simple site statique. L'utilisateur se connecte avec son compte Google. Ses données sont écrites **dans son propre Google Drive** (un classeur Google Sheets pour les lignes, des dossiers pour les photos et pièces). Il n'y a ni serveur ni base à exploiter.

## 2. Objectifs

| # | Objectif | Mesure de succès |
|---|---|---|
| O1 | Saisir une inspection ou un contrôle sur tablette ou téléphone en moins de 2 minutes, avec photo | Temps médian de saisie mesuré en recette |
| O2 | Ne perdre aucune saisie, même sans réseau | 0 perte sur le scénario « réseau coupé » de la recette |
| O3 | Retrouver une preuve (valeur, photo, date, auteur) en moins de 30 secondes | Test d'audit simulé |
| O4 | Donner à beaucoup de lecteurs une vue claire (tri, recherche, statistiques) sans leur donner la saisie | Application de consultation livrée (§8) |
| O5 | Coût d'exploitation proche de zéro, aucune donnée hébergée par nous | Pas de serveur ni de base à payer |
| O6 | Créer une nouvelle application de ce type en quelques jours | Seuls le schéma et les écrans sont à écrire |

## 3. Hors périmètre

- Temps réel multi-utilisateur avec résolution fine de conflits.
- Gros volumes : au-delà de quelques milliers de lignes par classeur, prévoir un archivage annuel ou une autre architecture.
- Transactions, droits fins par ligne, secrets côté serveur.
- Workflows d'approbation complexes (à traiter avec un autre outil).
- Fournisseur Microsoft : traité dans la méthode (squelette), mais **hors périmètre de ce PRD** ; à valider sur un tenant de test.

## 4. Utilisateurs et rôles

| Rôle | Ce qu'il fait | Application | Accès aux données |
|---|---|---|---|
| **Collecteur** (opérateur, inspecteur, contrôleur) | Saisit, joint des photos, corrige ses propres saisies | Collecte (§7) | Écriture dans le classeur partagé de son équipe |
| **Responsable d'équipe** | Crée l'espace, partage le classeur à 3 ou 4 personnes, valide | Collecte | Propriétaire du classeur |
| **Lecteur** (direction, qualité, auditeur, client) | Consulte, filtre, exporte, suit les indicateurs | Consultation (§8) | Lecture seule |

Principe : les droits s'appuient sur le **partage Google Drive** existant. Nous n'inventons pas de système de comptes.

## 5. Cas d'usage

Tous suivent le même schéma : **un point à contrôler, une valeur ou un constat, une preuve, une date, un auteur**.

| Cas | Données saisies | Preuve (Drive) | Ce que consulte le lecteur |
|---|---|---|---|
| Relevés de température / CCP | Point, valeur, seuil, conforme, heure | Photo de l'afficheur | Courbes, dépassements, taux de conformité |
| Inspection de site ou de ligne | Zone, checklist, note, remarque | Photos des écarts | Score par zone, tendance |
| Réception de marchandises | Fournisseur, lot, température, état, décision | Photo du bon, de l'étiquette | Taux de refus par fournisseur |
| Contrôle de nettoyage | Zone, résultat visuel ou ATP, auteur | Photo avant / après | Zones à risque, retards |
| Contrôle pondéral | Lot, poids, moyenne, écart | Photo de l'affichage balance | Cartes de contrôle, hors tolérance |
| Non-conformités et actions | Constat, gravité, responsable, échéance, statut | Photos avant / après | Actions en retard, délai moyen de clôture |
| Étalonnages et équipements | Équipement, dernier étalonnage, échéance | Certificat PDF | Échéances à 30 jours |
| Rondes de maintenance | Équipement, état, intervention | Photo | Pannes récurrentes |

**Ordre de livraison recommandé** : commencer par un cas simple (relevés de température) puis ajouter les non-conformités, car elles réutilisent les mêmes écrans.

## 6. Architecture

```
┌────────────────────────┐        ┌──────────────────────────┐
│  GitHub                │        │  Utilisateur             │
│  code + Actions + Pages│ livre  │  tablette / téléphone    │
│  (jamais de données)   ├───────►│  PWA installée           │
└────────────────────────┘        └───────┬──────────────────┘
                                          │ 1. connexion (compte Google)
                                          │ 2. jeton d'accès (~1 h, en mémoire)
                                          ▼
                              ┌──────────────────────────────┐
                              │  Google (chez l'utilisateur) │
                              │  Drive : dossier de l'app    │
                              │   ├─ classeur Sheets (tables)│
                              │   └─ photos, PDF             │
                              └──────────────────────────────┘
```

Rôles :
- **GitHub** : livre le site (dépôt, construction par Actions, publication Pages). Il ne voit jamais de donnée.
- **Connexion** : Google Identity Services (par défaut) ou Firebase Authentication (option, utile si l'on veut déjà son écosystème). Dans les deux cas l'application obtient un jeton Google.
- **Google Drive + Sheets** : stockent tout. Le navigateur dialogue **directement** avec Google.

Décisions structurantes :
1. **Contrat de stockage unique** (adaptateur) : l'interface ne connaît ni Sheets ni Drive.
2. **Schéma déclaratif** : un fichier décrit tables et colonnes ; l'application crée l'espace au premier lancement et **ajoute** les colonnes manquantes ensuite (migration douce, jamais de suppression).
3. **Identifiants stables** (`PREFIX-horodatage`), jamais le numéro de ligne.
4. **Dossier et classeur retrouvés par propriété d'application** (pas par le nom) pour éviter les doublons.

## 7. Application de collecte (lecture et écriture)

### 7.1 Exigences fonctionnelles

| Réf. | Exigence | Priorité |
|---|---|---|
| C-01 | Connexion par compte Google ; aucun mot de passe géré par l'application | Must |
| C-02 | Premier lancement : création automatique du dossier, du classeur et des onglets selon le schéma | Must |
| C-03 | Lancements suivants : retrouver l'espace existant, sans doublon | Must |
| C-04 | Saisie d'une ligne par formulaire adapté au type de champ (nombre, date, choix, oui/non, photo) | Must |
| C-05 | Prise de photo depuis l'appareil, enregistrée dans Drive, lien stocké dans la ligne | Must |
| C-06 | Modification et suppression d'une ligne par identifiant | Must |
| C-07 | Colonnes « Saisi par » et « Modifié le » renseignées automatiquement | Must |
| C-08 | Contrôles de saisie : champs obligatoires, plage de valeurs, alerte immédiate hors seuil | Must |
| C-09 | **Brouillon local** : une saisie en cours survit à la fermeture ou à l'expiration de session | Must |
| C-10 | **File d'écritures hors ligne** : les lignes saisies sans réseau partent à la reconnexion | Must |
| C-11 | Reconnexion en un geste quand le jeton expire (≈ 1 h), sans perdre l'écran en cours | Must |
| C-12 | Liste, recherche et filtre simples des saisies récentes | Should |
| C-13 | Travail à 3 ou 4 sur le même classeur partagé (voir 7.3) | Should |
| C-14 | Mode « poste partagé » : changement rapide d'opérateur | Could (à valider avec la DSI) |
| C-15 | Lecture d'un QR code pour pré-remplir le point de contrôle | Could |
| C-16 | Export CSV / PDF d'une période | Could |
| C-17 | Verrou d'accès (code + e-mails autorisés) : simple filtre, **pas une sécurité** | Could |

### 7.2 Parcours type (inspection)

1. L'inspecteur ouvre l'application installée, se connecte.
2. Il choisit la zone (ou scanne le QR), la checklist s'affiche.
3. Pour chaque point : choix conforme / non conforme, valeur, photo si écart.
4. Un écart crée automatiquement une ligne dans « Écarts » liée à l'inspection.
5. Validation : la ligne part vers Sheets ; sans réseau, elle est mise en file et un indicateur le montre.

### 7.3 Travail à plusieurs

- Le responsable crée l'espace et **partage le classeur et le dossier photo** avec 3 ou 4 personnes (rôle éditeur).
- Piège : avec l'étendue Drive la plus étroite (`drive.file`), l'application ne voit que les fichiers qu'elle a créés ou que l'utilisateur lui a **désignés**. Un collègue doit donc **sélectionner le classeur partagé** via le sélecteur de fichiers Google (Picker) à sa première connexion.
- Conflits : en cas de modification de la même ligne au même moment, le dernier qui écrit l'emporte. Parades : colonnes « Modifié le / Saisi par », relecture avant écriture, éviter l'édition de lignes d'autrui.

### 7.4 Fiches de contrôle : le moteur générique

**Principe.** Un type de contrôle (hygiène, réception, rondes, nettoyage…) est décrit par une **fiche**, un petit fichier de configuration. Un **moteur** commun en tire automatiquement les tables du classeur, le formulaire de saisie, l'historique et les indicateurs. Créer un nouveau contrôle revient donc à écrire une fiche, pas des écrans.

| Couche | Change selon le projet ? | Où |
|---|---|---|
| Socle : connexion, stockage Drive et Sheets, photos, file hors ligne, installation | Non | `src/auth`, `src/storage`, `src/data` |
| Moteur : formulaire, seuils, historique, indicateurs | Non | `src/engine/` |
| **Fiches** : champs, points à contrôler, seuils | **Oui**, une par type de contrôle | `schemas/*.ts`, listées dans `app.schema.ts` |
| Écrans spécifiques (calculs) | Seulement pour les cas qui en ont besoin | à écrire à part |

**Ce que décrit une fiche**

| Élément | Rôle |
|---|---|
| Champs d'en-tête et de conclusion | Zone, fournisseur, produit, lot, décision… (texte, nombre, date ou choix) |
| Points à contrôler | Libellé, section, aide, et un type de réponse (voir ci-dessous) |
| Seuils | Minimum et maximum d'une valeur ; réponses acceptées d'un choix |
| Options par point | `critique` (un écart rend le contrôle « non conforme critique »), `facultatif`, `photo` (sur écart, toujours, jamais) |

Types de réponse : **conforme** (conforme / non conforme / sans objet), **nombre** (valeur comparée aux seuils, avec unité), **choix** (liste, avec les réponses conformes), **texte** (libre, non évalué).

**Ce que fait le moteur**

| Réf. | Exigence | Priorité |
|---|---|---|
| F-01 | Créer deux onglets par fiche : les contrôles (une ligne par contrôle) et les lignes (une ligne par point renseigné) | Must |
| F-02 | Évaluer chaque point en direct : conforme, non conforme ou hors seuil, avec indication visuelle | Must |
| F-03 | Calculer le résultat du contrôle (conforme / non conforme), le nombre d'écarts et d'écarts critiques | Must |
| F-04 | Refuser la validation tant qu'un point obligatoire est vide ou qu'un écart n'a pas de commentaire | Must |
| F-05 | Proposer la photo selon la règle du point ; la réduire (1600 px, JPEG) avant l'envoi dans Drive | Must |
| F-06 | Conserver un brouillon local (hors photos) ; si l'envoi des photos échoue, proposer d'enregistrer sans photos | Must |
| F-07 | Historique filtrable (période, résultat, recherche), indicateurs (nombre de contrôles, taux de conformité, écarts critiques), écarts les plus fréquents, détail avec liens vers les photos | Must |
| F-08 | Enregistrer le libellé et la valeur de chaque point au moment de la saisie : modifier une fiche ne réécrit pas l'historique | Must |
| F-09 | Mode démonstration sans compte (données dans le navigateur) pour essayer et présenter | Should |
| F-10 | Application de consultation en lecture seule réutilisant l'historique et les indicateurs | Should (à construire) |

**Fiches livrées en exemple**

| Fiche | En-tête | Points | Particularités |
|---|---|---|---|
| **Inspection hygiène** | Zone (6 choix) | 12 points en 3 sections : locaux, équipements, personnel | Points critiques : nuisibles, surfaces en contact, lavage des mains, température de la chambre froide (facultative, max 4 °C) ; résultat visuel du nettoyage en choix |
| **Contrôle à réception** | Fournisseur, produit, lot, bon de livraison | 9 points en 4 sections : transport, produit, emballage et étiquetage, documents | Température à cœur critique avec photo de l'afficheur ; aspect en choix ; décision en conclusion (accepté / sous réserve / refusé) ; **seuils à adapter au produit** |

**Règles à ne pas casser une fois en production**
- Ne jamais renommer ni réutiliser l'identifiant d'un point ou la clé d'un champ : ils servent de repère dans les classeurs existants.
- Ajouter un champ uniquement à la fin ; ne jamais en supprimer.
- Un changement de seuil ne modifie pas les anciens contrôles.
- 26 colonnes maximum par onglet si une variante Microsoft est visée (vérifié par un test).

**Limites assumées**
- Les calculs (moyenne, écart, capabilité, cartes de contrôle : métrologie, contrôle pondéral) demandent un écran dédié ; le moteur ne les couvre pas.
- Pas de questions conditionnelles (un point qui dépend d'une réponse précédente).
- Photos sans réseau : envoi à la validation uniquement.
- **Statut de vérification :** moteur et fiches testés en mode démonstration (saisie, seuils, historique, photo) et par des tests automatiques. La connexion Google réelle, la création du classeur et l'envoi dans Drive restent **à valider avec un compte réel**.

**Ajouter un type de contrôle** : copier une fiche, changer l'identifiant, le nom d'onglet et le préfixe, décrire en-tête et points, l'ajouter à la liste dans `app.schema.ts`, lancer les tests, essayer en mode démo. Détail dans `kit-gabarit/template/schemas/LISEZMOI.md`.

### 7.5 Suivi des actions et équipe

**Besoin.** Après une inspection, des écarts apparaissent. Des personnes **autres que l'inspecteur** doivent les traiter, et la qualité veut une vue d'ensemble. Décision de conception : **pas de notifications** (les e-mails se perdent, et le gain ne justifie ni script ni quota). Les responsables sont **invités une fois par un lien** et savent qu'ils doivent y retourner.

**Principe**
1. Le **pilote** (premier utilisateur) crée le classeur d'équipe, qui est **partagé** : c'est un nouveau classeur, distinct des classeurs personnels.
2. Il liste les personnes dans l'onglet « Équipe » (nom, adresse Google, rôle), puis **partage lui-même le dossier de l'application depuis Google Drive**, en « Éditeur » : le dossier contient le classeur et les photos, un seul partage donne donc accès aux deux (l'application copie la liste des adresses à coller ; un partage automatique reste proposé en secours). Il leur envoie ensuite le lien d'invitation, depuis sa propre messagerie ou en le copiant.
3. La personne ouvre le lien, se connecte avec son compte Google et arrive directement sur son tableau de bord personnel. Le classeur est mémorisé sur l'appareil.
4. Une personne dont l'adresse n'est pas dans la liste voit un message clair et ne peut rien faire.

**Rôles**

| Rôle | Peut |
|---|---|
| Pilote | Tout, plus gérer l'équipe (ajout, rôle, désactivation, partage, lien) |
| Inspecteur | Saisir des contrôles, créer des actions et les assigner, voir le suivi |
| Responsable d'actions | Voir et traiter **ses** actions (commencer, marquer faite avec commentaire ou preuve) |
| Vérificateur | Voir le suivi, valider la clôture ou refuser avec motif |

**Cycle d'une action** : À faire → En cours → Fait (commentaire ou preuve exigé) → Vérifiée. Un refus de vérification renvoie à « En cours » avec motif. L'échéance dépassée avant « Fait » compte comme retard.

| Réf. | Exigence | Priorité |
|---|---|---|
| A-01 | Créer une action depuis un écart (titre, détail, origine, responsable, échéance préremplis) ou à la main | Must |
| A-02 | Après un contrôle avec écarts, ouvrir le détail pour assigner immédiatement | Must |
| A-03 | « Mes actions » : seulement celles dont je suis responsable, retards en tête, indicateurs personnels | Must |
| A-04 | « Suivi » : indicateurs (ouvertes, en retard, à vérifier, taux de clôture, délai moyen), tableau par responsable, filtres, recherche | Must |
| A-05 | Preuve photo à la réalisation ; la photo est partagée en lecture avec l'équipe | Must |
| A-06 | Refuser l'écriture si la ligne a été modifiée par un autre depuis son affichage, et actualiser | Must |
| A-07 | Écran « Équipe » (pilote) : ajout, rôle, désactivation, lien d'invitation ; copie des adresses pour le **partage manuel** du classeur dans Drive (partage automatique en secours) | Must |
| A-08 | Effacer les données locales à la déconnexion et au changement d'espace (poste partagé) | Must |
| A-09 | Notifications (e-mail, Chat) | **Exclu** (décision) |
| A-10 | Vérification de l'accès par l'adresse Google réellement connectée | Must |
| A-11 | La photo prise lors du contrôle suit l'action créée depuis l'écart : le responsable la voit en **miniature** dans la carte d'action et peut l'ouvrir dans Drive (colonne « Photo de l'écart », distincte de la preuve de correction) | Must |

**Tables ajoutées** : « Personnes » (nom, e-mail, rôle, actif) et « Actions » (21 colonnes, dont « Photo de l'écart » ajoutée en dernier : origine, responsable, échéance, statut, commentaire, preuve, dates et auteurs de chaque étape).

**Partage manuel : pourquoi c'est le bon choix.** Le partage du dossier par le pilote, dans Google Drive, supprime la partie la moins fiable (l'API de partage depuis l'application) et repose sur un geste que tout le monde connaît. Deux listes existent alors : les personnes ayant accès au dossier (Drive) et les personnes de l'équipe avec leur rôle (onglet « Équipe »). Si les deux divergent, les messages sont explicites : « classeur non accessible » (pas partagé) ou « adresse absente de la liste » (pas listée). Les responsables doivent être **éditeurs** pour pouvoir écrire. Le lien d'invitation contient l'identifiant du classeur et celui du dossier.

**Premier test réel à faire (15 minutes, deux comptes Google A et B)** : A ouvre l'application et crée l'espace ; A partage le dossier à B en Éditeur ; A ajoute B (rôle responsable) et lui assigne une action ; B ouvre le lien d'invitation et se connecte ; B voit son action, la marque faite avec une photo de preuve ; A ouvre la photo. Ce dernier point vérifie le dépôt des photos (dossier d'équipe, sinon repli dans le Drive de B).

**Limites et risques à annoncer**
- **Pas de confidentialité par ligne.** Le partage Google est par fichier. « Mes actions » est un filtre d'affichage : un éditeur du classeur voit et peut modifier toutes les lignes depuis Google Sheets. Si une séparation stricte est exigée, il faut un classeur par groupe ou un vrai serveur.
- Les règles de rôle (qui peut vérifier, qui peut assigner) guident l'interface ; elles ne sont pas une sécurité.
- Dernier écrit gagne : atténué par le contrôle de conflit (A-06), qui ne couvre pas l'édition directe dans Sheets.
- Accès au classeur partagé : par identifiant, avec l'étendue Sheets (sensible côté Google : mode test limité à 100 comptes, ou mode « Interne » en Workspace). À valider en réel.
- Photos : l'application essaie d'abord de déposer la photo **dans le dossier d'équipe partagé** (l'étendue étroite de Google peut refuser l'écriture dans un dossier créé par quelqu'un d'autre : à vérifier en réel). En cas de refus, elle dépose la photo dans le Drive de la personne et accorde la lecture aux adresses de l'équipe. Les photos déposées dans le dossier d'équipe sont visibles de tous sans autre geste. Dernier repli si les deux échouent : sélecteur de fichiers Google pour désigner le dossier, ou compte Workspace en mode « Interne » avec des droits plus larges.
- **Premier test réel (19 décembre 2026, deux comptes Gmail, deux navigateurs).** Constaté : connexion Google réussie pour A et B ; dossier et classeur créés dans le Drive de A ; partage du dossier à B et lien d'invitation ; B arrive sur « Mes actions » et voit l'action créée par A ; la photo de l'écart suit l'action, B la voit en miniature et l'ouvre dans Drive ; B dépose une photo de preuve, qui arrive **dans le dossier d'équipe de A** (le dépôt dans le dossier partagé fonctionne, sans recourir au repli), et A l'ouvre sans difficulté ; le scénario de TEST-REEL.md a été joué jusqu'au bout. Le test a révélé un défaut, corrigé (A-11) : la photo du contrôle n'était pas transmise à l'action. **Reste à confirmer** : exécution hors de `localhost` (site publié), reconnexion après expiration du jeton, usage sur tablette, réseau coupé en cours de saisie.
- **Statut de vérification :** rôles, cycle d'action, retards, statistiques et conflits testés automatiquement ; parcours complet testé en mode démo, puis **en réel avec deux comptes Gmail en local** (connexion, partage du dossier, lien d'invitation, photos). Reste à valider sur le site publié et sur tablette.

## 8. Application de consultation (lecture seule)

### 8.1 Intention

Beaucoup plus de personnes **lisent** que de personnes ne saisissent. On fournit donc une **seconde application distincte**, sans aucune fonction d'écriture : elle va chercher les données dans le classeur et les présente de façon claire (tri, recherche, statistiques). Avantages : surface de risque réduite, droits simples (lecture), interface pensée pour la lecture, évolutions indépendantes de la collecte.

### 8.2 Deux modes d'accès (choix à faire par projet)

| | **A. Nominatif** (recommandé par défaut) | **B. Publié** |
|---|---|---|
| Principe | Le lecteur se connecte avec son compte Google ; l'application lit le classeur qui lui est partagé | Un export (par exemple fichier JSON ou CSV publié) est lu sans connexion |
| Confidentialité | Bonne : seuls les comptes partagés accèdent | Faible : toute personne ayant le lien lit |
| Étendue demandée | Lecture seule du classeur ; **sensible côté Google** (écran « application non vérifiée », 100 testeurs) ou client Workspace en mode « Interne » | Aucune |
| Charge sur les quotas Google | Chaque lecteur consomme du quota : mettre en cache | Quasi nulle (fichier statique) |
| Usage typique | Direction, qualité, auditeurs identifiés | Tableau d'affichage non sensible |

À valider : la forme exacte de l'étendue en mode A selon que le classeur est désigné par Picker ou lu en lecture seule (`spreadsheets.readonly`).

### 8.3 Exigences fonctionnelles

| Réf. | Exigence | Priorité |
|---|---|---|
| V-01 | Aucune écriture : l'application ne demande que des droits de lecture | Must |
| V-02 | Tableau de bord d'accueil : indicateurs clés (nombre de saisies, taux de conformité, écarts ouverts, actions en retard) | Must |
| V-03 | Tableau de données : tri par colonne, recherche plein texte, pagination | Must |
| V-04 | Filtres combinables : période, site / zone, auteur, statut, gravité | Must |
| V-05 | Vue détail d'une ligne avec ses photos (aperçu des fichiers Drive) | Must |
| V-06 | Graphiques : tendance dans le temps, répartition par catégorie, Pareto des écarts | Should |
| V-07 | Alertes visuelles : hors seuil, échéance dépassée, étalonnage à 30 jours | Should |
| V-08 | Export de la vue filtrée (CSV) et impression propre (PDF) pour un dossier d'audit | Should |
| V-09 | Mise en cache locale et bouton « actualiser » ; horodatage de la dernière lecture affiché | Must |
| V-10 | Lecture de plusieurs classeurs (un par équipe ou par site) et consolidation | Could |
| V-11 | Lien direct vers une vue filtrée (adresse partageable) | Could |
| V-12 | Mode sombre / clair, usage sur mobile | Should |

### 8.4 Comment on la construit

1. **Même socle que la collecte** : même gabarit, même schéma déclaratif ; seule la couche d'écriture est retirée.
2. **Chargement** : lire les onglets en une requête groupée, convertir en objets typés grâce au schéma, garder en mémoire (et en cache local).
3. **Calculs côté navigateur** : filtres, agrégats et graphiques sont calculés sur les lignes chargées (pas de serveur).
4. **Quotas** : une lecture par ouverture et au plus une actualisation toutes les quelques minutes ; pour de nombreux lecteurs, passer par le mode B ou par un export périodique. (Les quotas Google Sheets sont par projet et par utilisateur ; vérifier les valeurs en vigueur avant dimensionnement.)
5. **Volumétrie** : tant que le classeur reste de l'ordre de quelques milliers de lignes, tout tient en mémoire. Au-delà : archivage annuel (un classeur par année) ou filtrage à la lecture.
6. **Photos** : afficher des miniatures via les liens Drive ; l'accès suit les droits de partage du dossier.

## 9. Modèle de données de référence

Ce modèle est généré par le moteur à partir des fiches (§7.4) : deux onglets par fiche, contrôles et lignes. Premier onglet de chaque table : `id`. Chaque table porte « Saisi par » et « Modifié le ».

| Table | Colonnes principales |
|---|---|
| **Sites / Zones** | id, nom, type, responsable |
| **Points** | id, zone, libellé, type de valeur, seuil min, seuil max, fréquence |
| **Inspections** | id, date, zone, inspecteur, statut, note globale |
| **Mesures** | id, inspection, point, valeur, conforme, photo (lien) |
| **Écarts** | id, inspection, description, gravité, statut, photo (lien) |
| **Actions** | id, écart, responsable, échéance, statut, preuve (lien) |
| **Équipements** | id, nom, lieu, dernier étalonnage, échéance, certificat (lien) |

Arborescence Drive : `Nom de l'application / (classeur) · Photos / AAAA-MM / …`.

Règles : dates lues en valeurs brutes (indépendantes de la langue du classeur), nombres décimaux gérés avec la virgule française, jamais de suppression de colonne par migration.

## 10. Exigences non fonctionnelles

| Domaine | Exigence |
|---|---|
| **Hors ligne** | Application installable ; consultation de l'interface sans réseau ; file d'écritures (C-10) |
| **Performance** | Ouverture < 3 s sur tablette courante ; lecture initiale < 5 s pour 5 000 lignes |
| **Sécurité** | Jeton uniquement en mémoire, pas de secret dans le code, étendues minimales, aucune donnée sur nos serveurs |
| **Confidentialité** | Données dans le compte de l'utilisateur ; le fournisseur de l'application n'y a pas accès |
| **Conformité** | Pas de traitement par notre infrastructure ; informations de consentement Google affichées ; à valider avec le DPO client |
| **Accessibilité** | Cibles tactiles ≥ 44 px, contraste suffisant, utilisable avec des gants, navigation au clavier |
| **Compatibilité** | Navigateurs récents (Chrome, Edge, Safari) ; Android et iOS en PWA |
| **Maintenabilité** | Un seul fichier de schéma par projet ; tests de lecture/écriture et de migration |

## 11. Authentification et étendues Google

| Besoin | Étendue | Remarque |
|---|---|---|
| Collecte, espace créé par l'application | `drive.file` | Non sensible ; ne voit que ses propres fichiers et ceux désignés |
| Collecte sur classeur déjà existant ou partagé | `drive.file` + Picker | L'utilisateur désigne le fichier |
| Accès complet aux classeurs | `spreadsheets` | **Sensible** : « application non vérifiée », limite de 100 testeurs, vérification Google possible |
| Consultation | lecture seule | Voir 8.2 |

Pour un client sur Google Workspace, le type d'utilisateur « **Interne** » évite la vérification : seuls les comptes du domaine peuvent se connecter.

### 11.1 Deux modes d'accès pour les utilisateurs d'un client

Le projet Google Cloud (écran de consentement, API, identifiant client) est configuré **une seule fois par le prestataire**. Les utilisateurs du client n'ont rien à créer : ils se connectent et acceptent l'écran d'autorisation.

| | **Voie 1 : comptes Gmail dédiés au projet** | **Voie 2 : comptes de l'entreprise** |
|---|---|---|
| Pour qui | Petite équipe, client sans messagerie Google imposée, pilote ou site isolé, pas de DSI contraignante | Client structuré, DSI, plus de 100 utilisateurs |
| Comptes | Un compte « propriétaire » du dossier et un compte Gmail par participant (créés pour le projet, ou comptes existants des personnes) | Comptes Google Workspace (mode « Interne ») ou Microsoft 365 |
| Mise en place côté Google | Écran de consentement « Externe » en mode **test** ; adresses déclarées comme utilisateurs de test (**100 au plus**) | Écran de consentement « Interne » : ni liste de testeurs, ni avertissement |
| Expérience utilisateur | Avertissement « application non vérifiée » à la première connexion (« Paramètres avancés », « Continuer ») | Connexion sans avertissement |
| Administration | Aucune administration centrale des comptes | La DSI administre comptes et accès |
| Statut | **Testée en réel en local** (deux comptes Gmail, scénario complet, §7.5) | Workspace « Interne » à valider ; Microsoft 365 : squelette, à valider sur un tenant de test |

**Conditions de la voie 1 (à décider avec le client avant de commencer)**
1. **Propriété des données** : le dossier appartient à un compte précis. Choisir un compte de rôle (par exemple « qualite.<client> ») plutôt qu'un compte personnel, avec double authentification, adresse de secours, et deux personnes connaissant l'accès.
2. **Fin de mission ou départ d'une personne** : prévoir le transfert de propriété du dossier et le retrait de l'adresse de l'équipe.
3. **Comptes créés par nous** : ne jamais conserver les mots de passe du client ; remettre les comptes à la personne responsable chez le client, qui change le mot de passe.
4. **Avertissement « non vérifiée »** : le prévenir par écrit dans la consigne de première connexion. Une validation Google est possible, mais longue et exigeante pour l'étendue Sheets ; elle ne se justifie que pour un déploiement large.
5. **Plafond de 100 testeurs** et déclaration manuelle de chaque adresse : suffisant pour une équipe, bloquant pour un déploiement massif (passer alors à la voie 2).
6. **RGPD** : comptes Gmail grand public, donc pas de contrat Workspace ni de console d'administration. Limiter les données personnelles (noms, adresses) et éviter les visages en photo. Informer les utilisateurs et, si le client en a un, obtenir l'accord de son délégué à la protection des données.

**Critère de choix** : demander au client « avez-vous déjà Google Workspace ou Microsoft 365, et une DSI qui doit valider ? ». Si non et que l'équipe compte moins d'une vingtaine de personnes, la voie 1 suffit. Si oui, passer par la voie 2 dès le cadrage.

Contraintes du jeton : durée d'environ une heure, pas de jeton de rafraîchissement dans ce montage, donc reconnexion par un clic. La connexion doit être déclenchée par une action de l'utilisateur (sinon le navigateur bloque la fenêtre).

## 12. Mise en place technique (résumé)

1. **Projet Google Cloud** (une fois) : activer les API Drive et Sheets, créer un client OAuth « Application Web », déclarer les origines (`http://localhost:5173` et l'adresse `https://<compte>.github.io`), renseigner l'écran de consentement.
2. **Dépôt GitHub** : code du gabarit, schéma du projet, workflow de déploiement.
3. **Variable de dépôt** `VITE_GOOGLE_CLIENT_ID` (identifiant public, pas un secret).
4. **GitHub Pages** : source « GitHub Actions » ; chaque envoi sur `main` construit et publie.
5. **Firebase (option)** : si la connexion passe par Firebase Authentication, ajouter `<compte>.github.io` aux domaines autorisés.
6. **Installation** : ouvrir le lien sur la tablette, « Ajouter à l'écran d'accueil », première connexion, vérifier dossier et classeur dans Drive.

Contenu type du dépôt : schéma (`app.schema.ts`), adaptateurs de stockage, authentification, hook de données avec file hors ligne, écrans, manifeste PWA et service worker, workflow de déploiement, test de lecture et de migration.

## 13. Qualité et recette

- **Tests automatiques** : lecture des dates et des décimaux français, migration ajoutant une colonne, identifiants stables.
- **Recette terrain**, à jouer avec de vrais utilisateurs :
  1. Premier lancement sur un compte neuf (espace créé).
  2. Deuxième lancement (aucun doublon).
  3. Saisie complète avec photo.
  4. Réseau coupé en cours de saisie, puis rétabli.
  5. Jeton expiré en cours de saisie (aucune perte).
  6. Deux collègues sur le même classeur partagé.
  7. Application de consultation : filtres, export, ouverture d'une photo.
  8. Ancien classeur auquel on ajoute une colonne.

## 14. Risques et points ouverts

| Risque / question | Impact | Réponse proposée |
|---|---|---|
| Écran « application non vérifiée » (étendue sensible) | Frein à l'adoption | Mode « Interne » Workspace, ou étendue étroite + Picker ; sur la voie 1 (§11.1), le prévenir dans la consigne de première connexion |
| Voie 1 : propriété des comptes Gmail dédiés, départ de personnes, perte d'accès | Données inaccessibles ou sans responsable | Compte de rôle avec double authentification, deux personnes informées, procédure de transfert (§11.1) |
| Quotas de lecture avec de nombreux lecteurs | Lenteurs, erreurs | Cache, actualisation espacée, mode publié ou export périodique |
| Dernier qui écrit gagne | Écrasement de saisie | Horodatage, relecture, règle d'équipe |
| Poste partagé en atelier | Compte unique, traçabilité faible | Changement d'opérateur ; **à valider avec la DSI** du client |
| Client sans Google (environnement Microsoft) | Solution inapplicable | Variante OneDrive/Excel via Graph (squelette existant, à valider sur un tenant de test) |
| Volumétrie | Lenteur à terme | Archivage annuel, un classeur par période |
| Données personnelles (noms, photos) | RGPD | Données chez le client, informer les utilisateurs, éviter les visages en photo |
| Dépendance à Google (évolutions d'API, d'étendues) | Maintenance | Contrat de stockage isolé, surveillance des changements |
| Coûts GitHub Pages sur dépôt privé, Firebase | Budget | **À vérifier** selon le forfait au moment du projet |
| Non testé en réel : OAuth Google de bout en bout sur ce gabarit, workflow GitHub réel | Retards | Pilote de 2 semaines avant déploiement |

## 15. Planification proposée

| Jalon | Contenu | Durée indicative |
|---|---|---|
| **J0 — Cadrage** | Choix du cas pilote, du schéma, du mode d'accès (Interne ou non), décision DSI | 2 à 3 jours |
| **J1 — Socle** | Projet Google Cloud, dépôt, connexion, création de l'espace, déploiement | 2 à 3 jours |
| **J2 — Collecte pilote** | Écrans de saisie, photo, brouillon, file hors ligne | 1 semaine |
| **J3 — Recette terrain** | Scénarios du §13 avec 3 ou 4 utilisateurs | 2 à 3 jours |
| **J4 — Consultation** | Tableau de bord, filtres, détail, export | 1 semaine |
| **J5 — Généralisation** | Deuxième cas d'usage (non-conformités), documentation | 1 semaine |

Durées indicatives, à confirmer après J0.

## 16. Critères d'acceptation globaux

- Un utilisateur neuf se connecte et obtient son espace sans aide.
- Une saisie avec photo est retrouvable dans le Sheet et dans Drive, avec auteur et date.
- Aucune perte de saisie sur les scénarios réseau coupé et jeton expiré.
- Un lecteur sans droit d'écriture consulte, filtre et exporte sans pouvoir modifier.
- Un nouveau cas d'usage se crée en changeant le schéma et les écrans, sans toucher aux adaptateurs.
- Aucun secret dans le dépôt ; aucune donnée sur un serveur du prestataire.

## Annexe A — Exemple de schéma

```ts
// app.schema.ts — le seul fichier propre au projet
export const schema = {
  Inspections: [
    { key: 'id',        label: 'ID',        type: 'string' },
    { key: 'date',      label: 'Date',      type: 'date' },
    { key: 'zone',      label: 'Zone',      type: 'string' },
    { key: 'inspector', label: 'Inspecteur', type: 'string' },
    { key: 'score',     label: 'Note',      type: 'number' },
    { key: 'author',    label: 'Saisi par', type: 'string' },
    { key: 'updatedAt', label: 'Modifié le', type: 'date' },
  ],
  Mesures: [
    { key: 'id',         label: 'ID',          type: 'string' },
    { key: 'inspection', label: 'Inspection',  type: 'string' },
    { key: 'point',      label: 'Point',       type: 'string' },
    { key: 'value',      label: 'Valeur',      type: 'number' },
    { key: 'ok',         label: 'Conforme',    type: 'boolean' },
    { key: 'photoUrl',   label: 'Photo',       type: 'string' },
  ],
};
```

*(Forme illustrative. Dans le gabarit actuel, ce schéma est généré à partir des fiches de contrôle, voir §7.4 ; la syntaxe exacte est dans `kit-gabarit/template/schemas/`.)*

## Annexe B — Glossaire

- **PWA** : site installable comme une application, utilisable partiellement hors ligne.
- **OAuth / jeton** : mécanisme par lequel Google confirme l'identité et délivre une autorisation temporaire.
- **Picker** : sélecteur de fichiers Google qui permet à l'utilisateur de désigner un fichier à l'application.
- **Workspace « Interne »** : mode où seuls les comptes de l'entreprise peuvent utiliser l'application.
- **Migration additive** : ajout de colonnes sans jamais en supprimer.

## Annexe C — Pourquoi pas Google Apps Script ?

Apps Script (un script attaché à un Sheet, publié comme page web) est le moyen le plus rapide d'obtenir une saisie dans un classeur. Il convient bien à un prototype ou à un outil interne d'une équipe. Il diffère du montage décrit ici sur les points suivants.

| Critère | Apps Script | Montage de ce PRD (gabarit) |
|---|---|---|
| Où sont les données | Dans **un** classeur, celui du propriétaire du script | Dans le Drive de **chaque** utilisateur, ou dans un classeur partagé voulu |
| Qui exécute le code | Les serveurs Google, sous le compte du propriétaire ou de l'utilisateur | Le navigateur de l'utilisateur ; aucun code serveur |
| Mise en place | Aucun projet Cloud à configurer, autorisation intégrée | Projet Google Cloud et identifiant client (une seule fois) |
| Hors ligne, installation sur l'écran d'accueil | Très limité | Application installable, file d'écritures hors ligne |
| Interface | Contrainte par l'iframe d'Apps Script, plus lente | Libre : application web complète |
| Extension à d'autres clients | Un script à dupliquer et à maintenir par classeur | Un seul code ; un schéma par projet |
| Photos, gros volumes, quotas | Quotas d'exécution Apps Script à surveiller (à vérifier) | Quotas par projet Google ; cache côté navigateur |
| Reprise vers un autre fournisseur | Dépendant de Google | Contrat de stockage isolé (variante Microsoft possible) |

À retenir : Apps Script gagne par la simplicité de départ ; le gabarit gagne dès qu'on veut plusieurs clients, une interface soignée, l'usage hors ligne et des données qui restent chez chaque utilisateur.
