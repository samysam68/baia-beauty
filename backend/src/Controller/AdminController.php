<?php

namespace App\Controller;

use App\Exception\ApiException;
use App\Service\Accounts;
use App\Service\AdminSecurity;
use App\Service\Collections;
use App\Service\DemoSeeder;
use App\Service\Orders;
use App\Service\Products;
use App\Service\Mail;
use App\Service\MailConfig;
use App\Service\Realtime;
use App\Service\Reports;
use App\Service\SeoConfig;
use App\Service\Settings;
use App\Service\HomeContent;
use App\Service\Sms;
use Doctrine\DBAL\Exception\ForeignKeyConstraintViolationException;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\RateLimiter\RateLimiterFactory;
use Symfony\Component\Routing\Attribute\Route;

/** Back-office : toutes les routes (sauf connexion) exigent un compte équipe actif ET le bon rôle — vérifié ICI, côté serveur. */
final class AdminController extends BaseApi
{
    private const ALL = ['superadmin', 'admin', 'manager'];
    private const STAFF = ['superadmin', 'admin'];
    private const SUPER = ['superadmin'];

    private const READ = [
        'products' => self::ALL, 'categories' => self::ALL, 'subcategories' => self::ALL, 'brands' => self::ALL, 'samples' => self::ALL, 'shipping' => self::ALL, 'shippingRates' => self::ALL, 'promos' => self::ALL,
        'heroSlides' => self::STAFF, 'posts' => self::STAFF, 'social' => self::STAFF, 'brandNews' => self::STAFF, 'subscribers' => self::STAFF, 'pages' => self::STAFF, 'faqs' => self::STAFF, 'team' => self::STAFF, 'messages' => self::STAFF,
    ];
    private const WRITE = [
        'products' => self::STAFF, 'categories' => self::STAFF, 'subcategories' => self::STAFF, 'brands' => self::STAFF, 'samples' => self::STAFF, 'shipping' => self::STAFF, 'shippingRates' => self::STAFF, 'promos' => self::STAFF,
        'heroSlides' => self::STAFF, 'posts' => self::STAFF, 'social' => self::STAFF, 'brandNews' => self::STAFF, 'subscribers' => self::STAFF, 'pages' => self::STAFF, 'faqs' => self::STAFF, 'team' => self::STAFF, 'messages' => self::STAFF, 'adminUsers' => self::SUPER,
    ];
    private const COLL = 'products|categories|subcategories|brands|samples|heroSlides|posts|social|brandNews|promos|shipping|shippingRates|pages|faqs|team|messages|subscribers|adminUsers';

    public function __construct(
        private Accounts $accounts, private Collections $cols, private Products $products, private Orders $orders, private Settings $settings,
        private Reports $reports, private DemoSeeder $seeder, private SeoConfig $seoCfg, private MailConfig $mailCfg, private Mail $mail, private RateLimiterFactory $loginLimiter, private RateLimiterFactory $adminApiLimiter, private AdminSecurity $sec, private Sms $sms, private Realtime $realtime, private HomeContent $home,
    ) {}

    /** Liste blanche d'adresses IP (variable ADMIN_IP_ALLOWLIST, séparées par des virgules ; vide = aucune restriction). */
    private function ipAllowed(Request $r): bool
    {
        $list = array_filter(array_map('trim', explode(',', Sms::env('ADMIN_IP_ALLOWLIST'))));
        return !$list || in_array($this->ip($r), $list, true);
    }

    private static function uaHash(Request $r): string
    {
        return hash('sha256', (string) $r->headers->get('User-Agent', ''));
    }

    private function endSession(Request $r): void
    {
        $s = $r->getSession();
        foreach (['admin_id', 'admin_at', 'admin_ua', 'admin_weak'] as $k) $s->remove($k);
        $s->migrate(true);
    }

