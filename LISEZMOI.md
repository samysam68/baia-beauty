# BAIA — plateforme e-commerce

Boutique responsive (FR / EN / AR) + back-office complet.
Stack : **Symfony 7.4 · PHP 8.4 · MySQL 8.4 · React (Vite) · Mercure · Socket.io · OneSignal**.

## Organisation du dossier
| Dossier | Contenu |
|---|---|
| `backend/` | API Symfony, base de données (`db/`), site compilé servi en production (`public/`) |
| `frontend/` | Code source du site et du back-office (React) |
| `realtime/` | Socket.io + hub Mercure |
| `deploy/` | Kit de mise en ligne (serveur de test / VPS) : voir `deploy/GUIDE-DEPLOIEMENT-VPS.md` |
| `docs/` | Cahier des charges, catalogue Excel, présentation PDF ; `docs/client/` = documents reçus du client ; `docs/charte/` = logos et charte |
| `start-*.bat` | Démarrage local (Windows) |

## Lancer l'application (Windows)
Double-cliquez sur **`start-all.bat`** : il démarre MySQL, le temps réel (Mercure + Socket.io), l'API Symfony et le site.

| Service | Adresse |
|---|---|
| Boutique (développement) | http://localhost:5174 |
| Boutique (version « production », SEO) | http://127.0.0.1:8000 |
| Back-office | http://localhost:5174/admin |
| Sitemap / robots | http://127.0.0.1:8000/sitemap.xml · /robots.txt |
| API | http://127.0.0.1:8000/api/catalog |
| Hub Mercure | http://127.0.0.1:3000 · Socket.io : http://127.0.0.1:3001 |
| MySQL | 127.0.0.1:3307, base `baia`, utilisateur `root` (sans mot de passe, développement) |

Scripts séparés : `start-db.bat`, `start-realtime.bat`, `start-backend.bat`, `start-frontend.bat`.
Pour reconstruire la version « production » du site (servie par Symfony) : `cd frontend && npm run build`.

## Comptes du back-office
Trois comptes existent en local : `superadmin@baia.local`, `admin@baia.local`, `manager@baia.local` (rôles superadmin / admin / gestionnaire commandes + stock).
Leurs mots de passe ont été **remplacés par des mots de passe forts** (ils ne sont plus ceux de la démonstration) ; pour en définir un nouveau :
`cd backend && php bin/console app:create-admin EMAIL MOT_DE_PASSE --role=superadmin`
Il n'y a pas de compte client de démonstration : les clientes s'inscrivent elles-mêmes sur le site.

## Fonctions ajoutées (liste « à faire » du cahier des charges)
- **Mercure** — notifications en direct : cloche du back-office (nouvelle commande, stock faible, avis à modérer) ; le client est notifié du statut de sa commande.
- **Socket.io** — commandes, stocks et produits mis à jour en direct dans le back-office ; compteur de **visiteurs en ligne**.
- **OneSignal** — notifications push du navigateur. *Prêt, mais inactif tant que `ONESIGNAL_APP_ID` et `ONESIGNAL_API_KEY` ne sont pas renseignés dans `backend/.env.local` (compte OneSignal à créer).*
- **SEO** — balises titre / description / Open Graph / canonical, données structurées schema.org (Product, Breadcrumb, Organization, Article), `sitemap.xml`, `robots.txt`, contenu pré-rendu pour les moteurs de recherche, titres et descriptions modifiables par produit et dans les paramètres.
- **SMS** — confirmation de commande, suivi (confirmée / expédiée / livrée / annulée), code de vérification (OTP) au paiement, journal. Fournisseur au choix dans Paramètres : *simulation* (par défaut), *Twilio* ou *Infobip* (identifiants dans `backend/.env.local`).
- **Avis clients** — dépôt par un client connecté, « achat vérifié », modération dans le back-office, note moyenne recalculée.
- **Vidéos** — vidéo de fond sur les slides d'accueil et vidéo par produit (MP4 / WEBM, import sécurisé).
- **Analyse des recherches** — mots-clés les plus recherchés et recherches sans résultat, dans le dashboard commercial.

- **Sous-catégories** — back-office → Catalogue → *Sous-catégories* : chacune est rattachée à une catégorie (ex. Crème › Peau sèche, Peau douce) ; le produit choisit sa sous-catégorie dans sa fiche. Sur le site : puces de filtre dans la page de la catégorie (`/c/creme?sub=peau-seche`) et **recherche intelligente** en direct (catégorie + sous-catégorie + nom + marque, accents et ordre des mots ignorés). Migration : `backend/db/migration_009_subcategories.sql` (déjà dans `schema.sql`).
- **E-mails automatiques** — dès que le SMTP est activé (Back-office → E-mail) : le **bon de commande** part au client à chaque commande, et le **bon de livraison** part quand la commande passe à « Livrée » (une seule fois). Seulement si le client a saisi son e-mail ; chaque envoi apparaît dans le journal du SMTP.

