# Media kit Flowpy : stats en direct

Ton media kit public, avec tes stats YouTube, Twitch, TikTok, Instagram et Discord mises à jour automatiquement, et des courbes de croissance.
Il tourne comme un **service de ton projet Railway existant** et réutilise ta base Postgres. Aucune IA : uniquement les API officielles.

## Comment ça marche

- Toutes les **15 minutes**, le service interroge chaque API et enregistre les chiffres dans ta base Postgres, dans deux tables `mediakit_snapshots` et `mediakit_kv`. Il ne touche jamais aux tables de ton bot. C'est cet historique qui dessine les courbes.
- Le **statut live Twitch** (EN LIVE + spectateurs) est vérifié chaque minute quand quelqu'un regarde la page.
- Les tokens TikTok, Instagram et Twitch sont **renouvelés automatiquement** et stockés en base.
- Une plateforme en panne n'empêche pas les autres de s'afficher.

| Adresse | Rôle |
|---|---|
| `/` | Le media kit public |
| `/admin?key=TON_ADMIN_KEY` | État de chaque plateforme, boutons « Connecter TikTok / Instagram », relevé manuel |
| `/api/stats?range=30d` | Les données en JSON (`7d`, `30d`, `90d`, `1y`, `all`) |

## Ajouter le service dans ton projet Railway

### 1. Créer le service

Dans ton projet Railway (celui de ton bot) : **+ Create** (ou « + New ») → **GitHub Repo** → choisis `Flowpy_Cataplexie_Stats`.
Railway détecte Node.js et lance `npm start` tout seul.

### 2. Les variables

Ouvre le nouveau service → onglet **Variables** → **Raw Editor**, et colle ceci en remplaçant `NOM_DU_BOT` par le nom exact de ton service actuel (celui de ta capture) et `Postgres` par le nom de ta base s'il est différent :

```
DATABASE_URL=${{Postgres.DATABASE_URL}}
ADMIN_KEY=invente-une-longue-phrase-secrete
YOUTUBE_API_KEY=${{NOM_DU_BOT.YOUTUBE_API_KEY}}
TWITCH_CLIENT_ID=${{NOM_DU_BOT.TWITCH_CLIENT_ID}}
TWITCH_CLIENT_SECRET=${{NOM_DU_BOT.TWITCH_CLIENT_SECRET}}
TIKTOK_CLIENT_KEY=${{NOM_DU_BOT.TIKTOK_CLIENT_KEY}}
TIKTOK_CLIENT_SECRET=${{NOM_DU_BOT.TIKTOK_CLIENT_SECRET}}
INSTAGRAM_CLIENT_ID=${{NOM_DU_BOT.INSTAGRAM_CLIENT_ID}}
INSTAGRAM_CLIENT_SECRET=${{NOM_DU_BOT.INSTAGRAM_CLIENT_SECRET}}
DISCORD_TOKEN=${{NOM_DU_BOT.DISCORD_TOKEN}}
DISCORD_GUILD_ID=${{NOM_DU_BOT.DISCORD_GUILD_ID}}
```

Les `${{...}}` sont des **références** : le service lit les valeurs de ton bot, rien n'est recopié. Si tu changes un token dans le bot, le media kit suit.
`ADMIN_KEY` est le mot de passe de la page `/admin` : invente une longue phrase.

Si tu n'utilises pas de Postgres « Railway » mais un `DATABASE_URL` externe, mets plutôt `DATABASE_URL=${{NOM_DU_BOT.DATABASE_URL}}`.

### 3. L'adresse publique

Service → **Settings** → **Networking** → **Generate Domain**. Tu obtiens une adresse du type `https://flowpy-cataplexie-stats-production.up.railway.app`.
Tu peux aussi y brancher ton propre nom de domaine.

### 4. Connecter TikTok et Instagram (une seule fois)

1. Ouvre `https://TON-ADRESSE/admin?key=TON_ADMIN_KEY`. La page affiche les deux **adresses de retour**.
2. **TikTok** : sur developers.tiktok.com → ton app → Login Kit, ajoute l'adresse `…/auth/tiktok/callback`, et vérifie que `user.info.basic`, `user.info.profile` et `user.info.stats` sont activés. Si l'app est en Sandbox, ajoute ton compte TikTok dans « Target users ».
3. **Instagram** : sur developers.facebook.com → ton app → Instagram → « API setup with Instagram login » → Business login settings, ajoute l'adresse `…/auth/instagram/callback`. Si l'app est en mode développement, ajoute ton compte comme « Instagram Tester » et accepte l'invitation dans l'app Instagram.
4. Reviens sur `/admin` → **Connecter TikTok**, puis **Connecter Instagram**.
5. **Faire un relevé maintenant** : chaque plateforme doit afficher « OK ».

## Modifier la page

Bio, photo, thèmes, liens, audience (âge, genre, pays), marques, offres, e-mail : tout est dans **`public/profile.json`**.
Chaque modification poussée sur GitHub est redéployée automatiquement par Railway.

Variables optionnelles : `YOUTUBE_CHANNEL` (par défaut ta chaîne `UCjotS7_SP6tr8ciV7mr1Pgw`), `TWITCH_LOGIN` (par défaut `flowpy_cataplexie`), `COLLECT_EVERY_MIN` (par défaut 15), `PUBLIC_URL` (si tu utilises ton propre domaine).

## Tester en local

```bash
npm install
cp .env.example .env   # puis remplis les valeurs
npm run dev            # http://localhost:3000
```

## Coût

Un petit service Node (quelques dizaines de Mo de mémoire) : en général de l'ordre de 1 à 3 $ par mois sur Railway, inclus dans le crédit du plan Hobby si ton bot consomme peu. L'historique pèse quelques Mo par an dans Postgres. Les API sont gratuites.