    private function user(Request $r, array $roles): array
    {
        if (!$this->ipAllowed($r)) throw new ApiException('Accès non autorisé depuis cette adresse', 403);
        $s = $r->getSession();
        $id = $s->get('admin_id');
        if ($id) {
            // Session limitée à 2 h, liée au navigateur (empreinte User-Agent) : vol de cookie / session oubliée
            if (time() - (int) $s->get('admin_at', 0) > AdminSecurity::SESSION_TTL) { $this->endSession($r); throw new ApiException('Session expirée (2 h). Reconnectez-vous.', 401); }
            if (!hash_equals((string) $s->get('admin_ua', ''), self::uaHash($r))) { $this->endSession($r); throw new ApiException('Session invalide. Reconnectez-vous.', 401); }
            if (!$this->adminApiLimiter->create('adm|' . (int) $id)->consume()->isAccepted()) throw new ApiException('Trop de requêtes, réessayez dans un instant.', 429);
        }
        $u = $id ? $this->accounts->byId((int) $id) : null;
        if (!$u || !$u['is_active'] || !in_array($u['role'], Accounts::ADMIN_ROLES, true)) throw new ApiException('Connexion requise', 401);
        if (!in_array($u['role'], $roles, true)) throw new ApiException('Accès refusé pour votre rôle', 403);
        return $u;
    }

    private function customerIdOf(int $orderId): ?int
    {
        $uid = $this->accounts->customerIdOfOrder($orderId);
        return $uid;
    }

    private function log(array $u, Request $r, string $action, string $entity): void
    {
        $this->reports->log($u, $action, $entity, $this->ip($r));
    }

    // ---------- Authentification équipe ----------
    #[Route('/api/admin/auth/me', methods: ['GET'])]
    public function me(Request $r): JsonResponse
    {
        try { $u = $this->user($r, self::ALL); } catch (ApiException) { return $this->ok(['user' => null]); }
        return $this->ok(['user' => $this->sessionOut($r, $u)]);
    }

    /** Profil + informations de sécurité de la session (expiration, 2FA, mot de passe faible). */
    private function sessionOut(Request $r, array $u): array
    {
        $s = $r->getSession();
        return $this->accounts->adminOut($u) + ['expiresAt' => gmdate('c', (int) $s->get('admin_at', time()) + AdminSecurity::SESSION_TTL), 'weakPassword' => (bool) $s->get('admin_weak', false), 'recoveryLeft' => $this->sec->recoveryLeft($u)];
    }

    #[Route('/api/admin/auth/login', methods: ['POST'])]
    public function login(Request $r): JsonResponse
    {
        $in = $this->body($r);
        $email = mb_strtolower(trim((string) ($in['email'] ?? '')));
        if (!$this->ipAllowed($r)) throw new ApiException('Accès non autorisé depuis cette adresse', 403);
        if (!$this->loginLimiter->create('a|' . $this->ip($r) . '|' . $email)->consume()->isAccepted()) throw new ApiException('Trop de tentatives. Réessayez dans quelques minutes.', 429);
        $u = $this->accounts->byEmail($email);
        $isStaff = $u && in_array($u['role'], Accounts::ADMIN_ROLES, true);
        // Compte verrouillé après 5 échecs : même message que la limitation, sans révéler l'existence du compte
        if ($isStaff && $this->sec->lockedFor($u) > 0) throw new ApiException('Trop de tentatives. Réessayez dans quelques minutes.', 429);
        $pw = (string) ($in['password'] ?? '');
        $ok = $this->accounts->verify($u, $pw);
        if (!$ok || !$isStaff) {
            if ($isStaff) { $this->sec->fail($u); $this->log($u, $r, 'Échec de connexion', 'Back-office'); }
            throw new ApiException('E-mail ou mot de passe incorrect', 401);
        }
        if (!$u['is_active']) throw new ApiException('Ce compte est désactivé', 403);
        // Double authentification (TOTP ou code de secours)
        if ((int) $u['totp_enabled'] === 1) {
            $code = trim((string) ($in['code'] ?? ''));
            if ($code === '') return $this->ok(['twoFactor' => true]);
            if (!($this->sec->verifyCode($u, $code) || $this->sec->useRecovery($u, $code))) {
                $this->sec->fail($u); $this->log($u, $r, 'Échec 2FA', 'Back-office');
                throw new ApiException('Code de vérification incorrect', 401);
            }
        }
        $this->sec->succeed((int) $u['id']);
        $s = $r->getSession();
        $s->migrate(true);
        $s->set('admin_id', (int) $u['id']);
        $s->set('admin_at', time());
        $s->set('admin_ua', self::uaHash($r));
        $s->set('admin_weak', AdminSecurity::staffPasswordError($pw, $u['email']) !== null);
        $this->accounts->touchLogin((int) $u['id']);
        $this->log($u, $r, 'Connexion', 'Back-office');
        return $this->ok(['user' => $this->sessionOut($r, $this->accounts->byId((int) $u['id']))]);
    }

