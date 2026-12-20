# Tabi (旅) — Application Japon (iPhone, iPad, Mac)

Application Web Progressive (PWA) hébergée gratuitement sur **GitHub Pages**, sans Xcode ni Terminal, avec **synchronisation confidentielle via Token GitHub** (exactement sur le principe *Coquille vide publique + Données privées séparées*).

## Déploiement en 2 minutes

1. Crée un nouveau dépôt sur ton compte GitHub (ex. `tabi`).
2. Glisse-dépose tous les fichiers de ce dossier à la racine du dépôt (`index.html`, `manifest.json`, `sw.js`, `css/`, `js/`, `data/`, `icons/`) et valide (*Commit changes*).
3. Dans ton dépôt GitHub, ouvre **Settings → Pages** :
   - **Source** : *Deploy from a branch*
   - **Branch** : `main` / `/ (root)` → **Save**.
4. Ouvre ton lien `https://<ton-pseudo>.github.io/tabi/` :
   - **Sur iPhone & iPad (Safari)** : bouton *Partager* → **Sur l'écran d'accueil** (icône dédiée + plein écran natif).
   - **Sur Mac (Safari)** : menu *Fichier* → **Ajouter au Dock...**.
5. Dans l'app, clique sur **⚙️ Synchro** :
   - Colle ton **Personal Access Token GitHub** (mode *Gist Secret* = uniquement le Token requis, ou mode *Dépôt Privé*).
   - Clique sur **📥 Importer & Fusionner un JSON** et sélectionne `japan_visits_2024.json` : tes 115 visites s'affichent sur la carte et se synchronisent en privé !
