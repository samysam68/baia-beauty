<?php

namespace App\Service;

use Doctrine\DBAL\Connection;
use Symfony\Contracts\HttpClient\HttpClientInterface;

/**
 * SMS : confirmation de commande, suivi de livraison, code de vérification (OTP).
 * Fournisseur choisi dans Back-office > Paramètres (simulation | twilio | infobip) ; identifiants dans backend/.env.local.
 * En mode « simulation » rien n'est envoyé : le message est seulement enregistré dans le journal SMS.
 */
final class Sms
{
    public const PROVIDERS = [
        'simulation' => 'Simulation (aucun SMS réel)',
        'twilio' => 'Twilio',
        'infobip' => 'Infobip',
    ];

    public function __construct(private Connection $db, private Settings $settings, private HttpClientInterface $http) {}

    public static function env(string $k): string
    {
        $v = $_ENV[$k] ?? $_SERVER[$k] ?? getenv($k);
        return is_string($v) ? $v : '';
    }

    public function configured(string $provider): bool
    {
        return match ($provider) {
            'twilio' => self::env('TWILIO_ACCOUNT_SID') !== '' && self::env('TWILIO_AUTH_TOKEN') !== '' && self::env('TWILIO_FROM') !== '',
            'infobip' => self::env('INFOBIP_BASE_URL') !== '' && self::env('INFOBIP_API_KEY') !== '',
            default => true,
        };
    }

    /** Numéro international (E.164) à partir d'un numéro algérien / tunisien saisi localement. */
    public static function normalize(string $phone, string $country = 'DZ'): ?string
    {
        $p = preg_replace('/[\s.\-()]/', '', $phone) ?? '';
        if (str_starts_with($p, '00')) $p = '+' . substr($p, 2);
        if (str_starts_with($p, '+')) return preg_match('/^\+\d{8,15}$/', $p) ? $p : null;
        if ($country === 'DZ') {
            if (preg_match('/^0([567]\d{8})$/', $p, $m)) return '+213' . $m[1];
            if (preg_match('/^([567]\d{8})$/', $p, $m)) return '+213' . $m[1];
            if (preg_match('/^0(\d{8,9})$/', $p, $m)) return '+213' . $m[1];
        } else {
            if (preg_match('/^(\d{8})$/', $p, $m)) return '+216' . $m[1];
            if (preg_match('/^216(\d{8})$/', $p, $m)) return '+216' . $m[1];
        }
        return null;
    }

    /** @return array{ok:bool,status:string,error:?string,id:?int} */
    public function send(string $phone, string $country, string $message, string $type = 'order', ?int $orderId = null): array
    {
        $to = self::normalize($phone, $country);
        $provider = (string) ($this->settings->all()['smsProvider'] ?: 'simulation');
        if (!isset(self::PROVIDERS[$provider])) $provider = 'simulation';
        $this->db->insert('sms_logs', ['phone' => $to ?? mb_substr($phone, 0, 30), 'type' => $type, 'message' => mb_substr($type === 'otp' ? (preg_replace('/\d{6}/', '••••••', $message) ?? $message) : $message, 0, 480), 'provider' => $provider, 'status' => 'queued',
            'order_id' => $orderId, 'created_at' => (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d H:i:s')]);
        $id = (int) $this->db->lastInsertId();
        if (!$to) return $this->done($id, 'failed', 'Numéro de téléphone invalide');
        try {
            if ($provider === 'twilio') {
                if (!$this->configured('twilio')) return $this->done($id, 'failed', 'Twilio non configuré (.env.local)');
                $r = $this->http->request('POST', 'https://api.twilio.com/2010-04-01/Accounts/' . self::env('TWILIO_ACCOUNT_SID') . '/Messages.json', [
                    'auth_basic' => [self::env('TWILIO_ACCOUNT_SID'), self::env('TWILIO_AUTH_TOKEN')],
                    'body' => ['To' => $to, 'From' => self::env('TWILIO_FROM'), 'Body' => $message], 'timeout' => 8,
                ]);
                if ($r->getStatusCode() >= 300) return $this->done($id, 'failed', 'Twilio : HTTP ' . $r->getStatusCode() . ' ' . mb_substr($r->getContent(false), 0, 150));
            } elseif ($provider === 'infobip') {
                if (!$this->configured('infobip')) return $this->done($id, 'failed', 'Infobip non configuré (.env.local)');
                $r = $this->http->request('POST', rtrim(self::env('INFOBIP_BASE_URL'), '/') . '/sms/2/text/advanced', [
                    'headers' => ['Authorization' => 'App ' . self::env('INFOBIP_API_KEY'), 'Accept' => 'application/json'],
                    'json' => ['messages' => [['from' => self::env('INFOBIP_SENDER') ?: 'BAIA', 'destinations' => [['to' => ltrim($to, '+')]], 'text' => $message]]], 'timeout' => 8,
                ]);
                if ($r->getStatusCode() >= 300) return $this->done($id, 'failed', 'Infobip : HTTP ' . $r->getStatusCode() . ' ' . mb_substr($r->getContent(false), 0, 150));
            }
            // simulation : on considère le message « envoyé » dans le journal uniquement
            return $this->done($id, 'sent', null);
        } catch (\Throwable $t) {
            return $this->done($id, 'failed', mb_substr($t->getMessage(), 0, 240));
        }
    }

    private function done(int $id, string $status, ?string $error): array
    {
        $this->db->update('sms_logs', ['status' => $status, 'error' => $error], ['id' => $id]);
        return ['ok' => $status === 'sent', 'status' => $status, 'error' => $error, 'id' => $id];
    }

    private static function money(float $n, string $cur): string
    {
        return number_format($n, $n == floor($n) ? 0 : 2, ',', ' ') . ' ' . $cur;
    }

    public function orderConfirmation(array $order): void
    {
        $s = $this->settings->all();
        if (!$s['smsOnOrder']) return;
        $this->send($order['phone'], $order['country'], sprintf('%s : commande %s reçue. Total %s, paiement à la livraison. Nous vous appellerons pour confirmer. Merci !', $s['shopName'], $order['number'], self::money($order['total'], $s['currency'])), 'order', $order['id']);
    }

    public function statusChange(array $order): void
    {
        $s = $this->settings->all();
        if (!$s['smsOnStatus']) return;
        $text = match ($order['status']) {
            'confirmed' => 'est confirmée',
            'shipped' => 'a été expédiée, elle arrive bientôt',
            'delivered' => 'a été livrée. Merci pour votre confiance !',
            'cancelled' => 'a été annulée',
            default => null,
        };
        if ($text) $this->send($order['phone'], $order['country'], sprintf('%s : votre commande %s %s.', $s['shopName'], $order['number'], $text), 'order', $order['id']);
    }

    public function logs(): array
    {
        return array_map(fn ($r) => ['id' => (int) $r['id'], 'date' => Collections::iso($r['created_at']), 'phone' => $r['phone'], 'type' => $r['type'], 'message' => $r['message'],
            'provider' => $r['provider'], 'status' => $r['status'], 'error' => $r['error'], 'orderId' => $r['order_id'] === null ? null : (int) $r['order_id']],
            $this->db->fetchAllAssociative('SELECT * FROM sms_logs ORDER BY id DESC LIMIT 200'));
    }

    public function providersInfo(): array
    {
        $current = (string) ($this->settings->all()['smsProvider'] ?: 'simulation');
        $out = [];
        foreach (self::PROVIDERS as $id => $label) $out[] = ['id' => $id, 'label' => $label, 'configured' => $this->configured($id), 'active' => $id === $current];
        return $out;
    }
}
