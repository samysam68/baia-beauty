<?php

namespace App\Service;

use Doctrine\DBAL\Connection;
use Symfony\Component\Mailer\Mailer;
use Symfony\Component\Mailer\Transport;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\Email;

/** Envoi d'e-mails via le SMTP configuré dans Back-office > E-mail (superadmin). Chaque envoi est journalisé. */
final class Mail
{
    public function __construct(private Connection $db, private MailConfig $cfg, private Settings $settings) {}

    public function configured(): bool
    {
        $c = $this->cfg->full();
        return $c['enabled'] && $c['host'] !== '' && $c['fromEmail'] !== '';
    }

    public static function h(string $s): string
    {
        return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    public function siteUrl(): string
    {
        $u = trim((string) ($this->settings->all()['siteUrl'] ?? ''));
        return $u !== '' ? rtrim($u, '/') : rtrim(Sms::env('SITE_URL') ?: 'http://localhost:5174', '/');
    }

    /** Habillage commun des e-mails (bleu nuit / ivoire, texte seul si l'image du logo n'est pas joignable). */
    public function layout(string $title, string $bodyHtml, bool $rtl = false, string $footerHtml = ''): string
    {
        $shop = self::h((string) ($this->settings->all()['shopName'] ?? 'BAÏA BEAUTY'));
        $logo = $this->siteUrl() . '/brand/logo-ivoire.png';
        $dir = $rtl ? 'rtl' : 'ltr';
        return '<!doctype html><html lang="fr" dir="' . $dir . '"><body style="margin:0;background:#f5f1ea;font-family:Arial,Helvetica,sans-serif;color:#14202e">'
            . '<table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f1ea;padding:24px 12px"><tr><td align="center">'
            . '<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fffdfa;border-radius:12px;overflow:hidden">'
            . '<tr><td align="center" style="background:#172e48;padding:22px"><img src="' . self::h($logo) . '" alt="' . $shop . '" height="46" style="height:46px;border:0"></td></tr>'
            . '<tr><td style="padding:28px 28px 8px"><h1 style="margin:0 0 14px;font-size:21px;color:#172e48">' . self::h($title) . '</h1>' . $bodyHtml . '</td></tr>'
            . '<tr><td style="padding:18px 28px 26px;font-size:12px;color:#5f6b78;border-top:1px solid #e7e0d3">' . $shop . $footerHtml . '</td></tr>'
            . '</table></td></tr></table></body></html>';
    }

    /** @return array{ok:bool,error:?string} */
    public function send(string $to, string $subject, string $html, string $type = 'generic', ?string $replyTo = null): array
    {
        $c = $this->cfg->full();
        if (!$c['enabled'] || $c['host'] === '' || $c['fromEmail'] === '') return $this->log($to, $subject, $type, false, 'SMTP non configuré');
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) return $this->log($to, $subject, $type, false, 'Adresse destinataire invalide');
        // Jusqu'à 3 essais : si le fournisseur limite le débit (« too many emails per second »…), on patiente 3 s puis 6 s avant de réessayer.
        for ($attempt = 1; ; $attempt++) {
            try {
                $auth = $c['username'] !== '' ? rawurlencode($c['username']) . ':' . rawurlencode($c['password']) . '@' : '';
                $dsn = ($c['encryption'] === 'ssl' ? 'smtps' : 'smtp') . '://' . $auth . $c['host'] . ':' . $c['port'] . ($c['encryption'] === 'none' ? '?auto_tls=false' : '');
                $old = ini_set('default_socket_timeout', '12');
                $mail = (new Email())
                    ->from(new Address($c['fromEmail'], $c['fromName'] ?: 'BAÏA BEAUTY'))
                    ->to($to)->subject($subject)->html($html)
                    ->text(trim(html_entity_decode(strip_tags(preg_replace('#<(br|/p|/h1|/tr)>#i', "\n", $html) ?? $html), ENT_QUOTES, 'UTF-8')));
                $reply = $replyTo ?: $c['replyTo'];
                if ($reply && filter_var($reply, FILTER_VALIDATE_EMAIL)) $mail->replyTo($reply);
                (new Mailer(Transport::fromDsn($dsn)))->send($mail);
                if ($old !== false) ini_set('default_socket_timeout', (string) $old);
                return $this->log($to, $subject, $type, true, null);
            } catch (\Throwable $e) {
                if (isset($old) && $old !== false) ini_set('default_socket_timeout', (string) $old);
                if ($attempt < 3 && preg_match('/too many|rate.?limit|throttl|try again|temporar/i', $e->getMessage())) { sleep($attempt * 3); continue; }
                $msg = preg_replace('#//[^@\s]*@#', '//***@', $e->getMessage()) ?? 'Erreur SMTP';
                return $this->log($to, $subject, $type, false, mb_substr($msg, 0, 280));
            }
        }
    }

