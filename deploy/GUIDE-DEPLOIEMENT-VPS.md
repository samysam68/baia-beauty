# BAÏA BEAUTY — Mettre le site de test en ligne (VPS)

Objectif : un lien stable en HTTPS à envoyer au client pour qu'il voie le site. Durée : environ 30 minutes.
Le site de test est **protégé par un mot de passe** (seul le client le reçoit) et **non indexé par Google**.

> Le script a été écrit et vérifié pour la syntaxe, mais **pas encore exécuté sur un vrai serveur**. Si une étape échoue, copiez-moi le message d'erreur et je corrige.

## 0. Ce que vous avez déjà
Le paquet `deploy/baia-deploy.zip` (24 Mo) contient : le site, le back-office, le temps réel, la configuration serveur et le catalogue (1 000 produits, 16 marques, 82 wilayas, équipe, FAQ, pages).
Il ne contient **aucun client, aucune commande, aucun compte de démonstration ni secret** : les accès sont créés sur le serveur avec des mots de passe forts générés automatiquement.
Pour le régénérer après des modifications : `npm run build` dans `frontend`, puis `python deploy/build_package.py`.

## 1. Louer le serveur (5 min)
- Fournisseur au choix : Hetzner (≈ 4 €/mois), OVH VPS, DigitalOcean, Contabo.
- Configuration minimale : **2 vCPU, 2 Go de RAM, 20 Go de disque**, système **Ubuntu 24.04 LTS** (ou 22.04), clé SSH ou mot de passe root.
- Notez l'**adresse IP** du serveur.

## 2. Avoir un nom de domaine (5 min)
HTTPS automatique (Let's Encrypt) demande un nom, pas seulement une IP. Deux possibilités :
- **Vous avez un domaine** : créez un enregistrement DNS de type **A** : `test.votredomaine.com` → l'adresse IP du serveur.
- **Sans domaine (gratuit)** : utilisez `IP-AVEC-TIRETS.sslip.io`, par exemple pour l'IP 203.0.113.10 : `203-0-113-10.sslip.io` (rien à configurer).

## 3. Envoyer le paquet sur le serveur (5 min)
Depuis votre PC (PowerShell, dans le dossier du projet) :
```powershell
scp deploy\baia-deploy.zip root@IP_DU_SERVEUR:/root/
```
(ou avec WinSCP : glissez le fichier dans `/root/`).

## 4. Installer (15 min, automatique)
Connectez-vous au serveur : `ssh root@IP_DU_SERVEUR`, puis :
```bash
apt-get update && apt-get install -y unzip
cd /root && unzip -q baia-deploy.zip
cd baia
sudo DOMAIN=test.votredomaine.com ADMIN_EMAIL=votre@mail.com bash deploy/setup-server.sh
```
À la fin, le script affiche (et enregistre dans `/root/baia-identifiants.txt`) :
- l'adresse du site ;
- le **nom d'utilisateur et le mot de passe d'accès au site** (fenêtre du navigateur à l'ouverture), à donner au client ;
- l'adresse du back-office `/admin`, votre e-mail et le **mot de passe superadmin** généré.

Ensuite : notez ces accès dans un endroit sûr puis supprimez le fichier : `shred -u /root/baia-identifiants.txt`.

## 5. Vérifier (5 min)
1. Ouvrez `https://test.votredomaine.com` → saisissez l'accès client → le site s'affiche.
2. Connectez-vous à `/admin` avec le superadmin, **activez la double authentification** (Mon profil).
3. Back-office → Paramètres : coordonnées réelles (téléphone, e-mail, adresse, réseaux sociaux).
4. Passez une commande de test, puis supprimez-la.
5. Créez un compte client de test.

## 6. Ce qui reste à régler pour un site vraiment complet
- **Stock** : presque tous les produits sont à 0 → affichés « rupture de stock ». Importez le stock avant de montrer le site (je peux le faire depuis un Excel).
- **Photos produits** : images grises BAÏA tant que les photos réelles ne sont pas importées (`app:import-images`).
- **E-mails** : Back-office → E-mail (SMTP) pour le code de bienvenue et le formulaire de contact.
- **Tarifs de livraison** : valeurs de départ, à remplacer.
- **SMS / OneSignal / paiement en ligne** : pas activés.

## 7. Mettre à jour le site de test plus tard
Régénérez le paquet (`python deploy/build_package.py`), renvoyez-le, puis :
```bash
cd /root && rm -rf baia && unzip -q baia-deploy.zip && cd baia
sudo DOMAIN=test.votredomaine.com ADMIN_EMAIL=votre@mail.com bash deploy/setup-server.sh
```
Les mots de passe, la base de données et les comptes existants sont conservés ; seules les corrections de code sont appliquées. Attention : le script ne ré-importe pas le catalogue si la base contient déjà des produits.

## 8. Après la démonstration
- Si le client valide : on passe à la vraie mise en production (domaine définitif, désactivation de la protection par mot de passe en supprimant le bloc `basic_auth` dans `/etc/caddy/Caddyfile`, indexation Google, sauvegardes automatiques).
- Sinon : supprimez le serveur chez le fournisseur pour arrêter la facturation.

## Dépannage rapide
| Symptôme | Que faire |
|---|---|
| Le navigateur dit « connexion non sécurisée » | Le DNS n'est pas encore propagé : attendez quelques minutes, puis `systemctl restart caddy` |
| Page blanche / erreur 500 | `journalctl -u php8.4-fpm -n 50` et `tail -n 50 /var/www/baia/backend/var/log/prod.log` |
| Notifications / « en ligne » ne s'actualisent pas | `systemctl status baia-socket baia-mercure` |
| Oubli du mot de passe superadmin | `cd /var/www/baia/backend && sudo -u www-data php bin/console app:create-admin EMAIL NOUVEAU_MOT_DE_PASSE` |
