# Test réel rapide : contrôle à réception, deux comptes Google

But : vérifier en 30 à 40 minutes ce que le mode démo ne peut pas prouver : la vraie connexion Google, la création du dossier et du classeur, le partage du dossier, l'invitation par lien, et surtout **l'envoi d'une photo par une personne invitée**.

Pas besoin de GitHub ni de mise en ligne : tout se joue sur votre ordinateur, à l'adresse `http://localhost:5173`.

## Ce qu'il vous faut
- **Deux comptes Google** : A (le pilote) et B (le responsable). Des comptes gmail.com conviennent.
- **Deux navigateurs séparés** (ou deux profils) pour ne pas mélanger les sessions : par exemple Edge pour A et Chrome pour B.
- Node.js installé.

## Partie 1 : préparer Google Cloud (10 à 15 minutes, une seule fois)
Connecté avec le compte A, sur https://console.cloud.google.com :
1. **Créer un projet** (nom libre : « Test controles »).
2. **Activer deux API** : « Google Drive API » et « Google Sheets API » (menu « API et services » > « Bibliothèque »).
3. **Écran de consentement OAuth** :
   - type d'utilisateur **Externe**, nom de l'application, votre e-mail de contact ;
   - ajouter les scopes `.../auth/drive.file` et `.../auth/spreadsheets` ;
   - dans **Utilisateurs de test**, ajouter **les adresses de A et de B**. Sans cela, Google refusera la connexion.
4. **Identifiants > Créer des identifiants > ID client OAuth > Application Web** :
   - origine JavaScript autorisée : `http://localhost:5173` ;
   - copier l'**ID client** obtenu. Aucun secret n'est à récupérer.

## Partie 2 : lancer l'application (5 minutes)
Ouvrir un terminal **dans le dossier `kit-gabarit/template`** (PowerShell : `cd` vers ce dossier) :
```
npm install
Copy-Item .env.example .env
```
(Dans l'ancien invite de commandes, c'est `copy .env.example .env`.)
Ouvrir `.env` et renseigner `VITE_GOOGLE_CLIENT_ID=<votre ID client>`. Puis :
```
npm run dev
```
**Laisser ce terminal ouvert** : si on le ferme, le site disparaît. Le terminal doit afficher une ligne `Local: http://localhost:5173/`. Ouvrir alors cette adresse (si un autre port est affiché, par exemple 5174, utiliser celui-là, et déclarer aussi cette origine dans Google Cloud). Pour ne tester que la réception, ne vous servez que de l'onglet « Contrôle à réception ».

Si le navigateur bloque la fenêtre de connexion, autorisez les pop-ups pour localhost.

### Si la page ne s'affiche pas
| Symptôme | Cause probable | Solution |
|---|---|---|
| « Impossible de se connecter à localhost » | Le serveur n'est pas lancé ou le terminal a été fermé | Relancer `npm run dev` dans `kit-gabarit/template` et laisser le terminal ouvert |
| `npm` n'est pas reconnu | Node.js absent | Installer Node.js (version LTS), rouvrir le terminal |
| `Missing script: "dev"` | Mauvais dossier | Se placer dans `kit-gabarit/template`, pas dans `kit-gabarit` |
| Le terminal affiche un autre port | 5173 déjà pris | Utiliser le port affiché, et l'ajouter aux origines autorisées dans Google Cloud |
| La page s'ouvre mais « VITE_GOOGLE_CLIENT_ID manquant » après un clic sur « Se connecter » | `.env` absent ou vide | Créer `.env` à la racine de `template`, renseigner l'ID, relancer `npm run dev` |

Pour vérifier le site avant toute configuration Google, ajouter `?demo` à l'adresse (`http://localhost:5173/?demo`) : un bouton « Essayer en mode démo » apparaît.

## Partie 3 : le scénario (15 minutes)
À chaque étape, notez **réussi** ou **échoué** (et le message affiché).