    #[Route('/api/admin/auth/logout', methods: ['POST'])]
    public function logout(Request $r): JsonResponse
    {
        $this->endSession($r);
        return $this->ok(['ok' => true]);
    }

    // ---------- Double authentification (TOTP) ----------
    #[Route('/api/admin/2fa/setup', methods: ['POST'])]
    public function twoFaSetup(Request $r): JsonResponse
    {
        $u = $this->user($r, self::ALL);
        if ((int) $u['totp_enabled'] === 1) throw new ApiException('La double authentification est déjà active', 409);
        return $this->ok($this->sec->beginSetup((int) $u['id'], $u['email']));
    }

    #[Route('/api/admin/2fa/enable', methods: ['POST'])]
    public function twoFaEnable(Request $r): JsonResponse
    {
        $u = $this->user($r, self::ALL);
        if ((int) $u['totp_enabled'] === 1) throw new ApiException('La double authentification est déjà active', 409);
        if (!$this->sec->verifyCode($u, (string) ($this->body($r)['code'] ?? ''))) $this->fail(['code' => 'Code incorrect : vérifiez l’heure de votre téléphone']);
        $codes = $this->sec->enable((int) $u['id']);
        $this->log($u, $r, 'Activation', 'Double authentification (2FA)');
        return $this->ok(['recoveryCodes' => $codes, 'user' => $this->sessionOut($r, $this->accounts->byId((int) $u['id']))]);
    }

    #[Route('/api/admin/2fa/disable', methods: ['POST'])]
    public function twoFaDisable(Request $r): JsonResponse
    {
        $u = $this->user($r, self::ALL);
        $in = $this->body($r);
        if (!password_verify((string) ($in['password'] ?? ''), $u['password_hash'])) $this->fail(['password' => 'Mot de passe incorrect']);
        if ((int) $u['totp_enabled'] === 1 && !($this->sec->verifyCode($u, (string) ($in['code'] ?? '')) || $this->sec->useRecovery($u, (string) ($in['code'] ?? '')))) $this->fail(['code' => 'Code incorrect']);
        $this->sec->disable((int) $u['id']);
        $this->log($u, $r, 'Désactivation', 'Double authentification (2FA)');
        return $this->ok(['user' => $this->sessionOut($r, $this->accounts->byId((int) $u['id']))]);
    }

    #[Route('/api/admin/profile', methods: ['PUT'])]
    public function profile(Request $r): JsonResponse
    {
        $u = $this->user($r, self::ALL);
        $res = $this->accounts->updateProfile((int) $u['id'], $this->body($r));
        if ($res['errors']) $this->fail($res['errors']);
        return $this->ok(['user' => $this->accounts->adminOut($res['user'])]);
    }

    #[Route('/api/admin/password', methods: ['PUT'])]
    public function password(Request $r): JsonResponse
    {
        $u = $this->user($r, self::ALL);
        $in = $this->body($r);
        if (!password_verify((string) ($in['current'] ?? ''), $u['password_hash'])) $this->fail(['current' => 'Mot de passe actuel incorrect']);
        if ($e = AdminSecurity::staffPasswordError((string) ($in['next'] ?? ''), $u['email'], $u['password_hash'])) $this->fail(['next' => $e]);
        $err = $this->accounts->changePassword((int) $u['id'], (string) ($in['current'] ?? ''), (string) ($in['next'] ?? ''));
        if ($err) $this->fail($err);
        $r->getSession()->set('admin_weak', false);
        $r->getSession()->migrate(true); // nouvel identifiant de session après changement de mot de passe
        $this->log($u, $r, 'Modification', 'Mot de passe');
        return $this->ok(['ok' => true]);
    }

