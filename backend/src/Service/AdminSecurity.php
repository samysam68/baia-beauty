<?php

namespace App\Service;

use Doctrine\DBAL\Connection;

/**
 * Sécurité du back-office : double authentification TOTP (RFC 6238, Google Authenticator / Authy / Microsoft Authenticator),
 * codes de secours, verrouillage de compte après échecs répétés, politique de mots de passe renforcée pour l'équipe.
 */
final class AdminSecurity
{
    public const MAX_FAILS = 5;          // échecs avant verrouillage
    public const LOCK_MINUTES = 15;      // durée du verrouillage
    public const SESSION_TTL = 7200;     // durée de session du back-office : 2 h
    private const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    public function __construct(private Connection $db) {}

    private static function now(): string
    {
        return (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d H:i:s');
    }

    // ---------- Mots de passe (équipe) ----------
    private const COMMON = ['password', 'motdepasse', 'azerty', 'qwerty', 'admin', 'super', 'manager', 'baia', 'beauty', '123456', 'welcome', 'bienvenue', 'letmein'];

    public static function staffPasswordError(string $pw, string $email = '', ?string $currentHash = null): ?string
    {
        if (strlen($pw) < 12) return '12 caractères minimum';
        if (strlen($pw) > 200) return 'Mot de passe trop long';
        if (!preg_match('/[a-z]/', $pw) || !preg_match('/[A-Z]/', $pw)) return 'Mélangez majuscules et minuscules';
        if (!preg_match('/\d/', $pw)) return 'Ajoutez au moins un chiffre';
        if (!preg_match('/[^A-Za-z0-9]/', $pw)) return 'Ajoutez au moins un symbole (ex. ! ? # @ -)';
        $low = strtolower($pw);
        foreach (self::COMMON as $w) if (str_contains($low, $w)) return 'Évitez les mots courants (« ' . $w . ' », « baia »…)';
        $local = strtolower(explode('@', $email)[0] ?? '');
        if (strlen($local) >= 4 && str_contains($low, $local)) return 'Ne reprenez pas votre identifiant dans le mot de passe';
        if (preg_match('/(.)\1{3,}/', $pw)) return 'Évitez les répétitions (aaaa, 1111…)';
        if ($currentHash && password_verify($pw, $currentHash)) return 'Choisissez un mot de passe différent de l’actuel';
        return null;
    }

    // ---------- Verrouillage de compte ----------
    /** Secondes restantes de verrouillage (0 si le compte n'est pas verrouillé). */
    public function lockedFor(array $u): int
    {
        if (empty($u['locked_until'])) return 0;
        $left = strtotime($u['locked_until'] . ' UTC') - time();
        return max(0, $left);
    }

    public function fail(array $u): void
    {
        $n = (int) ($u['failed_logins'] ?? 0) + 1;
        if ($n >= self::MAX_FAILS) {
            $this->db->update('users', ['failed_logins' => 0, 'locked_until' => (new \DateTimeImmutable('+' . self::LOCK_MINUTES . ' minutes', new \DateTimeZone('UTC')))->format('Y-m-d H:i:s')], ['id' => $u['id']]);
        } else {
            $this->db->update('users', ['failed_logins' => $n], ['id' => $u['id']]);
        }
    }

    public function succeed(int $id): void
    {
        $this->db->update('users', ['failed_logins' => 0, 'locked_until' => null], ['id' => $id]);
    }

    // ---------- Chiffrement du secret TOTP ----------
    private static function key(): string
    {
        return hash('sha256', 'totp|' . (Sms::env('APP_SECRET') ?: 'baia-dev-secret'), true);
    }

    private static function enc(string $plain): string
    {
        $n = random_bytes(SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
        return base64_encode($n . sodium_crypto_secretbox($plain, $n, self::key()));
    }

    private static function dec(?string $b64): string
    {
        $raw = $b64 ? base64_decode($b64, true) : false;
        if ($raw === false || strlen($raw) <= SODIUM_CRYPTO_SECRETBOX_NONCEBYTES) return '';
        $p = sodium_crypto_secretbox_open(substr($raw, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES), substr($raw, 0, SODIUM_CRYPTO_SECRETBOX_NONCEBYTES), self::key());
        return $p === false ? '' : $p;
    }

    // ---------- TOTP ----------
    private static function b32encode(string $bin): string
    {
        $bits = '';
        foreach (str_split($bin) as $c) $bits .= str_pad(decbin(ord($c)), 8, '0', STR_PAD_LEFT);
        $out = '';
        foreach (str_split($bits, 5) as $chunk) $out .= self::B32[bindec(str_pad($chunk, 5, '0'))];
        return $out;
    }

    private static function b32decode(string $s): string
    {
        $bits = '';
        foreach (str_split(strtoupper($s)) as $c) { $p = strpos(self::B32, $c); if ($p !== false) $bits .= str_pad(decbin($p), 5, '0', STR_PAD_LEFT); }
        $out = '';
        foreach (str_split($bits, 8) as $byte) if (strlen($byte) === 8) $out .= chr(bindec($byte));
        return $out;
    }

    private static function code(string $secretB32, int $counter): string
    {
        $h = hash_hmac('sha1', pack('N2', 0, $counter), self::b32decode($secretB32), true);
        $o = ord($h[19]) & 0xf;
        $v = ((ord($h[$o]) & 0x7f) << 24) | (ord($h[$o + 1]) << 16) | (ord($h[$o + 2]) << 8) | ord($h[$o + 3]);
        return str_pad((string) ($v % 1000000), 6, '0', STR_PAD_LEFT);
    }

    /** Démarre l'activation : génère un secret (stocké chiffré, non actif tant qu'il n'est pas confirmé). */
    public function beginSetup(int $userId, string $email): array
    {
        $secret = self::b32encode(random_bytes(20));
        $this->db->update('users', ['totp_secret' => self::enc($secret), 'totp_enabled' => 0, 'totp_last' => 0], ['id' => $userId]);
        $issuer = 'BAÏA BEAUTY';
        return ['secret' => trim(chunk_split($secret, 4, ' ')), 'uri' => 'otpauth://totp/' . rawurlencode($issuer . ':' . $email) . '?secret=' . $secret . '&issuer=' . rawurlencode($issuer) . '&algorithm=SHA1&digits=6&period=30'];
    }

    /** Vérifie un code à 6 chiffres (fenêtre ±30 s) ; refuse la réutilisation d'un code déjà accepté. */
    public function verifyCode(array $u, string $code): bool
    {
        $code = preg_replace('/\s+/', '', $code);
        if (!preg_match('/^\d{6}$/', (string) $code)) return false;
        $secret = self::dec($u['totp_secret'] ?? null);
        if ($secret === '') return false;
        $now = intdiv(time(), 30);
        for ($i = -1; $i <= 1; $i++) {
            $c = $now + $i;
            if ($c > (int) ($u['totp_last'] ?? 0) && hash_equals(self::code($secret, $c), $code)) {
                $this->db->update('users', ['totp_last' => $c], ['id' => $u['id']]);
                return true;
            }
        }
        return false;
    }

    /** Active la double authentification (après vérification d'un premier code) et renvoie 8 codes de secours (affichés une seule fois). */
    public function enable(int $userId): array
    {
        $plain = [];
        $hashes = [];
        for ($i = 0; $i < 8; $i++) {
            $c = strtoupper(bin2hex(random_bytes(2)) . '-' . bin2hex(random_bytes(2)));
            $plain[] = $c;
            $hashes[] = password_hash($c, PASSWORD_DEFAULT);
        }
        $this->db->update('users', ['totp_enabled' => 1, 'totp_recovery' => json_encode($hashes)], ['id' => $userId]);
        return $plain;
    }

    public function disable(int $userId): void
    {
        $this->db->update('users', ['totp_enabled' => 0, 'totp_secret' => null, 'totp_recovery' => null, 'totp_last' => 0], ['id' => $userId]);
    }

    /** Utilise (et consomme) un code de secours. */
    public function useRecovery(array $u, string $code): bool
    {
        $code = strtoupper(trim($code));
        if (!preg_match('/^[0-9A-F]{4}-[0-9A-F]{4}$/', $code)) return false;
        $hashes = json_decode((string) ($u['totp_recovery'] ?? '[]'), true) ?: [];
        foreach ($hashes as $i => $h) {
            if (password_verify($code, $h)) {
                unset($hashes[$i]);
                $this->db->update('users', ['totp_recovery' => json_encode(array_values($hashes))], ['id' => $u['id']]);
                return true;
            }
        }
        return false;
    }

    public function recoveryLeft(array $u): int
    {
        return count(json_decode((string) ($u['totp_recovery'] ?? '[]'), true) ?: []);
    }
}
