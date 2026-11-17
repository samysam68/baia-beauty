<?php

namespace App\Service;

use Doctrine\DBAL\Connection;

/** Réglages SMTP modifiables par le superadmin. Le mot de passe est chiffré en base (libsodium, clé dérivée de APP_SECRET) et n'est jamais renvoyé au navigateur. */
final class MailConfig
{
    public function __construct(private Connection $db) {}

    public static function defaults(): array
    {
        return ['enabled' => false, 'host' => '', 'port' => 587, 'encryption' => 'tls', 'username' => '', 'password' => '', 'fromEmail' => '', 'fromName' => 'BAÏA BEAUTY', 'replyTo' => '', 'contactTo' => ''];
    }

    private static function key(): string
    {
        $s = Sms::env('APP_SECRET') ?: 'baia-dev-secret';
        return hash('sha256', 'mail|' . $s, true);
    }

    private static function enc(string $plain): string
    {
        if ($plain === '') return '';
        $n = random_bytes(SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
        return base64_encode($n . sodium_crypto_secretbox($plain, $n, self::key()));
    }

    private static function dec(string $b64): string
    {
        $raw = base64_decode($b64, true);
        if ($raw === false || strlen($raw) <= SODIUM_CRYPTO_SECRETBOX_NONCEBYTES) return '';
        $p = sodium_crypto_secretbox_open(substr($raw, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES), substr($raw, 0, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES), self::key());
        return $p === false ? '' : $p;
    }

    /** Configuration complète (mot de passe en clair) : usage interne uniquement. */
    public function full(): array
    {
        $d = self::defaults();
        $raw = $this->db->fetchOne('SELECT data FROM mail_config WHERE id = 1');
        $saved = $raw ? json_decode((string) $raw, true) : [];
        $c = is_array($saved) ? array_replace($d, array_intersect_key($saved, $d)) : $d;
        $c['password'] = self::dec((string) $c['password']);
        $c['port'] = (int) $c['port'];
        $c['enabled'] = (bool) $c['enabled'];
        return $c;
    }

    /** Version destinée au navigateur : sans mot de passe. */
    public function masked(): array
    {
        $c = $this->full();
        $c['passwordSet'] = $c['password'] !== '';
        unset($c['password']);
        return $c;
    }

    /** @return array<string,string> erreurs */
    public function save(array $in): array
    {
        $cur = $this->full();
        $e = [];
        $c = $cur;
        $c['enabled'] = !empty($in['enabled']);
        $str = function (string $k, int $max) use ($in, &$c, &$e): void {
            $v = trim((string) ($in[$k] ?? $c[$k]));
            if (mb_strlen($v) > $max || preg_match('/[\r\n]/', $v)) { $e[$k] = 'Valeur invalide'; return; }
            $c[$k] = $v;
        };
        foreach (['host' => 190, 'username' => 190, 'fromEmail' => 190, 'fromName' => 80, 'replyTo' => 190, 'contactTo' => 190] as $k => $m) $str($k, $m);
        if ($c['host'] !== '' && !preg_match('/^[A-Za-z0-9.\-]+$/', $c['host'])) $e['host'] = 'Nom de serveur invalide';
        $c['port'] = (int) ($in['port'] ?? $c['port']);
        if ($c['port'] < 1 || $c['port'] > 65535) $e['port'] = 'Port invalide';
        $c['encryption'] = (string) ($in['encryption'] ?? $c['encryption']);
        if (!in_array($c['encryption'], ['none', 'tls', 'ssl'], true)) $e['encryption'] = 'Chiffrement invalide';
        foreach (['fromEmail', 'replyTo', 'contactTo'] as $k) if ($c[$k] !== '' && !filter_var($c[$k], FILTER_VALIDATE_EMAIL)) $e[$k] = 'E-mail invalide';
        if (isset($in['password']) && $in['password'] !== '') $c['password'] = (string) $in['password']; // vide = on garde l'ancien
        if ($c['enabled']) {
            if ($c['host'] === '') $e['host'] = 'Serveur SMTP requis';
            if ($c['fromEmail'] === '') $e['fromEmail'] = 'Adresse expéditeur requise';
        }
        if ($e) return $e;
        $store = $c;
        $store['password'] = self::enc($c['password']);
        $this->db->executeStatement('INSERT INTO mail_config (id, data) VALUES (1, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)', [json_encode($store, JSON_UNESCAPED_UNICODE)]);
        return [];
    }
}
