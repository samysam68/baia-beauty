<?php

namespace App\Service;

use Doctrine\DBAL\Connection;

/** Journal d'activité, campagnes, abonnés et trafic (sessions / pages vues / entonnoir). */
final class Reports
{
    public function __construct(private Connection $db, private Collections $cols, private Mail $mail) {}

    private static function now(): string
    {
        return (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d H:i:s');
    }

    public function log(?array $user, string $action, string $entity, ?string $ip = null): void
    {
        $this->db->insert('activity_log', ['user_id' => $user['id'] ?? null, 'user_name' => $user['name'] ?? 'Système', 'action' => $action,
            'entity' => mb_substr($entity, 0, 250), 'ip_address' => $ip, 'created_at' => self::now()]);
    }

    public function activity(): array
    {
        return array_map(fn ($r) => ['id' => (int) $r['id'], 'date' => Collections::iso($r['created_at']), 'user' => $r['user_name'], 'action' => $r['action'], 'entity' => $r['entity']],
            $this->db->fetchAllAssociative('SELECT * FROM activity_log ORDER BY id DESC LIMIT 300'));
    }

    public function campaigns(): array
    {
        return array_map(fn ($r) => ['id' => (int) $r['id'], 'subject' => $r['subject'], 'body' => $r['body'], 'segment' => (string) $r['segment'], 'recipients' => (int) $r['recipients'],
            'date' => Collections::iso($r['sent_at']), 'by' => (string) $r['by_name']],
            $this->db->fetchAllAssociative('SELECT c.*, u.name AS by_name FROM campaigns c LEFT JOIN users u ON u.id = c.sent_by ORDER BY c.sent_at DESC, c.id DESC'));
    }

    /** @return array{campaign:?array,errors:array<string,string>} */
    public function createCampaign(array $in, int $byUserId): array
    {
        $e = [];
        $subject = trim((string) ($in['subject'] ?? ''));
        $body = trim((string) ($in['body'] ?? ''));
        if ($subject === '' || mb_strlen($subject) > 150) $e['subject'] = 'Objet requis';
        if ($body === '' || mb_strlen($body) > 5000) $e['body'] = 'Message requis';
        $lang = (string) ($in['lang'] ?? 'all');
        $source = (string) ($in['source'] ?? 'all');
        $where = ['unsubscribed_at IS NULL'];
        $p = [];
        if ($lang !== 'all') { if (!in_array($lang, ['fr', 'en', 'ar'], true)) $e['lang'] = 'Langue invalide'; else { $where[] = 'lang = ?'; $p[] = $lang; } }
        if ($source !== 'all') { if (!in_array($source, ['popup', 'footer', 'checkout', 'account', 'admin'], true)) $e['source'] = 'Source invalide'; else { $where[] = 'source = ?'; $p[] = $source; } }
        if ($e) return ['campaign' => null, 'errors' => $e];
        $n = (int) $this->db->fetchOne('SELECT COUNT(*) FROM newsletter_subscribers WHERE ' . implode(' AND ', $where), $p);
        if ($n === 0) return ['campaign' => null, 'errors' => ['recipients' => 'Aucun destinataire']];
        if (!$this->mail->configured()) return ['campaign' => null, 'errors' => ['recipients' => 'E-mail non configuré : renseignez le SMTP (Administration > E-mail) puis activez-le.']];
        $rows = $this->db->fetchAllAssociative('SELECT email, lang FROM newsletter_subscribers WHERE ' . implode(' AND ', $where) . ' LIMIT 1000', $p);
        $sent = 0;
        $lastErr = null;
        $paras = '';
        foreach (preg_split('/\R{2,}/', $body) ?: [] as $para) $paras .= '<p style="font-size:15px;line-height:1.6">' . nl2br(Mail::h(trim($para))) . '</p>';
        foreach ($rows as $row) {
            $foot = ' · <a href="' . Mail::h($this->mail->unsubLink($row['email'])) . '" style="color:#5f6b78">' . ($row['lang'] === 'ar' ? 'إلغاء الاشتراك' : ($row['lang'] === 'en' ? 'Unsubscribe' : 'Se désinscrire')) . '</a>';
            $res = $this->mail->send($row['email'], $subject, $this->mail->layout($subject, $paras, $row['lang'] === 'ar', $foot), 'campaign');
            if ($res['ok']) $sent++; else $lastErr = $res['error'];
        }
        if ($sent === 0) return ['campaign' => null, 'errors' => ['recipients' => 'Aucun e-mail envoyé : ' . ($lastErr ?? 'erreur SMTP')]];
        $n = $sent;
        $this->db->insert('campaigns', ['subject' => $subject, 'body' => $body, 'segment' => ($lang === 'all' ? 'Toutes langues' : strtoupper($lang)) . ' · ' . ($source === 'all' ? 'toutes sources' : $source),
            'recipients' => $n, 'sent_by' => $byUserId, 'sent_at' => self::now()]);
        $id = (int) $this->db->lastInsertId();
        return ['campaign' => array_values(array_filter($this->campaigns(), fn ($c) => $c['id'] === $id))[0] ?? null, 'errors' => []];
    }

    public function unsubscribe(string $email): void
    {
        $this->db->executeStatement('UPDATE newsletter_subscribers SET unsubscribed_at = ? WHERE email = ? AND unsubscribed_at IS NULL', [self::now(), mb_strtolower(trim($email))]);
    }

    public function subscribe(string $email, string $source, string $lang, string $promo): array
    {
        $email = mb_strtolower(trim($email));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($email) > 190) return ['ok' => false, 'error' => 'E-mail invalide'];
        $row = $this->db->fetchAssociative('SELECT id, unsubscribed_at FROM newsletter_subscribers WHERE email = ?', [$email]);
        if ($row) {
            if ($row['unsubscribed_at'] !== null) $this->db->update('newsletter_subscribers', ['unsubscribed_at' => null], ['id' => $row['id']]);
            return ['ok' => true, 'new' => false];
        }
        $this->db->insert('newsletter_subscribers', ['email' => $email, 'source' => in_array($source, ['popup', 'footer', 'checkout', 'account'], true) ? $source : 'popup',
            'lang' => in_array($lang, ['fr', 'en', 'ar'], true) ? $lang : 'fr', 'promo_code_sent' => $promo, 'subscribed_at' => self::now()]);
        return ['ok' => true, 'new' => true];
    }

