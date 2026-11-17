<?php

namespace App\Service;

use Doctrine\DBAL\Connection;
use Psr\Log\LoggerInterface;
use Symfony\Contracts\HttpClient\HttpClientInterface;

/**
 * Temps réel :
 *  - Mercure   : notifications (cloche du back-office, statut de commande chez le client) via le hub Mercure
 *  - Socket.io : synchronisation instantanée des commandes / stocks / dashboards (serveur Node dans /realtime)
 *  - OneSignal : notifications push (si un compte OneSignal est configuré dans .env.local)
 * Chaque envoi est « best effort » : si un service est arrêté, l'application continue de fonctionner normalement.
 */
final class Realtime
{
    public function __construct(private HttpClientInterface $http, private Settings $settings, private Connection $db, private LoggerInterface $logger) {}

    /** Produits dont le stock vient de passer sous le seuil d'alerte. */
    public function lowStock(array $rows): array
    {
        $th = (int) $this->settings->all()['lowStockThreshold'];
        $out = [];
        foreach ($rows as $r) if ($r['stock'] <= $th && ($name = $this->db->fetchOne('SELECT name FROM products WHERE id = ?', [$r['id']]))) $out[] = ['id' => $r['id'], 'name' => $name, 'stock' => $r['stock']];
        return $out;
    }

    private static function b64(string $s): string
    {
        return rtrim(strtr(base64_encode($s), '+/', '-_'), '=');
    }

