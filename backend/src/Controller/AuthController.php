<?php

namespace App\Controller;

use App\Exception\ApiException;
use App\Service\Accounts;
use App\Service\Orders;
use Doctrine\DBAL\Connection;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\RateLimiter\RateLimiterFactory;
use Symfony\Component\Routing\Attribute\Route;

/** Authentification des CLIENTS de la boutique (session serveur, mots de passe bcrypt, limitation anti brute-force). */
final class AuthController extends BaseApi
{
    public function __construct(
        private Accounts $accounts, private Orders $orders, private Connection $db, private \App\Service\Mail $mail,
        private RateLimiterFactory $loginLimiter, private RateLimiterFactory $registerLimiter,
    ) {}

    private function current(Request $r): ?array
    {
        $id = $r->getSession()->get('customer_id');
        $u = $id ? $this->accounts->byId((int) $id) : null;
        return $u && $u['role'] === 'customer' && $u['is_active'] ? $u : null;
    }

    private function need(Request $r): array
    {
        return $this->current($r) ?? throw new ApiException('Connexion requise', 401);
    }

    #[Route('/api/auth/me', methods: ['GET'])]
    public function me(Request $r): JsonResponse
    {
        $u = $this->current($r);
        return $this->ok(['user' => $u ? $this->accounts->customerOut($u) : null]);
    }

    #[Route('/api/auth/register', methods: ['POST'])]
    public function register(Request $r): JsonResponse
    {
        if (!$this->registerLimiter->create((string) $this->ip($r))->consume()->isAccepted()) throw new ApiException('Trop de tentatives. Réessayez plus tard.', 429);
        $res = $this->accounts->registerCustomer($this->body($r));
        if ($res['errors']) $this->fail($res['errors']);
        $in = $this->body($r);
        $lang = in_array($in['lang'] ?? 'fr', ['fr', 'en', 'ar'], true) ? (string) $in['lang'] : 'fr';
        $this->mail->accountWelcome((string) $res['user']['email'], (string) $res['user']['name'], $lang);
        $s = $r->getSession();
        $s->migrate(true);
        $s->set('customer_id', (int) $res['user']['id']);
        return $this->ok(['user' => $this->accounts->customerOut($res['user'])], 201);
    }

    #[Route('/api/auth/login', methods: ['POST'])]
    public function login(Request $r): JsonResponse
    {
        $in = $this->body($r);
        $email = mb_strtolower(trim((string) ($in['email'] ?? '')));
        if (!$this->loginLimiter->create('c|' . $this->ip($r) . '|' . $email)->consume()->isAccepted()) throw new ApiException('Trop de tentatives. Réessayez dans quelques minutes.', 429);
        $u = $this->accounts->byEmail($email);
        $ok = $this->accounts->verify($u, (string) ($in['password'] ?? ''));
        if (!$ok || $u['role'] !== 'customer' || !$u['is_active']) throw new ApiException('E-mail ou mot de passe incorrect', 401, ['password' => 'E-mail ou mot de passe incorrect']);
        $s = $r->getSession();
        $s->migrate(true); // évite la fixation de session
        $s->set('customer_id', (int) $u['id']);
        $this->accounts->touchLogin((int) $u['id']);
        return $this->ok(['user' => $this->accounts->customerOut($u)]);
    }

    #[Route('/api/auth/logout', methods: ['POST'])]
    public function logout(Request $r): JsonResponse
    {
        $r->getSession()->remove('customer_id');
        return $this->ok(['ok' => true]);
    }

    #[Route('/api/auth/profile', methods: ['PUT'])]
    public function profile(Request $r): JsonResponse
    {
        $u = $this->need($r);
        $res = $this->accounts->updateProfile((int) $u['id'], $this->body($r));
        if ($res['errors']) $this->fail($res['errors']);
        return $this->ok(['user' => $this->accounts->customerOut($res['user'])]);
    }

    #[Route('/api/auth/password', methods: ['PUT'])]
    public function password(Request $r): JsonResponse
    {
        $u = $this->need($r);
        $in = $this->body($r);
        $err = $this->accounts->changePassword((int) $u['id'], (string) ($in['current'] ?? ''), (string) ($in['next'] ?? ''));
        if ($err) $this->fail($err);
        return $this->ok(['ok' => true]);
    }

    #[Route('/api/me/orders', methods: ['GET'])]
    public function orders(Request $r): JsonResponse
    {
        $u = $this->need($r);
        return $this->ok(['orders' => $this->orders->forUser((int) $u['id'], (string) $u['email'])]);
    }

    #[Route('/api/me/wishlist', methods: ['GET'])]
    public function wishlist(Request $r): JsonResponse
    {
        $u = $this->need($r);
        return $this->ok(['ids' => array_map('intval', $this->db->fetchFirstColumn('SELECT product_id FROM wishlists WHERE user_id = ? ORDER BY created_at', [$u['id']]))]);
    }

    #[Route('/api/me/wishlist/{id}', requirements: ['id' => '\d+'], methods: ['PUT'])]
    public function toggleWish(int $id, Request $r): JsonResponse
    {
        $u = $this->need($r);
        if (!$this->db->fetchOne('SELECT id FROM products WHERE id = ?', [$id])) throw new ApiException('Produit introuvable', 404);
        $has = $this->db->fetchOne('SELECT COUNT(*) FROM wishlists WHERE user_id = ? AND product_id = ?', [$u['id'], $id]) > 0;
        if ($has) $this->db->delete('wishlists', ['user_id' => $u['id'], 'product_id' => $id]);
        else $this->db->insert('wishlists', ['user_id' => $u['id'], 'product_id' => $id, 'created_at' => (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d H:i:s')]);
        return $this->ok(['ids' => array_map('intval', $this->db->fetchFirstColumn('SELECT product_id FROM wishlists WHERE user_id = ? ORDER BY created_at', [$u['id']]))]);
    }
}