    private function log(string $to, string $subject, string $type, bool $ok, ?string $err): array
    {
        try {
            $this->db->insert('mail_logs', ['recipient' => mb_substr($to, 0, 190), 'subject' => mb_substr($subject, 0, 190), 'type' => $type, 'status' => $ok ? 'sent' : 'failed',
                'error' => $err, 'created_at' => gmdate('Y-m-d H:i:s')]);
        } catch (\Throwable) { /* journal facultatif */ }
        return ['ok' => $ok, 'error' => $err];
    }

    public function recentLogs(int $n = 40): array
    {
        return array_map(fn ($r) => ['id' => (int) $r['id'], 'to' => $r['recipient'], 'subject' => $r['subject'], 'type' => $r['type'], 'status' => $r['status'], 'error' => $r['error'], 'date' => Collections::iso($r['created_at'])],
            $this->db->fetchAllAssociative('SELECT * FROM mail_logs ORDER BY id DESC LIMIT ' . (int) $n));
    }

    // ---------- Désinscription (lien signé, sans connexion) ----------
    public static function unsubToken(string $email): string
    {
        return substr(hash_hmac('sha256', 'unsub|' . mb_strtolower($email), Sms::env('APP_SECRET') ?: 'baia-dev-secret'), 0, 24);
    }

    public function unsubLink(string $email): string
    {
        return $this->siteUrl() . '/api/newsletter/unsubscribe?e=' . rawurlencode($email) . '&t=' . self::unsubToken($email);
    }

    private static function money(float $n, string $cur): string
    {
        return rtrim(rtrim(number_format($n, 2, ',', ' '), '0'), ',') . ' ' . $cur;
    }