| # | Qui | Action | Résultat attendu |
|---|---|---|---|
| 1 | A | « Se connecter avec Google ». Un avertissement « application non vérifiée » est normal : « Paramètres avancés » puis « Continuer ». | Connexion réussie, A arrive dans l'application (rôle pilote) |
| 2 | A | Dans Google Drive : un dossier « Contrôles qualité » existe, avec le classeur dedans. Ouvrir le classeur. | Onglets Hygiene, Hygiene lignes, Reception, Reception lignes, Personnes, Actions |
| 3 | A | Onglet « Équipe » : ajouter B (nom, adresse, rôle **Responsable d'actions**) | B apparaît dans la liste |
| 4 | A | « Ouvrir le dossier dans Drive » > « Partager » > ajouter l'adresse de B en **Éditeur** (le bouton « Copier les adresses » aide) | Dossier partagé |
| 5 | A | « Contrôle à réception » : saisir un contrôle avec un écart (par exemple température 6,5 °C, décrire l'écart), valider | Contrôle enregistré, détail ouvert |
| 6 | A | Dans le détail, « Créer une action » sur l'écart, responsable B, échéance proche | Action créée |
| 7 | A | « Équipe » > « Copier le lien », l'envoyer à B (ou le coller dans le navigateur de B) | Lien copié |
| 8 | B | Dans l'autre navigateur, ouvrir le lien, se connecter avec le compte B | B arrive sur **Mes actions** et voit l'action. Un seul onglet visible. |
| 9 | B | Ouvrir l'action, « Ajouter une preuve (photo) » (n'importe quelle image), puis écrire un commentaire et « Marquer comme faite » | Statut « Fait » |
| 10 | A | Actualiser : « Suivi » > « À vérifier », ouvrir l'action, **« Voir la preuve »** | La photo de B s'ouvre pour A. **C'est l'étape décisive.** |
| 11 | A | « Valider la clôture » | Statut « Vérifiée » |

## Comment lire les résultats
- **Étape 8 échoue** (« classeur non accessible ») : le partage de l'étape 4 n'est pas fait ou pas en « Éditeur ». Vérifier l'adresse de B.
- **Étape 8 : « adresse absente de la liste »** : B n'est pas ajoutée dans l'équipe (étape 3), ou l'adresse diffère.
- **Étape 9 : la photo ne part pas** : noter le message exact.
- **Étape 10 : la photo s'ouvre** : le dépôt dans le dossier partagé, ou le repli, fonctionne. Pour savoir lequel, ouvrir le dossier « Contrôles qualité » de A dans Drive : la photo y figure-t-elle ? Si oui, le dossier d'équipe fonctionne. Sinon, regarder le Drive de B : la photo s'y trouve, et le repli a joué.
- **Étape 10 : « Accès refusé » à l'ouverture de la photo** : les deux méthodes de partage ont échoué. Les solutions de repli sont dans le PRD, section 7.5.

## À me renvoyer
Pour chaque étape : réussi ou échoué, plus le message d'erreur exact s'il y en a un, et pour l'étape 10 : où se trouve la photo (Drive de A ou de B). Avec cela, je corrige ou j'adapte le point qui coince.

## Après le test
Pour repartir de zéro : dans Drive, supprimer le dossier « Contrôles qualité » de A (et celui éventuel de B), vider la corbeille, et dans le navigateur de B, effacer les données du site `localhost:5173`.

## Résultat du test du 19 décembre 2026 (deux comptes Gmail, local)
Scénario joué jusqu'au bout, sans erreur : connexion de A et de B, dossier et classeur créés, partage du dossier et lien d'invitation, action visible chez B, photo de l'écart en miniature chez B, **preuve déposée par B dans le dossier d'équipe de A, ouverte par A sans difficulté**.
Défaut trouvé et corrigé : la photo prise lors du contrôle n'était pas transmise à l'action (colonne « Photo de l'écart » ajoutée).
**Non testé** : site publié (hors `localhost`), expiration du jeton, tablette, réseau coupé en cours de saisie.
