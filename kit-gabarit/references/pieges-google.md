# Pièges Google (Drive + Sheets) — retours de Carnet Km

| Piège | Symptôme | Parade |
|---|---|---|
| Jeton d'1 h sans refresh | « Session expirée » au milieu d'un trajet | Jeton en mémoire ; renouvellement silencieux GIS ; brouillon local ; `AuthExpiredError` |
| Scope `generative-language` nu | `invalid_scope` au consentement | Utiliser `generative-language.retriever`; `cloud-platform` est refusé par cet endpoint |
| Scope sensible `spreadsheets` | Écran « application non vérifiée », 100 testeurs max | `drive.file` + Picker, ou lancer la vérification |
| Suppression par n° de ligne | Mauvaise ligne supprimée après tri manuel | Retrouver la ligne par `id` juste avant `deleteDimension` |
| Dates selon la locale | Jour/mois inversés | `valueRenderOption=UNFORMATTED_VALUE` en lecture ; écrire en ISO avec `USER_ENTERED` |
| Décimales françaises | « 12,5 » lu comme texte | Parser tolérant (`replace(',', '.')`, espaces retirés) |
| `drive.file` ne voit que ses fichiers | Classeur créé à la main introuvable | Identifier par `appProperties` ; ouvrir un classeur existant par ID n'est possible qu'avec `spreadsheets` ou Picker |
| Doublons de classeur | 2 classeurs « Suivi » après une course | Verrou de promesse (une seule init à la fois) ; choisir le plus rempli ; proposer de basculer |
| Quotas Sheets | 429 en rafale | Regrouper (`batchGet`, `batchUpdate`) ; pas d'appel par frappe de touche |
| Service worker et API | Réponses d'API en cache périmé | Ne jamais intercepter `googleapis.com` |
| Popup bloquée sur mobile | Connexion « annulée » | Déclencher l'ouverture depuis un clic utilisateur ; message d'aide pop-ups |
| Clé/quota Gemini | Facturation sur le projet de l'auteur | Décider explicitement : jeton de l'utilisateur, ou proxy ; ne pas coder un projet de quota en dur sans l'assumer |
| Suppression d'un fichier Drive | Lien photo mort dans le Sheet | Archiver plutôt que supprimer ; documenter que les photos sont conservées |
| `.env` modifié, page inchangée | « VITE_GOOGLE_CLIENT_ID manquant » après avoir renseigné l'ID | Vite ne relit pas `.env` en route : arrêter puis relancer `npm run dev`, recharger la page (Ctrl+Maj+R) |
| Erreur WebSocket Vite dans la console | « failed to connect to websocket » | Sans gravité (rechargement automatique seulement) : onglet resté ouvert sur un ancien serveur, recharger |
| Origine non déclarée | Connexion refusée, erreur d'origine | Déclarer exactement `http://localhost:<port>` (sans `/` final) ; un autre port ou `127.0.0.1` est une autre origine ; attendre quelques minutes après modification |
| Écran de consentement en mode test | « Accès bloqué » pour une adresse | Ajouter l'adresse dans « Utilisateurs test » (100 au plus) ; « non vérifiée » est normal : « Paramètres avancés », « Continuer » |
| Photo du contrôle absente de l'action | Le responsable ne voit pas la photo de l'écart | Copier l'URL de la photo dans l'action à sa création (colonne « Photo de l'écart ») ; le responsable n'a pas accès à l'onglet des contrôles |
| Miniature d'un fichier Drive | Lien seul peu parlant | `<img src="https://drive.google.com/thumbnail?id=<id>&sz=w600">` : repose sur la session Google du navigateur ; garder le lien texte en repli si l'image ne charge pas |