    /**
     * Envoie automatiquement au client son BON DE COMMANDE (kind = 'order', à la commande)
     * ou son BON DE LIVRAISON (kind = 'delivery', quand la commande passe en « Livrée »).
     * Rien n'est envoyé si le SMTP n'est pas activé dans Back-office > E-mail ou si la commande n'a pas d'adresse e-mail.
     */
    public function orderDocument(array $o, string $kind): array
    {
        $to = trim((string) ($o['email'] ?? ''));
        if ($to === '' || !$this->configured()) return ['ok' => false, 'error' => $to === '' ? 'Pas d\'e-mail client' : 'SMTP non configuré'];
        $s = $this->settings->all();
        $cur = (string) $s['currency'];
        $delivery = $kind === 'delivery';
        $title = ($delivery ? 'Bon de livraison' : 'Bon de commande') . ' N° ' . $o['number'];
        $th = 'style="padding:8px 6px;border-bottom:2px solid #172e48;font-size:12px;text-align:left;color:#172e48"';
        $td = 'style="padding:8px 6px;border-bottom:1px solid #e7e0d3;font-size:13px;vertical-align:top"';
        $tdr = 'style="padding:8px 6px;border-bottom:1px solid #e7e0d3;font-size:13px;text-align:right;white-space:nowrap"';

        $rows = '';
        foreach ($o['items'] as $i) {
            $opt = array_filter([!empty($i['shade']) ? 'Teinte : ' . $i['shade'] : null, !empty($i['size']) ? 'Contenance : ' . $i['size'] : null]);
            $rows .= '<tr><td ' . $td . '><b>' . self::h((string) $i['name']) . '</b>' . ($i['brand'] !== '' ? ' <span style="color:#5f6b78">— ' . self::h((string) $i['brand']) . '</span>' : '')
                . ($opt ? '<br><span style="color:#5f6b78;font-size:12px">' . self::h(implode(' · ', $opt)) . '</span>' : '') . '</td>'
                . '<td ' . $tdr . '>' . (int) $i['qty'] . '</td><td ' . $tdr . '>' . self::h(self::money((float) $i['unitPrice'], $cur)) . '</td><td ' . $tdr . '>' . self::h(self::money((float) $i['unitPrice'] * (int) $i['qty'], $cur)) . '</td></tr>';
        }
        if (!empty($o['sampleName'])) $rows .= '<tr><td ' . $td . '>Échantillon offert : ' . self::h((string) $o['sampleName']) . '</td><td ' . $tdr . '>1</td><td ' . $tdr . '>—</td><td ' . $tdr . '>0</td></tr>';

        $line = static fn (string $a, string $b, bool $bold = false): string => '<tr><td style="padding:3px 0;font-size:13px;' . ($bold ? 'font-weight:700;font-size:15px;color:#172e48;' : 'color:#5f6b78;') . '">' . $a . '</td><td style="padding:3px 0;text-align:right;white-space:nowrap;font-size:13px;' . ($bold ? 'font-weight:700;font-size:15px;color:#172e48' : '') . '">' . $b . '</td></tr>';
        $totals = $line('Sous-total', self::h(self::money((float) $o['subtotal'], $cur)));
        if ((float) $o['discount'] > 0) $totals .= $line('Remise' . ($o['promo'] ? ' (' . self::h((string) $o['promo']) . ')' : ''), '− ' . self::h(self::money((float) $o['discount'], $cur)));
        $totals .= $line('Livraison', (float) $o['shipping'] > 0 ? self::h(self::money((float) $o['shipping'], $cur)) : 'Gratuite');
        $totals .= $line('TOTAL TTC', self::h(self::money((float) $o['total'], $cur)), true);

        $where = self::h((string) $o['address']) . '<br>' . self::h((string) $o['region']) . ', ' . ($o['country'] === 'TN' ? 'Tunisie' : 'Algérie') . ($o['deliveryType'] === 'desk' ? ' · Au bureau (point relais)' : ' · À domicile');
        $intro = $delivery
            ? 'Bonjour ' . self::h((string) $o['customer']) . ', votre commande a bien été <b>livrée</b>. Voici votre bon de livraison. Merci pour votre confiance !'
            : 'Bonjour ' . self::h((string) $o['customer']) . ', nous avons bien reçu votre commande. Voici votre bon de commande. Nous vous préviendrons dès son avancement.';
        $pay = $delivery
            ? '<p style="font-size:13px;margin:14px 0 0"><b>Règlement :</b> ' . (!empty($o['paid']) ? 'commande réglée' : 'paiement à la livraison') . '</p>'
            : '<p style="font-size:13px;margin:14px 0 0"><b>Règlement :</b> paiement à la livraison</p>';

        $body = '<p style="font-size:14px;line-height:1.6;margin:0 0 14px">' . $intro . '</p>'
            . '<table width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px;font-size:13px;line-height:1.5"><tr>'
            . '<td valign="top" style="padding-right:10px"><b>' . ($delivery ? 'Destinataire' : 'Client') . '</b><br>' . self::h((string) $o['customer']) . '<br>Tél. ' . self::h((string) $o['phone']) . '<br>' . $where . '</td>'
            . '<td valign="top" align="right"><b>N° ' . self::h((string) $o['number']) . '</b><br>' . self::h((new \DateTimeImmutable((string) $o['date']))->format('d/m/Y')) . '</td></tr></table>'
            . '<table width="100%" cellpadding="0" cellspacing="0"><tr><th ' . $th . '>Désignation</th><th ' . $th . ' align="right">Qté</th><th ' . $th . ' align="right">Prix unit.</th><th ' . $th . ' align="right">Total</th></tr>' . $rows . '</table>'
            . '<table width="100%" cellpadding="0" cellspacing="0" style="margin-top:12px"><tr><td width="45%"></td><td><table width="100%" cellpadding="0" cellspacing="0">' . $totals . '</table></td></tr></table>'
            . $pay
            . (!empty($o['notes']) ? '<p style="font-size:13px;margin:10px 0 0"><b>Vos instructions :</b> ' . self::h((string) $o['notes']) . '</p>' : '')
            . '<p style="font-size:12px;color:#5f6b78;margin:16px 0 0">' . self::h((string) $s['docFooter']) . '</p>';
        $foot = '<br>' . self::h((string) $s['legalName']) . ' · ' . self::h((string) $s['address']) . '<br>' . self::h((string) $s['contactPhone']) . ' · ' . self::h((string) $s['contactEmail']);
        $subject = ($delivery ? 'Votre bon de livraison' : 'Votre bon de commande') . ' ' . $o['number'] . ' — ' . $s['shopName'];
        return $this->send($to, $subject, $this->layout($title, $body, false, $foot), $delivery ? 'delivery_note' : 'order_note');
    }

