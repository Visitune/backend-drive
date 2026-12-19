# Backend Drive

*Vos données, votre Drive (BYOD, « bring your own data »).*

**Applications dont les données restent chez l'utilisateur (Google Drive + Sheets).**

Kit pour comprendre, présenter et décliner une famille d'applications : une page web installable (PWA) qui écrit les données **dans le Drive de l'utilisateur** (un classeur Google Sheets, un dossier de photos), sans serveur ni base de données.

Validé en réel en local avec deux comptes Gmail (décembre 2026). Ce qui reste à valider est indiqué dans chaque document.

## Par où commencer

| Je veux… | Ouvrir |
|---|---|
| Comprendre le principe et le présenter | [`index.html`](index.html) : présentation (un seul fichier, s'ouvre dans le navigateur, flèches pour avancer) |
| Voir le besoin, l'architecture, les rôles, les risques, les deux voies d'accès des clients | [`PRD.md`](PRD.md) (voir la section 11.1) |
| Refaire le test réel avec deux comptes Google | [`kit-gabarit/TEST-REEL.md`](kit-gabarit/TEST-REEL.md) |
| Configurer Google Cloud pas à pas | [`kit-gabarit/references/checklist-oauth.md`](kit-gabarit/references/checklist-oauth.md) |
| Connaître les pièges rencontrés | [`kit-gabarit/references/pieges-google.md`](kit-gabarit/references/pieges-google.md) |
| La méthode complète, quand l'utiliser ou non | [`kit-gabarit/SKILL.md`](kit-gabarit/SKILL.md) |
| Le code de départ d'une nouvelle application | [`kit-gabarit/template/`](kit-gabarit/template/README.md) |

## Essayer l'application sans rien configurer

```
cd kit-gabarit/template
npm install
npm run dev
```
Puis ouvrir `http://localhost:5173/?demo` : le mode démo fonctionne sans compte Google.
Pour la vraie connexion : copier `.env.example` en `.env` (`Copy-Item .env.example .env` sous PowerShell), renseigner `VITE_GOOGLE_CLIENT_ID`, relancer `npm run dev`.

## Pour un client

1. Poser la question de cadrage : a-t-il Google Workspace ou Microsoft 365, et une DSI qui doit valider ?
2. Choisir la voie d'accès (comptes Gmail dédiés, ou comptes de l'entreprise) : PRD §11.1.
3. Copier `kit-gabarit/template/` dans un **dépôt privé propre au client** ; seul `app.schema.ts` (et `schemas/`) change.

## Confidentialité de ce dépôt

Ce dépôt ne contient aucun secret. L'identifiant client Google est public par nature ; il reste de toute façon dans un fichier `.env` local, exclu du dépôt. Ne jamais y déposer le schéma ou les données d'un client.
