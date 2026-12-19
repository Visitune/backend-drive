# Checklist OAuth (Google)

## Console Google Cloud (une fois par app)
1. Créer un projet (ou en réutiliser un) ; activer **Google Drive API** et **Google Sheets API**.
2. **Écran de consentement OAuth** : type *Externe*, nom de l'app, e-mail de contact, domaine autorisé. Ajouter les scopes :
   - `https://www.googleapis.com/auth/drive.file` (non sensible)
   - `https://www.googleapis.com/auth/spreadsheets` (**sensible**)
   - `openid email profile`
3. Statut **Test** : jusqu'à 100 comptes à déclarer comme *utilisateurs de test* (sinon refus). Statut **Production** + scope sensible : **vérification Google** (vidéo de démo, politique de confidentialité, quelques semaines).
4. **Identifiants → ID client OAuth → Application Web** :
   - Origines JavaScript autorisées : `http://localhost:5173`, `https://<user>.github.io` (le chemin `/repo/` ne se met PAS dans l'origine).
   - Copier l'ID client dans `.env` : `VITE_GOOGLE_CLIENT_ID=...`.
5. Aucun secret client n'est nécessaire (flux navigateur, jeton implicite via Google Identity Services).

## Pour éviter la vérification
Rester sur `drive.file` seul et laisser l'utilisateur **désigner** son classeur avec Google Picker : l'app ne voit que les fichiers qu'elle a créés ou que l'utilisateur lui a ouverts.

## Microsoft (Entra ID)
1. Entra ID → Inscriptions d'applications → Nouvelle : comptes *dans cet annuaire* (client unique) ou *multi-locataires*.
2. Plateforme **Application à page unique** ; URI de redirection : `http://localhost:5173` et l'URL de production.
3. Autorisations Graph déléguées : `User.Read`, `Files.ReadWrite.AppFolder` (ou `Files.ReadWrite`). Faire **consentir l'administrateur** du client si sa politique l'exige (c'est un point à faire valider par la DSI).
4. `.env` : `VITE_MS_CLIENT_ID`, `VITE_MS_TENANT_ID` (ou `common`).

## Connexion : Firebase Auth ou Google Identity Services
- **GIS** (gabarit) : script `accounts.google.com/gsi/client`, `initTokenClient`, `requestAccessToken()` depuis un clic. Seul l'ID client OAuth est requis.
- **Firebase Auth** (Carnet Km) : projet Firebase, Authentication > Google activé, **domaines autorisés** = `<compte>.github.io`, `firebaseConfig` (valeurs publiques) dans `.env`, `provider.addScope(...)` puis `signInWithPopup`, jeton via `GoogleAuthProvider.credentialFromResult(res)?.accessToken`.
- Dans les deux cas : jeton d'environ 1 h, pas de refresh token navigateur.

## Déploiement : variables de build
`VITE_GOOGLE_CLIENT_ID` n'est pas un secret : le mettre en **variable de dépôt** (Settings > Secrets and variables > Actions > Variables). Le workflow du gabarit la lit via `vars.*`.