    /** Alerte envoyée à la boutique à chaque NOUVELLE commande (destinataire : « E-mail de réception » du back-office, sinon e-mail de contact). */
    public function newOrderAlert(array $o): array
    {
        if (!$this->configured()) return ['ok' => false, 'error' => 'SMTP non configuré'];
        $c = $this->cfg->full();
        $s = $this->settings->all();
        $to = trim((string) ($c['contactTo'] ?: ($s['contactEmail'] ?? '')));
        if ($to === '') return ['ok' => false, 'error' => 'Pas d\'adresse de réception'];
        $cur = (string) $s['currency'];
        $lines = '';
        foreach ($o['items'] as $i) $lines .= '<li>' . (int) $i['qty'] . ' × ' . self::h((string) $i['name']) . ($i['brand'] !== '' ? ' — ' . self::h((string) $i['brand']) : '') . '</li>';
        $where = self::h((string) $o['address']) . ', ' . self::h((string) $o['region']) . ' (' . ($o['country'] === 'TN' ? 'Tunisie' : 'Algérie') . ')' . ($o['deliveryType'] === 'desk' ? ' · Au bureau' : ' · À domicile');
        $body = '<p style="font-size:14px;line-height:1.6;margin:0 0 12px">Une nouvelle commande vient d\'être passée sur la boutique.</p>'
            . '<p style="font-size:14px;line-height:1.7;margin:0 0 12px"><b>N° ' . self::h((string) $o['number']) . '</b> · Total <b>' . self::h(self::money((float) $o['total'], $cur)) . '</b> (paiement à la livraison)<br>'
            . '<b>Client :</b> ' . self::h((string) $o['customer']) . ' · Tél. ' . self::h((string) $o['phone']) . (!empty($o['email']) ? ' · ' . self::h((string) $o['email']) : '') . '<br>'
            . '<b>Livraison :</b> ' . $where . '</p>'
            . '<ul style="font-size:14px;line-height:1.6;margin:0 0 16px;padding-left:20px">' . $lines . '</ul>'
            . (!empty($o['notes']) ? '<p style="font-size:13px;margin:0 0 14px"><b>Instructions du client :</b> ' . self::h((string) $o['notes']) . '</p>' : '')
            . '<p style="text-align:center;margin:0 0 18px"><a href="' . self::h($this->siteUrl() . '/admin/orders/' . (int) $o['id']) . '" style="display:inline-block;background:#172e48;color:#fbf8f3;text-decoration:none;padding:12px 26px;border-radius:999px;font-weight:700">Ouvrir la commande</a></p>';
        return $this->send($to, 'Nouvelle commande ' . $o['number'] . ' — ' . self::money((float) $o['total'], $cur), $this->layout('Nouvelle commande ' . $o['number'], $body), 'order_alert', !empty($o['email']) ? (string) $o['email'] : null);
    }

