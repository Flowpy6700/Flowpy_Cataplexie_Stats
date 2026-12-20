# Media kit Flowpy : stats en direct

Ton media kit public, avec tes stats YouTube, Twitch, TikTok, Instagram et Discord mises à jour automatiquement, et des courbes de croissance.
Il tourne comme un **service de ton projet Railway existant** et réutilise ta base Postgres. Aucune IA : uniquement les API officielles.

## Comment ça marche

- Toutes les **15 minutes**, le service interroge chaque API et enregistre les chiffres dans ta base Postgres, dans deux tables `mediakit_snapshots` et `mediakit_kv`. Il ne touche jamais aux tables de ton bot. C'est cet historique qui dessine les courbes.
- Le **statut live Twitch** (EN LIVE + spectateurs) est vérifié chaque minute quand quelqu'un regarde la page.
- Les tokens TikTok, Instagram, Twitch et Google sont **renouvelés automatiquement** et stockés en base.
- Pour chaque plateforme, la page montre les **dernières publications** (YouTube : 10 dernières vidéos et 10 derniers Shorts sur deux lignes séparées, chacune avec un sélecteur « Récentes / Top » (les Shorts s'ouvrent sur Top), un bloc « Records » (meilleure vidéo, meilleur Short, taux d'engagement) à la place des moyennes sur 10 vidéos, qui affiche les 10 plus vues de la chaîne, classement recalculé une fois par jour ; Twitch : une ligne « Derniers lives » avec les 10 dernières rediffusions (sans extraits ni uploads) ; TikTok : une ligne « Derniers TikTok » avec un sélecteur « Récentes / Top » (Top = les 10 plus vus) ; Instagram : une ligne « Derniers posts » (photos et carrousels) et une ligne « Derniers Reels » en dessous, 10 de chaque, chacune avec un sélecteur « Récentes / Top » (Top = les 10 avec le plus de j’aime, l’API ne donnant pas les vues) ; classements TikTok et Instagram recalculés une fois par jour) avec vues, j'aime et commentaires, et en tire des **moyennes** et un **taux d'engagement**.
- **Abonnés YouTube exacts** : l'API publique arrondit à 3 chiffres (1 243 → 1 240). Une fois YouTube connecté dans l'admin, le service lit YouTube Analytics (abonnés gagnés − perdus depuis la création) et affiche le chiffre exact s'il tombe dans la fourchette de l'arrondi public ; sinon il garde l'arrondi.
- **Courbe des abonnés YouTube** : au-delà de 24 h, elle vient de l'historique jour par jour de YouTube Analytics (gagnés − perdus, cumulés depuis la création de la chaîne, mis en cache 6 h), et se termine sur le chiffre exact du dernier relevé. Elle montre donc toute ta croissance, pas seulement depuis la mise en ligne du site. La vue « 24 h » garde les relevés du site.
- **Courbes Twitch, Instagram et Discord** : même principe, au-delà de 24 h, avec l'historique que chaque API donne (mis en cache 6 h) :
  - **Twitch** : la date de follow de chacun de tes followers actuels, cumulée jour par jour. Demande de cliquer une fois sur « Connecter Twitch » dans l'admin (autorisation `moderator:read:followers`). Les personnes qui se sont désabonnées n'apparaissent plus, donc le passé peut être un peu sous la réalité.
  - **Instagram** : les nouveaux abonnés jour par jour sur les **30 derniers jours** seulement (limite de l'API), retirés du total actuel pour remonter le temps. Demande l'autorisation `instagram_business_manage_insights` : reconnecte Instagram depuis l'admin.
  - **Discord** : la date d'arrivée de chaque membre actuel, cumulée. Demande l'intent **Server Members** du bot (Discord Developer Portal → ton app → Bot → Privileged Gateway Intents → Server Members Intent).
  - **TikTok** : l'API ne donne aucun historique ; la courbe se construit avec les relevés du site.
  Quand la courbe est plus courte que la période choisie, une ligne sous le graphique indique depuis quand elle remonte.
- Tant que TikTok ou Instagram ne sont pas connectés, les **chiffres saisis à la main** dans l'admin s'affichent à leur place (sans courbe ni publications).
- Une plateforme en panne n'empêche pas les autres de s'afficher.
- **Formulaire « Travaillons ensemble »** : le bouton « Me contacter » (et « Envoyer un message » en bas de page) ouvre une fenêtre où un studio laisse son nom, son studio, son e-mail, un budget facultatif et les détails du projet. Sur mobile, un bouton « Me contacter » reste fixé en bas de l’écran tant que la section Contact n’est pas visible. Les messages sont gardés en base (table `mediakit_messages`) et listés dans `/admin/messages`, avec un bouton « Répondre » qui ouvre ton e-mail. Anti-spam : un champ piège invisible et 5 messages par heure au maximum depuis une même adresse. Si `DISCORD_WEBHOOK_URL` est défini, chaque message est aussi posté dans ce salon Discord.
- **Accroche et accessibilité** : la bio s'affiche en deux paragraphes (un saut de ligne vide dans la bio les sépare ; sinon le site coupe à la fin de phrase la plus proche du milieu), l'e-mail de partenariat est un bouton, et les zones cliquables (réseaux, chiffres d'audience, FR/EN, son) font 44 px de haut au minimum, comme le recommandent les règles d'accessibilité sur mobile. Les logos des studios ont un texte alternatif. Les onglets de plateformes portent le nom de la plateforme (YouTube, Twitch, TikTok, Instagram, Discord AFK TV), l'identifiant reste en infobulle et sous le titre du panneau. Les bandeaux de statut parlent aux studios, pas à un outil de suivi : « +4 abonnés (+0,3 %) sur 30 jours », « Chiffres YouTube officiels, au 6 déc. », « Sur les 30 derniers jours ». Les titres de section (studios, audience, offres) sont des titres de niveau 2, dans l'ordre. Le titre des studios (« Ils m'ont fait confiance ») n'a plus de petit libellé au-dessus : le titre se suffit à lui-même. Les logos des studios ont une ombre portée noire et douce (discrète sur le fond sombre) pour uniformiser des images de styles très différents ; ils gardent leurs couleurs d'origine. Les polices Google (Poppins et celle du thème) se chargent sans bloquer l'affichage de la page (`preload`, avec repli `noscript`). Le contour du chiffre principal est calculé à partir de la couleur d'accent du thème (`color-mix`), il suit donc les autres thèmes.
- **Deux langues** : un bouton FR / EN en haut à droite. Sans choix, la page suit la langue du navigateur, puis retient le dernier choix. Les textes de la page, les chiffres (1,240 / 1 240) et les dates s'adaptent ; les tags du sélecteur sont traduits automatiquement, la bio anglaise se règle dans l'admin.

| Adresse | Rôle |
|---|---|
| `/` | Le media kit public (en français ou en anglais selon la langue du navigateur) |
| `/?lang=en` | Le media kit en anglais, à envoyer aux studios étrangers (`/?lang=fr` pour le français) |
| `/admin?key=TON_ADMIN_KEY` | État de chaque plateforme, boutons « Connecter TikTok / Instagram / YouTube », relevé manuel |
| `/admin/messages?key=TON_ADMIN_KEY` | Les messages reçus par le formulaire « Me contacter » : répondre ou supprimer |
| `/confidentialite` et `/conditions` | Pages publiques (politique de confidentialité, conditions d'utilisation), écrites dans `src/legal.js`. Google les demande pour publier l'application OAuth ; à mettre à jour si le site collecte autre chose (cookies, mesure d'audience, nouvelle plateforme). |
| `/admin/video?key=TON_ADMIN_KEY` | **Stats d'une vidéo** pour décider d'une promotion YouTube et mesurer son effet : vues, heures, durée moyenne, abonnés gagnés (et pour 1000 vues, comparés à la chaîne sur 90 jours), part de vues de publicité, sources de trafic, vues par jour. Avec le jour de lancement et la dépense (en €, à lire dans Google Ads), elle calcule l'avant / pendant, le coût par abonné et par heure regardée. Elle utilise YouTube Analytics : si la connexion Google a expiré (jetons de 7 jours en mode test), reconnecte-la avec « Connecter YouTube ». Un bloc « Résumé à copier » donne tout en texte. |
| `/admin/profile?key=TON_ADMIN_KEY` | Modifier le profil : nom, localisation, tags, bio, studios partenaires, chiffres manuels |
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
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
DISCORD_WEBHOOK_URL=
```

`GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` sont facultatifs : ils servent au nombre exact d'abonnés YouTube (voir l'étape 4).
`DISCORD_WEBHOOK_URL` est facultatif : l'adresse d'un webhook Discord (Paramètres du salon → Intégrations → Webhooks → Copier l'URL) pour être prévenu à chaque message du formulaire.

Les `${{...}}` sont des **références** (elles ne marchent qu'entre services du **même projet** Railway) : le service lit les valeurs de ton bot, rien n'est recopié. Si tu changes un token dans le bot, le media kit suit.
`ADMIN_KEY` est le mot de passe de la page `/admin` : invente une longue phrase.

Si tu n'utilises pas de Postgres « Railway » mais un `DATABASE_URL` externe, mets plutôt `DATABASE_URL=${{NOM_DU_BOT.DATABASE_URL}}`.

### 3. L'adresse publique

Service → **Settings** → **Networking** → **Generate Domain**. Tu obtiens une adresse du type `https://flowpy-cataplexie-stats-production.up.railway.app`.
Tu peux aussi y brancher ton propre nom de domaine.

### 4. Connecter TikTok, Instagram et YouTube (une seule fois)

1. Ouvre `https://TON-ADRESSE/admin?key=TON_ADMIN_KEY`. La page affiche les trois **adresses de retour**. Si la clé contient `&`, `#`, `?`, `%` ou `+`, change-la : ces caractères cassent l'adresse.
2. **TikTok** : sur developers.tiktok.com → ton app (ou sa **Sandbox**, qui a ses propres réglages) → produits **Login Kit** et **Display API**. Dans Login Kit, ajoute l'adresse `…/auth/tiktok/callback`. Les scopes doivent être `user.info.basic`, `user.info.profile`, `user.info.stats` et `video.list` (sinon TikTok refuse la connexion). En Sandbox, ajoute ton compte dans « Target users ». Clique sur **Apply changes**.
3. **Instagram** : sur developers.facebook.com → ton app → Instagram → « Configuration de l'API avec la connexion Instagram » → étape « Configurez la connexion professionnelle Instagram » → **Paramètres de connexion professionnelle**, ajoute l'adresse `…/auth/instagram/callback` et enregistre. Le compte Instagram doit être **professionnel** (Créateur ou Entreprise). Si l'app est en mode développement, ajoute ton compte comme « Instagram Tester » et accepte l'invitation dans l'app Instagram.
4. **YouTube (facultatif, chiffre exact)** : sur console.cloud.google.com, dans ton projet, active **YouTube Analytics API**, puis crée un **ID client OAuth** de type « Application Web » avec l'adresse de retour `…/auth/youtube/callback`. Colle l'ID client et le code secret dans `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`. Mets l'écran de consentement en **production** (en mode test, Google coupe l'accès au bout de 7 jours) ; à la connexion, Google affiche « application non validée » → Paramètres avancés → Continuer.
5. **Twitch (facultatif, courbe des followers)** : sur dev.twitch.tv/console → ton application → **OAuth Redirect URLs**, ajoute `…/auth/twitch/callback` (l'adresse du bot reste en place) et enregistre.
6. Reviens sur `/admin` → **Connecter TikTok**, **Connecter Instagram**, **Connecter YouTube (abonnés exacts)**, **Connecter Twitch (courbe des followers)**.
7. **Faire un relevé maintenant** : chaque plateforme doit afficher « OK ».

## Thèmes de couleurs (tester, comparer, appliquer)

Les couleurs du site sont des variables CSS (`--bg`, `--tile`, `--ink`, `--accent`, `--accent2`…, définies par défaut dans `public/base.css`). Les thèmes sont dans `src/themes.js` : une palette par thème (fond, cartes, texte, deux accents, police des titres), dont le code déduit toutes les variables. Le thème par défaut est **« Néon électrique »** (choisi par Flowpy parmi les favoris). Le thème **« Actuel · rose pastel »** reproduit exactement les couleurs d'origine : il reste toujours disponible pour revenir en arrière (`/?theme=actuel`, ou « Appliquer sur le site » dans l'admin, qui garde le choix en base et passe devant le thème par défaut). Les vingt autres viennent de la charte graphique : dix tirées de l'analyse de tes miniatures, dix « pistes bleues » qui mettent le bleu en vedette ; le site de la charte est dans `Docs/charte-graphique/index.html` (hors dépôt).

- Les **trois favoris** de Flowpy (Néon électrique, Minuit sobre, Crépuscule) sont en tête de la liste, sous le thème d'origine ; les autres propositions restent disponibles en dessous (liste `FAVORITES` dans `src/themes.js`).
- **Page `/admin/themes?key=TON_ADMIN_KEY`** (bouton « Thèmes de couleurs » dans l'admin) : toutes les palettes avec une miniature, un bouton **Aperçu** (ouvre le vrai site avec ce thème), une case **Comparer** (coches-en deux : le vrai site s'affiche côte à côte, avec un bouton pour voir en taille téléphone) et **Appliquer sur le site** (le thème choisi est gardé en base, clé `theme_id`, et s'affiche pour tous les visiteurs).
- **`/?theme=cine-chaud`** montre un thème sans rien changer pour les visiteurs, avec une petite barre ◀ ▶ pour passer d'un thème à l'autre (Alt + flèches au clavier) et « Quitter ». Les identifiants sont dans `src/themes.js`.
- Le serveur insère le thème dans la page avant l'affichage (pas de clignotement) et la couleur de la barre du navigateur suit le fond. Pour ajouter un thème : ajoute une ligne dans `PALETTES` (`src/themes.js`). La police des titres est chargée depuis Google Fonts.
- L'image d'aperçu de lien (`public/og.png`) et l'icône d'onglet (le logo AFK TV avec le fond rouge passé en bleu électrique, `#3D7BFF` : `public/favicon.png` en 180 px et `public/favicon-32.png`, tirés de `LOGO_AFKTV_1024.png`) sont aux couleurs de Néon électrique : à refaire si tu changes de thème par défaut.

## Aperçu de lien et référencement

Quand le lien du site est collé sur Discord, X, WhatsApp, LinkedIn ou dans un mail, une carte s'affiche avec une image, le titre et une description. Les robots qui fabriquent ces cartes n'exécutent pas le JavaScript : le serveur insère donc les balises directement dans la page d'accueil (`src/seo.js`, appelé par `src/server.js`). Elles viennent du profil (nom, bio, liens, lieu, tags) et suivent la langue demandée (`?lang=en` pour l'anglais) : titre, description (les deux premières phrases de la bio), adresse canonique, versions FR/EN (`hreflang`), balises Open Graph et Twitter, et des données structurées (JSON-LD, type Person) avec les réseaux sociaux. Le serveur sert aussi `/robots.txt` (les zones `/admin`, `/auth` et `/api` sont exclues), `/sitemap.xml` et une icône d'onglet (`/favicon.svg`). L'adresse utilisée est `PUBLIC_URL` si elle est définie, sinon celle de Railway.

L'image de l'aperçu est `public/og.png` (1200 × 630). Elle ne contient aucun chiffre, pour ne jamais vieillir. Pour la refaire, dessine la carte en HTML et capture-la avec Edge : `msedge --headless=new --window-size=1200,630 --screenshot=og.png page.html`. Les réseaux gardent une carte en mémoire : après un changement, force leur mise à jour avec l'outil de débogage du réseau (par exemple le « Sharing Debugger » de Facebook, ou la « Card Validator » de X).

## À faire : historique TikTok (en attente de l'archive)

La courbe des abonnés TikTok est plate : l'API TikTok ne donne aucun historique, le site ne la remplit que depuis ses propres relevés (début le 5 décembre 2026). TikTok Studio garde pourtant un an de données (environ 408 abonnés le 5 décembre 2025, 424 le 6 décembre 2026).

**Ce qu'il faut faire :** demander l'archive de tes données TikTok (Paramètres, Compte, Télécharger tes données), puis la **donner à Claude** en la déposant dans `Docs/` et en le lui disant. Claude vérifie ce qu'elle contient et importe l'historique dans la courbe (en s'appuyant sur le même mécanisme que les autres plateformes, `cache:<plateforme>_history`). Si l'archive ne contient pas l'évolution des abonnés, l'export « Télécharger les données » de TikTok Studio (page Followers, période 365 jours) fait l'affaire. `Docs/` n'est pas versionné : ne l'ajoute pas à git.

## Animations

La page s'anime à l'arrivée : photo qui apparaît avec un halo, nom, lieu et tags en cascade, carte de contact qui glisse, fond qui respire avec deux halos flottants, chiffres de l'audience qui défilent jusqu'à leur valeur. Ensuite, les blocs apparaissent au défilement (navigateurs récents), les cartes se soulèvent au survol, et le contenu d'une plateforme se recompose en cascade quand on change de plateforme ou de période. La courbe de croissance se dessine de gauche à droite quand elle arrive à l'écran. Chaque ligne de publications a des flèches de part et d'autre pour faire défiler, avec un petit souffle sonore au clic (sans barre de défilement ; au doigt, on glisse toujours). Au survol d'un Short YouTube, d'un Reel Instagram ou d'une vidéo TikTok (souris uniquement), un aperçu se lance comme sur YouTube (avec le son si le visiteur l'a activé, sinon muet). Le volume des aperçus est réglé par `PREVIEW_VOLUME` dans `public/app.js` (20 sur 100). Les Reels se jouent depuis le fichier vidéo donné par l'API Instagram, les TikTok depuis le lecteur officiel (dont quelques icônes restent visibles) ; les listes « Top » de TikTok et d'Instagram sont gardées 24 h en base (clés `cache:tiktok_top2` et `cache:instagram_top2` : changer le numéro force un recalcul). Le bloc Audience affiche aussi les 5 premiers pays des spectateurs (part des vues sur 12 mois, YouTube Analytics, mis en cache 24 h ; une liste `countries` saisie dans le profil la remplace). Les textes secondaires sont assez contrastés (couleur `--muted` dans `public/base.css`, tailles de 13 px au minimum). **Sons** : un bouton haut-parleur à côté de FR / EN active des sons discrets (tic-tac des chiffres, souffle de la courbe, petits clics au survol et aux clics, et un son de connexion à un salon vocal quand on ouvre l'onglet Discord). Ils sont activés d'office (un navigateur interdit tout son avant un premier clic ou une première touche : dès ce geste, l'intro se rejoue une fois avec les sons). Le visiteur peut les couper avec le bouton, son choix est mémorisé, et ils sont générés dans le navigateur (`public/sound.js`), sans fichier audio. Tout est dans `public/anim.css`, `public/anim.js` et `public/app.js`, sans bibliothèque. Un visiteur qui a réglé son appareil sur « réduire les animations » ne voit aucune animation.

## Modifier la page

**Depuis l'admin** (`/admin` → « Modifier le profil »), sans toucher au code :
- **Nom** et **localisation** ;
- **Tags** (les pastilles sous le nom) : un sélecteur propose des catégories génériques (Gaming, Horreur, Divertissement…) puis des idées plus précises tirées des vidéos ; un clic ajoute ou retire. 5 conseillés, 12 au maximum ;
- **Bio** et **bio en anglais** (version `?lang=en` ; vide = bio française) ;
- **Studios partenaires** : les studios qui t'ont envoyé une clé de jeu contre une vidéo (nom, jeu, lien du logo, lien de la vidéo). Le logo peut être un lien https ou un fichier du dossier `public/partners/` (écrire `partners/nom.jpg`). La section « Ils m'ont fait confiance » reste cachée tant que la liste est vide ;
- **Chiffres manuels** TikTok et Instagram, en attendant leur connexion.

Ce qui est enregistré dans l'admin est gardé en base et passe devant `public/profile.json`.

**Dans `public/profile.json`** : photo (actuellement `public/photo-profil.webp`, la photo de la grande roue tirée d'Instagram, zoomée à 1,5× sur le visage (`transform` de `.avatar img` dans `public/base.css`) ; le dépôt étant public, la photo l'est aussi), couverture (actuellement `public/banniere.jpg` : 12 miniatures de vidéos de la chaîne en 2 rangées de 6, assombries et teintées de bleu, fondues dans le fond de page par le masque de `.cover` ; pour la changer, remplace l'image en gardant 1600 × 310 px, ou mets une autre image dans `cover` ; les images restent 1 h en cache dans le navigateur, donc augmente le numéro de `banniere.jpg?v=4` à chaque nouvelle version pour qu'elle s'affiche tout de suite chez les visiteurs ; les essais dessinés et la version précédente sont rangés dans `Docs/bannieres/`, hors dépôt), thème (couleurs), liens et réseaux (`socials` : `[nom, lien]`, ou `[nom, lien, image]` pour mettre une image à la place de l’icône, comme le logo `afktv.png` du site AFK TV ; affichés sur 2 lignes, colonne par colonne), audience (`audience` : genre, âges, pays, phrase `note` / `note_en`, source), **temps forts** sous l'audience totale (`highlights` / `highlights_en` : 3 chiffres choisis, le 4e est le meilleur Short, calculé automatiquement ; le **premier** est le message principal, affiché en très grand sur toute la largeur, avec un léger effet néon : contour bleu franc comme celui de la photo de profil, remplissage dans le bleu d accent, contour bleu foncé, légère lueur bleue qui varie doucement ; sans animation si l'appareil réduit les mouvements), **ce que votre jeu reçoit** (`offers` / `offers_en`, phrase `offers_note`, liste `needs` / `needs_en` de ce qui t'aide à couvrir un jeu), e-mail, et les valeurs de départ des champs ci-dessus.
Chaque modification poussée sur GitHub est redéployée automatiquement par Railway. La page, les scripts et les styles sont revérifiés à chaque visite : une mise à jour s’affiche sans vider le cache du navigateur.

Variables optionnelles : `YOUTUBE_CHANNEL` (par défaut ta chaîne `UCjotS7_SP6tr8ciV7mr1Pgw`), `TWITCH_LOGIN` (par défaut `flowpy_cataplexie`), `COLLECT_EVERY_MIN` (par défaut 15), `PUBLIC_URL` (si tu utilises ton propre domaine).

## Tester en local

```bash
npm install
cp .env.example .env   # puis remplis les valeurs
npm run dev            # http://localhost:3000
```

## Coût

Un petit service Node (quelques dizaines de Mo de mémoire) : en général de l'ordre de 1 à 3 $ par mois sur Railway, inclus dans le crédit du plan Hobby si ton bot consomme peu. L'historique pèse quelques Mo par an dans Postgres. Les API sont gratuites.