    // ---------- Suivi de trafic ----------
    public function startSession(string $sessionKey, string $visitorKey, ?int $userId, ?string $ip, ?string $ua, ?string $referrer, ?string $lang): void
    {
        if ($this->db->fetchOne('SELECT id FROM sessions WHERE session_key = ?', [$sessionKey])) return;
        $device = $ua && preg_match('/iPad|Tablet/i', $ua) ? 'tablet' : ($ua && preg_match('/Mobi|Android|iPhone/i', $ua) ? 'mobile' : 'desktop');
        $country = null;
        if ($lang && preg_match('/[a-z]{2}[-_]([A-Z]{2})/', $lang, $m)) $country = $m[1]; // approximation (pas de base GeoIP en local)
        $now = self::now();
        // INSERT IGNORE : deux requêtes simultanées (double rendu React en dev) ne doivent pas provoquer d'erreur 500
        $this->db->executeStatement('INSERT IGNORE INTO sessions (session_key, visitor_key, user_id, ip_address, country, device, user_agent, referrer, started_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [$sessionKey, $visitorKey, $userId, $ip, $country, $device, $ua ? mb_substr($ua, 0, 300) : null, $referrer ? mb_substr($referrer, 0, 300) : null, $now, $now]);
    }

    public function view(string $sessionKey, ?int $productId, string $url): void
    {
        $sid = $this->db->fetchOne('SELECT id FROM sessions WHERE session_key = ?', [$sessionKey]);
        if (!$sid) return;
        if ($productId !== null && !$this->db->fetchOne('SELECT id FROM products WHERE id = ?', [$productId])) $productId = null;
        $now = self::now();
        $this->db->insert('page_views', ['session_id' => $sid, 'product_id' => $productId, 'url' => mb_substr($url, 0, 300), 'viewed_at' => $now]);
        $this->db->update('sessions', ['last_seen_at' => $now], ['id' => $sid]);
        if ($productId !== null) $this->db->executeStatement('UPDATE products SET views_count = views_count + 1 WHERE id = ?', [$productId]);
    }

    public function event(string $sessionKey, string $step, ?int $productId, ?string $detail): void
    {
        if (!in_array($step, ['view_product', 'add_to_cart', 'view_cart', 'begin_checkout', 'submit_checkout', 'purchase'], true)) return;
        $sid = $this->db->fetchOne('SELECT id FROM sessions WHERE session_key = ?', [$sessionKey]);
        if (!$sid) return;
        $this->db->insert('funnel_events', ['session_id' => $sid, 'step' => $step, 'product_id' => $productId, 'detail' => $detail ? mb_substr($detail, 0, 250) : null, 'created_at' => self::now()]);
    }

    /** @return list<array<string,mixed>> une ligne par jour, même forme que le tableau de bord le demande */
    public function traffic(string $from, string $to): array
    {
        $rows = [];
        $get = function (string $d) use (&$rows): array {
            return $rows[$d] ??= ['date' => $d, 'sessions' => 0, 'users' => 0, 'newUsers' => 0, 'pageViews' => 0, 'addToCart' => 0, 'beginCheckout' => 0, 'purchases' => 0,
                'countries' => [], 'devices' => [], 'views' => new \stdClass()];
        };
        $a = $from . ' 00:00:00';
        $b = $to . ' 23:59:59';
        foreach ($this->db->fetchAllAssociative('SELECT DATE(started_at) d, COUNT(*) s, COUNT(DISTINCT visitor_key) u FROM sessions WHERE started_at BETWEEN ? AND ? GROUP BY d', [$a, $b]) as $r) {
            $x = $get($r['d']); $x['sessions'] = (int) $r['s']; $x['users'] = (int) $r['u']; $rows[$r['d']] = $x;
        }
        foreach ($this->db->fetchAllAssociative('SELECT f d, COUNT(*) n FROM (SELECT visitor_key, DATE(MIN(started_at)) f FROM sessions WHERE visitor_key IS NOT NULL GROUP BY visitor_key) t WHERE f BETWEEN ? AND ? GROUP BY f', [$from, $to]) as $r) {
            $x = $get($r['d']); $x['newUsers'] = (int) $r['n']; $rows[$r['d']] = $x;
        }
        foreach ($this->db->fetchAllAssociative('SELECT DATE(viewed_at) d, COUNT(*) n FROM page_views WHERE viewed_at BETWEEN ? AND ? GROUP BY d', [$a, $b]) as $r) {
            $x = $get($r['d']); $x['pageViews'] = (int) $r['n']; $rows[$r['d']] = $x;
        }
        foreach ($this->db->fetchAllAssociative('SELECT DATE(created_at) d, step, COUNT(*) n FROM funnel_events WHERE created_at BETWEEN ? AND ? GROUP BY d, step', [$a, $b]) as $r) {
            $x = $get($r['d']);
            if ($r['step'] === 'add_to_cart') $x['addToCart'] = (int) $r['n'];
            if ($r['step'] === 'begin_checkout') $x['beginCheckout'] = (int) $r['n'];
            if ($r['step'] === 'purchase') $x['purchases'] = (int) $r['n'];
            $rows[$r['d']] = $x;
        }
        foreach ($this->db->fetchAllAssociative("SELECT DATE(started_at) d, COALESCE(country, 'Autres') c, COUNT(*) n FROM sessions WHERE started_at BETWEEN ? AND ? GROUP BY d, c", [$a, $b]) as $r) {
            $x = $get($r['d']); $key = in_array($r['c'], ['DZ', 'TN', 'FR'], true) ? $r['c'] : 'Autres'; $x['countries'][$key] = ($x['countries'][$key] ?? 0) + (int) $r['n']; $rows[$r['d']] = $x;
        }
        foreach ($this->db->fetchAllAssociative("SELECT DATE(started_at) d, COALESCE(device, 'desktop') c, COUNT(*) n FROM sessions WHERE started_at BETWEEN ? AND ? GROUP BY d, c", [$a, $b]) as $r) {
            $x = $get($r['d']); $key = ['mobile' => 'Mobile', 'tablet' => 'Tablette', 'desktop' => 'Ordinateur'][$r['c']] ?? 'Ordinateur'; $x['devices'][$key] = (int) $r['n']; $rows[$r['d']] = $x;
        }
        $views = [];
        foreach ($this->db->fetchAllAssociative('SELECT DATE(viewed_at) d, product_id p, COUNT(*) n FROM page_views WHERE product_id IS NOT NULL AND viewed_at BETWEEN ? AND ? GROUP BY d, p', [$a, $b]) as $r) $views[$r['d']][(int) $r['p']] = (int) $r['n'];
        foreach ($views as $d => $v) { $x = $get($d); $x['views'] = $v; $rows[$d] = $x; }
        ksort($rows);
        return array_values($rows);
    }

    // ---------- Recherches des visiteurs ----------
    public function logSearch(string $q, int $results, ?string $sessionKey, ?string $lang): void
    {
        $sid = $sessionKey ? $this->db->fetchOne('SELECT id FROM sessions WHERE session_key = ?', [$sessionKey]) : null;
        $this->db->insert('search_logs', ['query' => $q, 'results_count' => $results, 'session_id' => $sid ?: null, 'lang' => $lang, 'created_at' => self::now()]);
    }

    public function searchStats(string $from, string $to): array
    {
        $a = $from . ' 00:00:00';
        $b = $to . ' 23:59:59';
        $t = $this->db->fetchAssociative('SELECT COUNT(*) total, COUNT(DISTINCT query) uniq, COALESCE(SUM(results_count = 0), 0) zero FROM search_logs WHERE created_at BETWEEN ? AND ?', [$a, $b]) ?: [];
        return [
            'total' => (int) ($t['total'] ?? 0), 'unique' => (int) ($t['uniq'] ?? 0), 'zero' => (int) ($t['zero'] ?? 0),
            'top' => array_map(fn ($r) => ['query' => $r['query'], 'count' => (int) $r['n'], 'avgResults' => (int) round((float) $r['r'])],
                $this->db->fetchAllAssociative('SELECT query, COUNT(*) n, AVG(results_count) r FROM search_logs WHERE created_at BETWEEN ? AND ? GROUP BY query ORDER BY n DESC LIMIT 15', [$a, $b])),
            'noResults' => array_map(fn ($r) => ['query' => $r['query'], 'count' => (int) $r['n']],
                $this->db->fetchAllAssociative('SELECT query, COUNT(*) n FROM search_logs WHERE results_count = 0 AND created_at BETWEEN ? AND ? GROUP BY query ORDER BY n DESC LIMIT 15', [$a, $b])),
            'daily' => array_map(fn ($r) => ['date' => $r['d'], 'count' => (int) $r['n']],
                $this->db->fetchAllAssociative('SELECT DATE(created_at) d, COUNT(*) n FROM search_logs WHERE created_at BETWEEN ? AND ? GROUP BY d ORDER BY d', [$a, $b])),
        ];
    }
}
