# BAÏA BEAUTY — Interface sur Vercel + API sur un VPS

Architecture : **Vercel** sert l'interface (pages, back-office) ; le **VPS** garde l'API Symfony, la base MySQL, Socket.io et Mercure.
Vercel redirige `/api`, `/uploads`, `/sitemap.xml` et `/robots.txt` vers le VPS ; le temps réel se connecte directement au VPS.

## Ordre des opérations
1. **VPS d'abord** (voir `GUIDE-DEPLOIEMENT-VPS.md`), avec un nom de domaine, par exemple `api.mondomaine.com`.
   Lancez le script en mode Vercel :
   ```bash
   sudo DOMAIN=api.mondomaine.com ADMIN_EMAIL=moi@mail.com BEHIND_VERCEL=1 VERCEL_ORIGIN=https://baia-beauty.vercel.app bash deploy/setup-server.sh
   ```
   (`VERCEL_ORIGIN` = adresse finale du site sur Vercel ; si elle change, relancez la commande avec la bonne.)
2. **Compte Vercel** : https://vercel.com/signup (gratuit, « Hobby »).
3. **Donner l'accès à Claude, sans jamais coller de mot de passe ni de jeton dans le chat** :
   dans le terminal de VS Code, à la racine du projet, tapez :
   ```
   cd frontend
   npx vercel login
   ```
   Choisissez votre méthode (GitHub, e-mail…), validez dans le navigateur. La connexion reste enregistrée sur votre PC.
   Puis écrivez simplement à Claude : « connecté » + l'adresse du VPS. Claude vérifie avec `npx vercel whoami` et peut déployer.
4. **Déploiement** (par Claude, après votre accord) :
   ```
   python deploy/make_vercel_json.py api.mondomaine.com
   cd frontend
   npx vercel link --yes --project baia-beauty
   npx vercel env add VITE_REALTIME_ORIGIN production      # valeur : https://api.mondomaine.com
   npx vercel deploy --prod
   ```
5. **Retirer l'accès** quand vous voulez : `npx vercel logout`, ou révoquez la session dans Vercel → Settings → Security.

## Limites à connaître (mode Vercel + VPS)
- **Protection par mot de passe** : le VPS n'a plus de mot de passe d'accès (Vercel ne peut pas le transmettre). Le site est non indexé, mais accessible à qui a le lien. La protection par mot de passe de Vercel est une option payante.
- **Référencement Google** : sur Vercel, les pages ne sont plus pré-rendues par Symfony (titres, descriptions, données structurées dynamiques). Pour un site de test, sans importance ; pour la production, mieux vaut le site complet sur le VPS.
- **Back-office** : la politique de sécurité stricte (CSP) est reproduite dans `vercel.json` ; le blocage par adresse IP (`ADMIN_IP_ALLOWLIST`) ne verrait que les adresses de Vercel.
- **Limitation de débit** : l'adresse IP réelle des visiteurs est lue dans `X-Forwarded-For` (mode Vercel du script).
