# Media kit en direct

Ton media kit public, avec tes stats YouTube, Twitch, TikTok, Instagram et Discord mises à jour automatiquement, et des courbes de croissance.
Hébergé gratuitement sur Cloudflare (Workers + D1). Aucune IA : uniquement les API officielles.

## Comment ça marche

- Toutes les **15 minutes**, Cloudflare interroge chaque API et enregistre les chiffres dans la base D1. C'est cet historique qui dessine les courbes.
- Le **statut live Twitch** (EN LIVE + spectateurs) est vérifié toutes les minutes quand quelqu'un regarde la page.
- Les tokens TikTok, Instagram et Twitch sont **renouvelés automatiquement**.
- Une plateforme en panne n'empêche pas les autres de s'afficher : la page garde le dernier chiffre connu.

| Adresse | Rôle |
|---|---|
| `/` | Le media kit public |
| `/admin?key=TA_CLE_ADMIN` | État de chaque plateforme, boutons « Connecter TikTok / Instagram », relevé manuel |
| `/api/stats?range=30d` | Les données en JSON (`7d`, `30d`, `90d`, `1y`, `all`) |

## Modifier le texte de la page

Bio, photo, thèmes, audience (âge, genre, pays), marques, offres, e-mail : tout est dans **`public/profile.json`**.
Les chiffres des réseaux, eux, se remplissent tout seuls.

## Mise en ligne (une seule fois, environ 15 minutes)

### 1. Créer la base de données

Dans un terminal, dans ce dossier :

```bash
npm install
npx wrangler login                 # ouvre le navigateur pour te connecter à Cloudflare
npx wrangler d1 create mediakit    # affiche un "database_id"
```

Copie le `database_id` affiché dans `wrangler.toml` (à la place de `REMPLACE_PAR_TON_ID_D1`), puis :

```bash
npm run db:init
```

### 2. Renseigner les identifiants publics

Dans `wrangler.toml`, section `[vars]` :

- `YOUTUBE_CHANNEL` : l'ID de ta chaîne (`UC…`) ou ton `@pseudo` YouTube
- `TWITCH_LOGIN` : ton pseudo Twitch
- `DISCORD_GUILD_ID` : l'identifiant de ton serveur (la même valeur que sur Railway)

### 3. Ajouter les secrets

Mêmes noms que sur Railway, copie les valeurs depuis Railway. Chaque commande te demande de coller la valeur :

```bash
npx wrangler secret put ADMIN_KEY            # invente une longue phrase : c'est le mot de passe de /admin
npx wrangler secret put YOUTUBE_API_KEY
npx wrangler secret put TWITCH_CLIENT_ID
npx wrangler secret put TWITCH_CLIENT_SECRET
npx wrangler secret put TIKTOK_CLIENT_KEY
npx wrangler secret put TIKTOK_CLIENT_SECRET
npx wrangler secret put INSTAGRAM_CLIENT_ID
npx wrangler secret put INSTAGRAM_CLIENT_SECRET
npx wrangler secret put DISCORD_TOKEN
```

Tu peux aussi les ajouter dans le tableau de bord Cloudflare : Workers & Pages → mediakit → Paramètres → Variables et secrets (type « Secret »).

### 4. Déployer

```bash
npm run deploy
```

Ton site est en ligne sur `https://mediakit.<ton-compte>.workers.dev`.

### 5. Connecter TikTok et Instagram (une seule fois)

1. Ouvre `https://mediakit.<ton-compte>.workers.dev/admin?key=TA_CLE_ADMIN`. La page affiche les deux **adresses de retour** à déclarer.
2. **TikTok** : sur developers.tiktok.com → ton app → Login Kit, ajoute l'adresse `…/auth/tiktok/callback` et vérifie que les autorisations `user.info.basic`, `user.info.profile` et `user.info.stats` sont cochées. Si l'app est en mode Sandbox, ajoute ton compte TikTok dans « Target users ».
3. **Instagram** : sur developers.facebook.com → ton app → Instagram → « API setup with Instagram login » → Business login settings, ajoute l'adresse `…/auth/instagram/callback`. Si l'app est en mode développement, ajoute ton compte Instagram comme testeur (rôle « Instagram Tester ») et accepte l'invitation dans l'app Instagram.
4. Reviens sur `/admin` et clique sur **Connecter TikTok**, puis **Connecter Instagram**.
5. Clique sur **Faire un relevé maintenant** : chaque plateforme doit afficher « OK ».

C'est fini. Les courbes se remplissent au fil des relevés.

## Déploiement automatique depuis GitHub (optionnel)

Dans Cloudflare : Workers & Pages → mediakit → Paramètres → Build → connecte ton dépôt GitHub.
Chaque modification poussée sur GitHub (par exemple dans `profile.json`) sera mise en ligne automatiquement.

## Tester en local

```bash
cp .dev.vars.example .dev.vars   # puis remplis les valeurs
npm run db:init:local
npm run dev                      # http://localhost:8787
```

## Coût

0 €. Cloudflare Workers gratuit : 100 000 requêtes par jour ; D1 gratuit : 5 Go. Le relevé toutes les 15 minutes représente moins de 1 000 appels par jour, et l'historique pèse quelques Mo par an.