    // ---------- Données ----------
    #[Route('/api/admin/bootstrap', methods: ['GET'])]
    public function bootstrap(Request $r): JsonResponse
    {
        $u = $this->user($r, self::ALL);
        $role = $u['role'];
        $can = fn (array $roles): bool => in_array($role, $roles, true);
        $d = ['me' => $this->accounts->adminOut($u), 'settings' => $this->settings->all(), 'orders' => $this->orders->all()];
        foreach (self::READ as $coll => $roles) {
            $d[$coll] = $can($roles) ? ($coll === 'products' ? $this->products->all(false, null, true) : $this->cols->all($coll)) : [];
        }
        $d['home'] = $can(self::STAFF) ? $this->home->get() : null;
        $d['seoConfig'] = $can(self::SUPER) ? $this->seoCfg->get() : null;
        $d['adminUsers'] = $can(self::SUPER) ? $this->accounts->adminList() : [];
        $d['campaigns'] = $can(self::STAFF) ? $this->reports->campaigns() : [];
        $d['activity'] = $can(self::STAFF) ? $this->reports->activity() : [];
        return $this->ok($d);
    }

    #[Route('/api/admin/traffic', methods: ['GET'])]
    public function traffic(Request $r): JsonResponse
    {
        $this->user($r, self::ALL);
        $from = (string) $r->query->get('from', date('Y-m-d', strtotime('-400 days')));
        $to = (string) $r->query->get('to', date('Y-m-d'));
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $from) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) throw new ApiException('Dates invalides', 422);
        return $this->ok(['rows' => $this->reports->traffic($from, $to)]);
    }

    // ---------- CRUD générique ----------
    #[Route('/api/admin/c/{coll}', requirements: ['coll' => self::COLL], methods: ['GET'])]
    public function list(string $coll, Request $r): JsonResponse
    {
        $this->user($r, $coll === 'adminUsers' ? self::SUPER : (self::READ[$coll] ?? self::STAFF));
        $items = $coll === 'products' ? $this->products->all(false, null, true) : ($coll === 'adminUsers' ? $this->accounts->adminList() : $this->cols->all($coll));
        return $this->ok(['items' => $items]);
    }

    #[Route('/api/admin/c/{coll}', requirements: ['coll' => self::COLL], methods: ['POST'])]
    public function create(string $coll, Request $r): JsonResponse
    {
        return $this->save($coll, null, $r);
    }

    #[Route('/api/admin/c/{coll}/{id}', requirements: ['coll' => self::COLL, 'id' => '\d+'], methods: ['PUT'])]
    public function update(string $coll, int $id, Request $r): JsonResponse
    {
        return $this->save($coll, $id, $r);
    }

    private function save(string $coll, ?int $id, Request $r): JsonResponse
    {
        $u = $this->user($r, self::WRITE[$coll]);
        $in = $this->body($r);
        if ($coll === 'products') $res = $this->products->save($in, $id);
        elseif ($coll === 'adminUsers') { $x = $this->accounts->saveAdmin($in, $id, (int) $u['id']); $res = ['entity' => $x['user'], 'errors' => $x['errors']]; }
        else $res = $this->cols->save($coll, $in, $id);
        if ($res['errors']) $this->fail($res['errors']);
        $e = $res['entity'];
        if ($coll === 'products') $this->realtime->productChanged($e);
        $name = (string) ($e['name'] ?? $e['code'] ?? $e['email'] ?? $e['handle'] ?? $e['key'] ?? ($e['title']['fr'] ?? '') ?: ('#' . ($e['id'] ?? '')));
        $this->log($u, $r, $id ? 'Modification' : 'Création', (Collections::defs()[$coll]['label'] ?? ($coll === 'products' ? 'Produit' : 'Utilisateur')) . ' ' . $name);
        return $this->ok(['entity' => $e], $id ? 200 : 201);
    }

    #[Route('/api/admin/c/{coll}/{id}', requirements: ['coll' => self::COLL, 'id' => '\d+'], methods: ['DELETE'])]
    public function delete(string $coll, int $id, Request $r): JsonResponse
    {
        $u = $this->user($r, self::WRITE[$coll]);
        try {
            if ($coll === 'products') $this->products->delete($id);
            elseif ($coll === 'adminUsers') { if ($err = $this->accounts->deleteAdmin($id, (int) $u['id'])) throw new ApiException($err, 409); }
            else $this->cols->delete($coll, $id);
        } catch (ForeignKeyConstraintViolationException) {
            throw new ApiException("Suppression impossible : cet élément est encore utilisé (produits liés).", 409);
        }
        $this->log($u, $r, 'Suppression', ($coll === 'products' ? 'Produit' : ($coll === 'adminUsers' ? 'Utilisateur' : Collections::defs()[$coll]['label'])) . ' #' . $id);
        return $this->ok(['ok' => true]);
    }

    /** Fiche produit complete pour le formulaire d'edition (le back-office charge une liste allegee). */
    #[Route('/api/admin/products/{id}', requirements: ['id' => '\d+'], methods: ['GET'])]
    public function productFull(int $id, Request $r): JsonResponse
    {
        $this->user($r, self::ALL);
        $p = $this->products->find($id);
        if (!$p) throw new ApiException('Produit introuvable', 404);
        return $this->ok(['product' => $p]);
    }

    #[Route('/api/admin/products/{id}/stock', requirements: ['id' => '\d+'], methods: ['PATCH'])]
    public function stock(int $id, Request $r): JsonResponse
    {
        $u = $this->user($r, self::ALL);
        $s = $this->body($r)['stock'] ?? null;
        if (!is_numeric($s) || (int) $s != $s || $s < 0) $this->fail(['stock' => 'Stock entier ≥ 0']);
        $p = $this->products->setStock($id, (int) $s);
        if (!$p) throw new ApiException('Produit introuvable', 404);
        $this->log($u, $r, 'Stock', $p['name'] . ' → ' . $p['stock']);
        $this->realtime->stockChanged([['id' => $p['id'], 'stock' => $p['stock'], 'sold' => $p['sold']]]);
        foreach ($this->realtime->lowStock([['id' => $p['id'], 'stock' => $p['stock']]]) as $l) $this->realtime->notifyStaff('stock', 'Stock faible : ' . $l['name'], 'Il reste ' . $l['stock'] . ' unité(s).', '/admin/products/' . $l['id']);
        return $this->ok(['entity' => $p]);
    }

    // ---------- Commandes ----------
    #[Route('/api/admin/orders', methods: ['POST'])]
    public function orderCreate(Request $r): JsonResponse
    {
        $u = $this->user($r, self::ALL);
        $res = $this->orders->create($this->body($r), null, $this->ip($r));
        if ($res['errors']) throw new ApiException($res['errors']['stock'] ?? 'Données invalides', isset($res['errors']['stock']) ? 409 : 422, $res['errors']);
        $this->log($u, $r, 'Création', 'Commande ' . $res['order']['number'] . ' (saisie manuelle)');
        $this->sms->orderConfirmation($res['order']);
        $this->mail->orderDocument($res['order'], 'order');
        $this->realtime->orderCreated($res['order'], $this->realtime->lowStock($res['stock']));
        $this->realtime->stockChanged($res['stock']);
        return $this->ok(['order' => $res['order'], 'stock' => $res['stock']], 201);
    }

    #[Route('/api/admin/orders/{id}', requirements: ['id' => '\d+'], methods: ['PATCH'])]
    public function orderUpdate(int $id, Request $r): JsonResponse
    {
        $u = $this->user($r, self::ALL);
        $res = $this->orders->update($id, $this->body($r));
        if ($res['errors']) $this->fail($res['errors']);
        $this->log($u, $r, 'Modification', 'Commande ' . $res['order']['number']);
        return $this->ok(['order' => $res['order']]);
    }

    #[Route('/api/admin/orders/{id}/status', requirements: ['id' => '\d+'], methods: ['POST'])]
    public function orderStatus(int $id, Request $r): JsonResponse
    {
        $u = $this->user($r, self::ALL);
        $in = $this->body($r);
        $before = $this->orders->find($id)['status'] ?? null;
        $res = $this->orders->setStatus($id, (string) ($in['status'] ?? ''), isset($in['note']) ? mb_substr((string) $in['note'], 0, 250) : null, (int) $u['id']);
        if ($res['error']) throw new ApiException($res['error'], 422);
        $this->log($u, $r, 'Statut commande', $res['order']['number'] . ' → ' . $res['order']['status']);
        $this->sms->statusChange($res['order']);
        // Passage à « Livrée » (une seule fois) : le client reçoit automatiquement son bon de livraison par e-mail
        if ($res['order']['status'] === 'delivered' && $before !== 'delivered') $this->mail->orderDocument($res['order'], 'delivery');
        $cid = $this->customerIdOf($res['order']['id']);
        $this->realtime->orderUpdated($res['order'], $cid);
        $this->realtime->stockChanged($res['stock']);
        return $this->ok(['order' => $res['order'], 'stock' => $res['stock']]);
    }

    #[Route('/api/admin/orders/{id}/paid', requirements: ['id' => '\d+'], methods: ['POST'])]
    public function orderPaid(int $id, Request $r): JsonResponse
    {
        $u = $this->user($r, self::ALL);
        $o = $this->orders->setPaid($id, !empty($this->body($r)['paid']));
        if (!$o) throw new ApiException('Commande introuvable', 404);
        $this->log($u, $r, 'Paiement', $o['number'] . ($o['paid'] ? ' encaissée' : ' non encaissée'));
        $this->realtime->orderUpdated($o);
        return $this->ok(['order' => $o]);
    }

    #[Route('/api/admin/orders/{id}', requirements: ['id' => '\d+'], methods: ['DELETE'])]
    public function orderDelete(int $id, Request $r): JsonResponse
    {
        $u = $this->user($r, self::SUPER);
        $o = $this->orders->find($id);
        if (!$o) throw new ApiException('Commande introuvable', 404);
        $this->orders->delete($id);
        $this->log($u, $r, 'Suppression', 'Commande ' . $o['number']);
        return $this->ok(['ok' => true]);
    }

    // ---------- E-mail / SMTP (superadmin) ----------
    #[Route('/api/admin/mail', methods: ['GET'])]
    public function mailGet(Request $r): JsonResponse
    {
        $this->user($r, self::SUPER);
        return $this->ok(['mail' => $this->mailCfg->masked(), 'logs' => $this->mail->recentLogs()]);
    }

    #[Route('/api/admin/mail', methods: ['PUT'])]
    public function mailSave(Request $r): JsonResponse
    {
        $u = $this->user($r, self::SUPER);
        if ($err = $this->mailCfg->save($this->body($r))) $this->fail($err);
        $this->log($u, $r, 'Modification', 'Configuration e-mail (SMTP)');
        return $this->ok(['mail' => $this->mailCfg->masked(), 'logs' => $this->mail->recentLogs()]);
    }

    #[Route('/api/admin/mail/test', methods: ['POST'])]
    public function mailTest(Request $r): JsonResponse
    {
        $u = $this->user($r, self::SUPER);
        $to = trim((string) ($this->body($r)['to'] ?? '')) ?: (string) $u['email'];
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) $this->fail(['to' => 'E-mail invalide']);
        $res = $this->mail->send($to, 'Test SMTP — BAÏA BEAUTY', $this->mail->layout('Votre e-mail fonctionne', '<p style="font-size:15px;line-height:1.6">Ce message confirme que la configuration SMTP du back-office est correcte.</p>'), 'test');
        $this->log($u, $r, 'Envoi', 'E-mail de test à ' . $to);
        return $this->ok(['sent' => $res['ok'], 'error' => $res['error'], 'logs' => $this->mail->recentLogs()]);
    }

    // ---------- Configuration SEO (superadmin) ----------
    #[Route('/api/admin/seo', methods: ['GET'])]
    public function seoGet(Request $r): JsonResponse
    {
        $this->user($r, self::SUPER);
        return $this->ok(['seoConfig' => $this->seoCfg->get()]);
    }

    #[Route('/api/admin/seo', methods: ['PUT'])]
    public function seoSave(Request $r): JsonResponse
    {
        $u = $this->user($r, self::SUPER);
        $res = $this->seoCfg->save($this->body($r));
        if ($res['errors']) $this->fail($res['errors']);
        $this->log($u, $r, 'Modification', 'Configuration SEO');
        return $this->ok(['seoConfig' => $this->seoCfg->get()]);
    }

    // ---------- Divers ----------
    #[Route('/api/admin/settings', methods: ['PUT'])]
    public function settingsUpdate(Request $r): JsonResponse
    {
        $u = $this->user($r, self::SUPER);
        if ($err = $this->settings->update($this->body($r))) $this->fail($err);
        $this->log($u, $r, 'Modification', 'Paramètres de la plateforme');
        return $this->ok(['settings' => $this->settings->all()]);
    }

    /** Contenu de la page d'accueil (textes, avantages, pied de page, animations). */
    #[Route('/api/admin/home', methods: ['PUT'])]
    public function homeSave(Request $r): JsonResponse
    {
        $u = $this->user($r, self::STAFF);
        if ($err = $this->home->save($this->body($r))) $this->fail($err);
        $this->log($u, $r, 'Modification', "Page d'accueil");
        return $this->ok(['home' => $this->home->get()]);
    }

    #[Route('/api/admin/campaigns', methods: ['POST'])]
    public function campaign(Request $r): JsonResponse
    {
        $u = $this->user($r, self::STAFF);
        $res = $this->reports->createCampaign($this->body($r), (int) $u['id']);
        if ($res['errors']) $this->fail($res['errors']);
        $this->log($u, $r, 'Création', 'Campagne ' . $res['campaign']['subject']);
        return $this->ok(['campaign' => $res['campaign']], 201);
    }

    #[Route('/api/admin/upload', methods: ['POST'])]
    public function upload(Request $r): JsonResponse
    {
        $u = $this->user($r, self::STAFF);
        $f = $r->files->get('file');
        if (!$f || !$f->isValid()) throw new ApiException('Fichier invalide', 422);
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($f->getPathname());
        $video = in_array($mime, ['video/mp4', 'video/webm'], true);
        if ($f->getSize() > ($video ? 40 : 4) * 1024 * 1024) throw new ApiException($video ? 'Vidéo trop lourde (40 Mo max)' : 'Image trop lourde (4 Mo max)', 422);
        $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif', 'video/mp4' => 'mp4', 'video/webm' => 'webm'][$mime] ?? null; // SVG volontairement refusé (scripts)
        if (!$ext || (!$video && !@getimagesize($f->getPathname()))) throw new ApiException('Format non supporté (images JPG, PNG, WEBP, GIF ; vidéos MP4, WEBM)', 422);
        $dir = $this->getParameter('kernel.project_dir') . '/public/uploads';
        if (!is_dir($dir)) mkdir($dir, 0775, true);
        $name = bin2hex(random_bytes(12)) . '.' . $ext;
        $f->move($dir, $name);
        $this->log($u, $r, 'Import', ($video ? 'Vidéo ' : 'Image ') . $name);
        return $this->ok(['url' => '/uploads/' . $name], 201);
    }

    #[Route('/api/admin/reset-demo', methods: ['POST'])]
    public function reset(Request $r): JsonResponse
    {
        $this->user($r, self::SUPER);
        $counts = $this->seeder->run();
        $r->getSession()->remove('admin_id');
        return $this->ok(['ok' => true, 'counts' => $counts]);
    }
}
