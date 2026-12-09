# Monorepo Folder Colors

Extension VS Code qui change les couleurs de l'IDE (barre de titre, barre d'état, barre d'activité) selon le **dossier du fichier actif**. Pratique dans un monorepo : un coup d'œil suffit pour savoir dans quel projet on se trouve.

## Installation

```bash
code --install-extension monorepo-folder-colors-0.1.0.vsix
```

Ou dans VS Code : vue Extensions → menu `…` → **Install from VSIX…**

## Configuration

Créez `.vscode/folder-colors.json` à la racine du monorepo (ou lancez la commande **Folder Colors: Ouvrir / créer le fichier de configuration**, qui génère un modèle) :

```jsonc
{
  "areas": ["titleBar", "statusBar", "activityBar"],
  "whenNoMatch": "reset",
  "rules": [
    { "folder": "apps/web",     "color": "#1e88e5", "label": "Web" },
    { "folder": "apps/mobile",  "color": "#8e24aa", "label": "Mobile" },
    { "folder": "services/api", "color": "#e53935", "label": "API" },
    { "folder": "packages/*",   "color": "#43a047", "label": "Packages" }
  ]
}
```

| Clé | Rôle |
|---|---|
| `rules[].folder` | Chemin relatif à la racine du workspace, ou glob : `*` (un segment), `**` (plusieurs segments), `?`, `{a,b}`. |
| `rules[].color` | Couleur hexadécimale `#RRGGBB` ou `#RGB`. La couleur du texte (blanc ou foncé) est choisie automatiquement pour rester lisible. |
| `rules[].label` | Optionnel : nom affiché dans la barre d'état (sinon, le chemin). |
| `areas` | Optionnel : zones à colorer parmi `titleBar`, `statusBar`, `activityBar`, `tabs` (liseré de l'onglet actif), `panelBorder`. Par défaut les trois premières. |
| `whenNoMatch` | Optionnel : `reset` (défaut) remet les couleurs d'origine quand le fichier n'est dans aucun dossier listé (ex. `package.json` racine) ; `keep` garde la dernière couleur. |

Le fichier accepte les commentaires et les virgules finales. Il est rechargé automatiquement à chaque sauvegarde.

Forme courte acceptée aussi :

```json
{ "apps/web": "#1e88e5", "apps/mobile": "#8e24aa" }
```

**Règle la plus spécifique gagnante** : avec `apps/web` et `apps/web/legacy`, un fichier de `apps/web/legacy/…` prend la couleur de `apps/web/legacy`. À profondeur égale, la première règle du fichier gagne.

**Sans fichier JSON**, les règles peuvent aussi être mises dans le réglage `folderColors.rules` (même format que `rules`).

**Multi-root** (`.code-workspace`) : chaque dossier racine lit son propre fichier, et un motif peut aussi commencer par le nom du dossier racine (ex. `front/src`).

## Commandes

- **Folder Colors: Ouvrir / créer le fichier de configuration** (aussi au clic sur l'étiquette dans la barre d'état)
- **Folder Colors: Recharger la configuration**
- **Folder Colors: Restaurer les couleurs d'origine**
- **Folder Colors: Activer / désactiver** (désactiver restaure les couleurs d'origine)

## Comment ça marche

L'extension écrit dans `workbench.colorCustomizations` au niveau **workspace**, c'est-à-dire dans `.vscode/settings.json` (ou dans le `.code-workspace`). Vos réglages utilisateur et votre thème ne sont pas touchés.

- Avant la première écriture, les valeurs déjà présentes pour les clés gérées sont sauvegardées ; la commande *Restaurer* (ou la désactivation) les remet en place. Les autres clés de `colorCustomizations` sont conservées.
- Les panneaux sans fichier (Output, réglages, terminal) et les fichiers hors workspace ne changent pas la couleur.
- Les couleurs restent en place à la fermeture de VS Code (pas de clignotement au démarrage).

> ⚠️ `.vscode/settings.json` est modifié à chaque changement de dossier. S'il est versionné, ajoutez-le au `.gitignore` ou validez seulement vos autres changements, pour ne pas imposer vos couleurs à l'équipe. Le fichier `folder-colors.json`, lui, peut être partagé.

## Développement

```bash
npm install
npm run compile   # compile src/ vers out/
npm run package   # produit le .vsix
```

Pour tester : ouvrir ce dossier dans VS Code et lancer **F5** (Extension Development Host), puis ouvrir le dossier `example/`.
