<?php

namespace App\Service;

use Doctrine\DBAL\Connection;

/** Code de vérification par SMS : 6 chiffres, valable 5 min, 5 essais max, jamais stocké en clair, limité par numéro et par IP. */
final class Otp
{
    public function __construct(private Connection $db, private Sms $sms) {}

    private static function now(): \DateTimeImmutable
    {
        return new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
    }

    private static function key(string $phone, string $country): ?string
    {
        $n = Sms::normalize($phone, $country);
        return $n ? preg_replace('/\D/', '', $n) : null;
    }

    private function hash(string $code, string $phoneKey): string
    {
        return hash_hmac('sha256', $code, Sms::env('APP_SECRET') . '|' . $phoneKey);
    }

    /** @return array{ok:bool,error:?string,expiresIn:int,devCode:?string} */
    public function send(string $phone, string $country, ?string $ip): array
    {
        $key = self::key($phone, $country);
        if (!$key) return ['ok' => false, 'error' => 'Numéro de téléphone invalide', 'expiresIn' => 0, 'devCode' => null];
        $since = self::now()->modify('-10 minutes')->format('Y-m-d H:i:s');
        if ((int) $this->db->fetchOne('SELECT COUNT(*) FROM otp_codes WHERE phone = ? AND created_at > ?', [$key, $since]) >= 3) {
            return ['ok' => false, 'error' => 'Trop de demandes pour ce numéro. Réessayez dans quelques minutes.', 'expiresIn' => 0, 'devCode' => null];
        }
        if ($ip && (int) $this->db->fetchOne('SELECT COUNT(*) FROM otp_codes WHERE ip_address = ? AND created_at > ?', [$ip, self::now()->modify('-1 hour')->format('Y-m-d H:i:s')]) >= 12) {
            return ['ok' => false, 'error' => 'Trop de demandes. Réessayez plus tard.', 'expiresIn' => 0, 'devCode' => null];
        }
        $code = (string) random_int(100000, 999999);
        $this->db->insert('otp_codes', ['phone' => $key, 'code_hash' => $this->hash($code, $key), 'expires_at' => self::now()->modify('+5 minutes')->format('Y-m-d H:i:s'),
            'ip_address' => $ip, 'created_at' => self::now()->format('Y-m-d H:i:s')]);
        $r = $this->sms->send($phone, $country, "BAIA : votre code de vérification est $code. Valable 5 minutes. Ne le partagez avec personne.", 'otp');
        if (!$r['ok']) return ['ok' => false, 'error' => 'Envoi du SMS impossible : ' . ($r['error'] ?? 'erreur'), 'expiresIn' => 0, 'devCode' => null];
        return ['ok' => true, 'error' => null, 'expiresIn' => 300, 'devCode' => Sms::env('SMS_ECHO_OTP') === '1' ? $code : null];
    }

    /** @return array{ok:bool,error:?string,token:?string} */
    public function verify(string $phone, string $country, string $code): array
    {
        $key = self::key($phone, $country);
        if (!$key || !preg_match('/^\d{6}$/', $code)) return ['ok' => false, 'error' => 'Code invalide', 'token' => null];
        $row = $this->db->fetchAssociative('SELECT * FROM otp_codes WHERE phone = ? AND verified_at IS NULL AND expires_at > ? ORDER BY id DESC LIMIT 1', [$key, self::now()->format('Y-m-d H:i:s')]);
        if (!$row) return ['ok' => false, 'error' => 'Code expiré. Demandez un nouveau code.', 'token' => null];
        if ((int) $row['attempts'] >= 5) return ['ok' => false, 'error' => 'Trop d\'essais. Demandez un nouveau code.', 'token' => null];
        $this->db->executeStatement('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?', [$row['id']]);
        if (!hash_equals((string) $row['code_hash'], $this->hash($code, $key))) return ['ok' => false, 'error' => 'Code incorrect', 'token' => null];
        $token = bin2hex(random_bytes(16));
        $this->db->update('otp_codes', ['verified_at' => self::now()->format('Y-m-d H:i:s'), 'token' => $token], ['id' => $row['id']]);
        return ['ok' => true, 'error' => null, 'token' => $token];
    }

    /** Jeton à usage unique, valable 30 min après la vérification, lié au numéro. */
    public function consume(string $token, string $phone, string $country): bool
    {
        $key = self::key($phone, $country);
        if (!$key || !preg_match('/^[a-f0-9]{32}$/', $token)) return false;
        $row = $this->db->fetchAssociative('SELECT id FROM otp_codes WHERE token = ? AND phone = ? AND verified_at > ?', [$token, $key, self::now()->modify('-30 minutes')->format('Y-m-d H:i:s')]);
        if (!$row) return false;
        $this->db->update('otp_codes', ['token' => null], ['id' => $row['id']]);
        return true;
    }
}
