// Pages « Confidentialité » et « Conditions d'utilisation » (publiques, en français).
// Elles décrivent ce que le site fait réellement : si une fonction change, on met ces textes à jour.
const EMAIL = "cataplexiepro@gmail.com";
const MAJ = "20 décembre 2026";

export const privacyBody = `<h1>Politique de confidentialité</h1>
<p style="color:#5E5C72">Dernière mise à jour : ${MAJ}</p>

<h2>Qui est responsable de ce site</h2>
<p>Ce site est le media kit de Flowpy Cataplexie, créateur de contenu établi à Lille (France). Pour toute question sur vos données : <a href="mailto:${EMAIL}">${EMAIL}</a>.</p>

<h2>Ce que le site recueille</h2>
<p><b>Le formulaire « Travaillons ensemble ».</b> Si vous l'envoyez, le site garde ce que vous avez écrit : nom, marque ou studio, adresse e-mail, budget indicatif et détails du projet. Ces informations servent uniquement à vous répondre. Elles sont stockées dans une base de données hébergée chez Railway. Elles peuvent aussi être envoyées dans un salon Discord privé du créateur, pour le prévenir. Elles ne sont ni vendues ni partagées avec d'autres.</p>
<p><b>Les visites.</b> Le site ne pose aucun cookie et n'utilise aucun outil de mesure d'audience ou de publicité. Il enregistre dans votre navigateur (localStorage) deux préférences, la langue et le son, qui ne quittent jamais votre appareil. Pour limiter le spam, l'adresse IP est comptée en mémoire pendant une heure au plus, puis oubliée : elle n'est pas conservée.</p>
<p><b>Les polices.</b> Le site charge la police Poppins depuis Google Fonts, ce qui transmet votre adresse IP à Google.</p>

<h2>Les statistiques affichées</h2>
<p>Les chiffres du site (abonnés, vues, durée de visionnage, pays des spectateurs) viennent des plateformes du créateur : Twitch, YouTube, TikTok et Instagram. Ce sont les chiffres de sa propre chaîne, jamais ceux des visiteurs.</p>

<h2>Utilisation des données Google (YouTube)</h2>
<p>Avec l'accord du créateur, ce site se connecte à l'API YouTube Analytics en lecture seule (autorisation <i>yt-analytics.readonly</i>) pour lire les statistiques de <b>sa propre chaîne</b> : vues, abonnés, durée de visionnage, sources de trafic. Le site ne lit rien sur les comptes de ses visiteurs.</p>
<p>L'utilisation par ce site des informations reçues des API Google respecte la <a href="https://developers.google.com/terms/api-services-user-data-policy">politique relative aux données utilisateur des services d'API Google</a>, y compris ses exigences d'utilisation limitée. Ces données ne sont ni vendues, ni transférées à des tiers, ni utilisées pour de la publicité. Elles servent uniquement à afficher les statistiques de la chaîne et à évaluer ses vidéos. Le créateur peut retirer l'accès à tout moment depuis son compte Google, dans les paramètres de sécurité.</p>

<h2>Vos droits</h2>
<p>Vous pouvez demander à voir, corriger ou supprimer le message que vous avez envoyé, en écrivant à <a href="mailto:${EMAIL}">${EMAIL}</a>. Si vous estimez que vos droits ne sont pas respectés, vous pouvez saisir la CNIL (cnil.fr).</p>

<h2>Durée de conservation</h2>
<p>Les messages du formulaire sont gardés le temps nécessaire à la discussion, puis supprimés sur demande.</p>

<p><a href="/">← Retour au media kit</a> · <a href="/conditions">Conditions d'utilisation</a></p>`;

export const termsBody = `<h1>Conditions d'utilisation</h1>
<p style="color:#5E5C72">Dernière mise à jour : ${MAJ}</p>

<h2>Objet du site</h2>
<p>Ce site présente Flowpy Cataplexie : sa chaîne, son audience, ses offres de collaboration et un formulaire de contact. Il s'adresse aux studios, éditeurs et marques qui souhaitent le contacter.</p>

<h2>Utilisation</h2>
<p>Vous pouvez consulter le site librement. Merci de ne pas envoyer de messages automatisés, trompeurs ou illégaux par le formulaire, et de ne pas chercher à perturber le fonctionnement du site.</p>

<h2>Chiffres et offres</h2>
<p>Les statistiques sont indiquées à titre d'information et viennent des plateformes (Twitch, YouTube, TikTok, Instagram). Elles évoluent et peuvent contenir de petites différences avec les chiffres affichés sur ces plateformes. Le site ne constitue pas un devis : une collaboration n'existe qu'après un accord écrit entre vous et le créateur.</p>

<h2>Propriété</h2>
<p>Les textes, images, miniatures et logos du site appartiennent à leurs auteurs. Les noms et logos de jeux ou de marques cités appartiennent à leurs propriétaires. Merci de ne pas réutiliser ces contenus sans accord.</p>

<h2>Responsabilité</h2>
<p>Le site est fourni tel quel, sans garantie de disponibilité continue. Le créateur ne peut être tenu responsable d'une indisponibilité ou d'une erreur dans les chiffres affichés.</p>

<h2>Données personnelles</h2>
<p>Voir la <a href="/confidentialite">politique de confidentialité</a>.</p>

<h2>Contact</h2>
<p><a href="mailto:${EMAIL}">${EMAIL}</a></p>

<p><a href="/">← Retour au media kit</a></p>`;