## Catalogue réel (docs/client/Catalogue-072026.pdf)
1. Modifier `docs/Catalogue-produits-BAIA.xlsx` (onglet Produits : noms, catégories du site, stock, promo, descriptions, images).
2. `cd backend` puis `python tools/xlsx_to_json.py` puis `php bin/console app:import-catalog tools/catalogue.json` (l'import met à jour les produits existants grâce au code-barres ; l'option `--reset` supprime d'abord les données de test).
3. Images produits : déposer les fichiers dans `backend/public/uploads/products/` et écrire leur nom dans la colonne « Image ».
Identité : logos dans `frontend/public/brand/`, couleurs dans `frontend/src/styles/tokens.css`, originaux dans `docs/charte/`.

## Données
Tout est dans MySQL. Pour remettre la base de démonstration à zéro :
```
cd backend
php bin/console app:seed-demo
```
(ou Back-office → Paramètres → « Réinitialiser », superadmin). Schéma : `backend/db/schema.sql` ; version complète avec données pour phpMyAdmin : `docs/baia.sql`.

## Sécurité mise en place
- Mots de passe hachés (bcrypt), sessions serveur (cookie HttpOnly, SameSite=Lax), identifiant de session régénéré à la connexion.
- Protection **CSRF** ; requêtes SQL **toutes paramétrées** ; champs acceptés en liste blanche ; limitation des tentatives (connexion, inscription, avis, codes SMS).
- **XSS** : affichage échappé (React et pages pré-rendues), liens d'images et vidéos validés, imports contrôlés sur le **contenu** (pas SVG).
- Codes OTP hachés en base, valables 5 min, 5 essais, jeton de vérification à usage unique lié au numéro ; code masqué dans le journal SMS.
- Mercure : abonnements **privés** par jeton (l'équipe ne voit que `/staff/events`, chaque client que ses propres commandes) ; Socket.io : jeton signé obligatoire ; `/emit` protégé par secret.
- Rôles vérifiés **côté serveur** ; prix, promo, livraison, TVA et stock recalculés par le serveur.

## À faire avant une mise en production
- Serveur web réel (Nginx/Apache + PHP-FPM) avec HTTPS ; `APP_SECRET`, `MERCURE_JWT_SECRET`, `REALTIME_SECRET` uniques ; mot de passe MySQL.
- **Mettre `SMS_ECHO_OTP=0`** dans `backend/.env.local` (en démo, le code SMS est affiché à l'écran).
- Mercure et Socket.io derrière le serveur web (`/.well-known/mercure` et `/socket.io`), comme le fait le proxy de développement.
- Compte OneSignal (push) ; fournisseur SMS choisi avec le client (Twilio, Infobip ou opérateur local) ; adresse publique du site dans Paramètres → SEO.
- Géolocalisation IP (base GeoIP) pour la provenance exacte des visiteurs ; sauvegardes MySQL.

## Sécurité du back-office
- Session limitée à **2 h** (déconnexion automatique), liée au navigateur ; cookie `HttpOnly`, `SameSite=Strict` (+ `Secure` automatiquement en HTTPS).
- **Double authentification (TOTP)** : chaque membre l'active dans *Mon profil* (QR code + 8 codes de secours).
- **Verrouillage** du compte 15 min après 5 échecs (en plus de la limite par IP) ; le superadmin peut débloquer en modifiant l'utilisateur.
- Mots de passe de l'équipe : 12 caractères minimum, majuscule, minuscule, chiffre, symbole, sans mot courant. Les comptes de démonstration sont signalés « mot de passe faible » : à changer avant la mise en ligne.
- **CSP stricte** sur `/admin`, pas de suivi marketing dans le back-office, `noindex`, jamais en cache, anti-iframe, limitation de débit sur l'API admin.
- Option : `ADMIN_IP_ALLOWLIST=1.2.3.4,5.6.7.8` dans `backend/.env.local` pour n'autoriser le back-office que depuis ces adresses.
- Socket.io : origines limitées à `localhost` / `127.0.0.1` (variable `ALLOWED_ORIGINS` pour la production).
- En production : HTTPS obligatoire (l'en-tête HSTS s'active tout seul).