    /** E-mail de bienvenue envoyé à la création d'un compte client (FR / EN / AR). */
    public function accountWelcome(string $email, string $name, string $lang): array
    {
        $T = [
            'fr' => ['Bienvenue chez BAÏA BEAUTY', 'Votre compte est créé', 'votre compte a bien été créé. Vous pouvez suivre vos commandes, enregistrer vos favoris et commander plus vite.', 'Accéder à la boutique'],
            'en' => ['Welcome to BAÏA BEAUTY', 'Your account is ready', 'your account has been created. You can track your orders, save your favourites and check out faster.', 'Visit the shop'],
            'ar' => ['مرحباً بك في بايا بيوتي', 'تم إنشاء حسابك', 'تم إنشاء حسابك بنجاح. يمكنك متابعة طلباتك وحفظ مفضلاتك وإتمام طلباتك بسرعة أكبر.', 'زوري المتجر'],
        ];
        [$subject, $h1, $p, $cta] = $T[$lang] ?? $T['fr'];
        $hello = $lang === 'ar' ? 'مرحباً ' : ($lang === 'en' ? 'Hello ' : 'Bonjour ');
        $body = '<p style="font-size:15px;line-height:1.6">' . $hello . self::h($name) . ($lang === 'ar' ? '، ' : ', ') . self::h($p) . '</p>'
            . '<p style="text-align:center;margin:22px 0 20px"><a href="' . self::h($this->siteUrl() . '/account') . '" style="display:inline-block;background:#172e48;color:#fbf8f3;text-decoration:none;padding:12px 26px;border-radius:999px;font-weight:700">' . self::h($cta) . '</a></p>';
        return $this->send($email, $subject, $this->layout($h1, $body, $lang === 'ar'), 'account_welcome');
    }

    /** E-mail de bienvenue avec le code promo (FR / EN / AR). */
    public function welcome(string $email, string $lang, string $code): array
    {
        $T = [
            'fr' => ['Bienvenue chez BAÏA BEAUTY : votre code -10 %', 'Merci de votre inscription !', 'Voici votre code de bienvenue, valable sur votre première commande :', 'Découvrir la boutique', 'Se désinscrire'],
            'en' => ['Welcome to BAÏA BEAUTY: your -10% code', 'Thank you for subscribing!', 'Here is your welcome code, valid on your first order:', 'Visit the shop', 'Unsubscribe'],
            'ar' => ['مرحباً بك في بايا بيوتي: كود الخصم 10٪', 'شكراً لاشتراكك!', 'هذا كود الترحيب الخاص بك، صالح لطلبك الأول:', 'زوري المتجر', 'إلغاء الاشتراك'],
        ];
        [$subject, $h1, $p, $cta, $un] = $T[$lang] ?? $T['fr'];
        $body = '<p style="font-size:15px;line-height:1.6">' . self::h($p) . '</p>'
            . '<p style="text-align:center;margin:22px 0"><span style="display:inline-block;padding:14px 28px;border:2px dashed #172e48;border-radius:10px;font-size:26px;letter-spacing:4px;font-weight:700;color:#172e48">' . self::h($code) . '</span></p>'
            . '<p style="text-align:center;margin:0 0 20px"><a href="' . self::h($this->siteUrl()) . '" style="display:inline-block;background:#172e48;color:#fbf8f3;text-decoration:none;padding:12px 26px;border-radius:999px;font-weight:700">' . self::h($cta) . '</a></p>';
        $foot = ' · <a href="' . self::h($this->unsubLink($email)) . '" style="color:#5f6b78">' . self::h($un) . '</a>';
        return $this->send($email, $subject, $this->layout($h1, $body, $lang === 'ar', $foot), 'welcome');
    }
}