    /** JWT HS256 (utilisé pour Socket.io et pour Mercure). */
    public static function jwt(array $payload, string $secret): string
    {
        $h = self::b64(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
        $p = self::b64(json_encode($payload));
        return "$h.$p." . self::b64(hash_hmac('sha256', "$h.$p", $secret, true));
    }

    /** Interrupteur global : REALTIME_ENABLED=0 coupe Socket.io + Mercure (ex. hébergement de test sans serveur temps réel). */
    public function enabled(): bool
    {
        return Sms::env('REALTIME_ENABLED') !== '0';
    }

    public function mercureEnabled(): bool
    {
        return $this->enabled() && Sms::env('MERCURE_JWT_SECRET') !== '';
    }

    /** Jetons remis au navigateur de l'équipe : Socket.io (données live) + Mercure (notifications). */
    public function staffTokens(array $user): array
    {
        $exp = time() + 8 * 3600;
        return [
            'socketToken' => self::jwt(['sub' => (int) $user['id'], 'role' => $user['role'], 'exp' => $exp], Sms::env('REALTIME_SECRET')),
            'mercureToken' => self::jwt(['iss' => Sms::env('MERCURE_JWT_ISSUER') ?: 'https://localhost', 'sub' => 'staff-' . $user['id'], 'mercure' => ['subscribe' => ['/staff/events']], 'exp' => $exp], Sms::env('MERCURE_JWT_SECRET')),
            'topics' => ['/staff/events'], 'hub' => '/.well-known/mercure',
            'pushAppId' => Sms::env('ONESIGNAL_APP_ID') ?: null, 'externalId' => 'staff-' . $user['id'],
        ];
    }

    public function customerTokens(array $user): array
    {
        $exp = time() + 8 * 3600;
        $topic = '/customers/' . $user['id'] . '/orders';
        return [
            'mercureToken' => self::jwt(['iss' => Sms::env('MERCURE_JWT_ISSUER') ?: 'https://localhost', 'sub' => 'customer-' . $user['id'], 'mercure' => ['subscribe' => [$topic]], 'exp' => $exp], Sms::env('MERCURE_JWT_SECRET')),
            'topics' => [$topic], 'hub' => '/.well-known/mercure',
            'pushAppId' => Sms::env('ONESIGNAL_APP_ID') ?: null, 'externalId' => 'customer-' . $user['id'],
        ];
    }

    /** Diffusion Socket.io vers le serveur Node (salle « staff »). */
    public function emit(string $event, array $data): void
    {
        $url = Sms::env('REALTIME_URL');
        if ($url === '' || !$this->enabled()) return;
        try {
            $this->http->request('POST', rtrim($url, '/') . '/emit', ['json' => ['event' => $event, 'data' => $data, 'room' => 'staff'],
                'headers' => ['X-Internal-Secret' => Sms::env('REALTIME_SECRET')], 'timeout' => 1.5, 'max_duration' => 2])->getStatusCode();
        } catch (\Throwable $t) { $this->logger->info('Socket.io : serveur injoignable — ' . $t->getMessage()); }
    }

    private function mercure(string $topic, array $data): void
    {
        if (!$this->mercureEnabled()) return;
        $url = Sms::env('MERCURE_URL');
        if ($url === '') return;
        try {
            $token = self::jwt(['mercure' => ['publish' => ['*']], 'exp' => time() + 120], Sms::env('MERCURE_JWT_SECRET'));
            $this->http->request('POST', $url, ['headers' => ['Authorization' => 'Bearer ' . $token],
                'body' => ['topic' => $topic, 'data' => json_encode($data, JSON_UNESCAPED_UNICODE), 'private' => 'on'], 'timeout' => 1.5, 'max_duration' => 2])->getStatusCode();
        } catch (\Throwable $t) { $this->logger->warning('Mercure : publication impossible — ' . $t->getMessage()); }
    }

    private function push(array $externalIds, string $title, string $body, ?string $url): void
    {
        $app = Sms::env('ONESIGNAL_APP_ID');
        $key = Sms::env('ONESIGNAL_API_KEY');
        if ($app === '' || $key === '') return;
        try {
            $this->http->request('POST', 'https://api.onesignal.com/notifications', [
                'headers' => ['Authorization' => 'Key ' . $key, 'Content-Type' => 'application/json'],
                'json' => ['app_id' => $app, 'target_channel' => 'push', 'include_aliases' => ['external_id' => $externalIds],
                    'headings' => ['en' => $title, 'fr' => $title], 'contents' => ['en' => $body, 'fr' => $body], 'url' => $url],
                'timeout' => 4,
            ])->getStatusCode();
        } catch (\Throwable) { /* ignoré */ }
    }

    public function notifyStaff(string $kind, string $title, string $body, ?string $url = null): void
    {
        $this->mercure('/staff/events', ['kind' => $kind, 'title' => $title, 'body' => $body, 'url' => $url, 'at' => gmdate('c')]);
        $ids = array_map(fn ($i) => 'staff-' . $i, $this->db->fetchFirstColumn("SELECT id FROM users WHERE role IN ('superadmin','admin','manager') AND is_active = 1"));
        if ($ids) $this->push($ids, $title, $body, $url);
    }

    public function notifyCustomer(int $userId, string $title, string $body, ?string $url = null): void
    {
        $this->mercure('/customers/' . $userId . '/orders', ['kind' => 'order', 'title' => $title, 'body' => $body, 'url' => $url, 'at' => gmdate('c')]);
        $this->push(['customer-' . $userId], $title, $body, $url);
    }

    public function orderCreated(array $order, array $lowStock = []): void
    {
        $cur = $this->settings->all()['currency'];
        $this->emit('order:created', ['order' => $order]);
        $this->notifyStaff('order', 'Nouvelle commande ' . $order['number'], $order['customer'] . ' · ' . number_format($order['total'], 0, ',', ' ') . ' ' . $cur, '/admin/orders/' . $order['id']);
        foreach ($lowStock as $p) $this->notifyStaff('stock', 'Stock faible : ' . $p['name'], 'Il reste ' . $p['stock'] . ' unité(s).', '/admin/products/' . $p['id']);
    }

    public function orderUpdated(array $order, ?int $customerId = null): void
    {
        $this->emit('order:updated', ['order' => $order]);
        $labels = ['confirmed' => 'confirmée', 'shipped' => 'expédiée', 'delivered' => 'livrée', 'cancelled' => 'annulée', 'returned' => 'retournée'];
        if ($customerId && isset($labels[$order['status']])) {
            $this->notifyCustomer($customerId, 'Commande ' . $order['number'], 'Votre commande est ' . $labels[$order['status']] . '.', '/account?tab=orders');
        }
    }

    public function stockChanged(array $rows): void
    {
        if ($rows) $this->emit('stock:changed', ['rows' => $rows]);
    }

    public function productChanged(array $product): void
    {
        $this->emit('product:changed', ['product' => $product]);
    }
}
