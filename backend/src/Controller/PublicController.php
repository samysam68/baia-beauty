<?php

namespace App\Controller;

use App\Exception\ApiException;
use App\Service\Accounts;
use App\Service\Collections;
use App\Service\Mail;
use App\Service\MailConfig;
use Doctrine\DBAL\Connection;
use App\Service\Orders;
use App\Service\Pricing;
use App\Service\Otp;
use App\Service\Products;
use App\Service\Realtime;
use App\Service\Reports;
use App\Service\SeoConfig;
use App\Service\Settings;
use App\Service\HomeContent;
use App\Service\Sms;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Csrf\CsrfToken;
use Symfony\Component\Security\Csrf\CsrfTokenManagerInterface;

final class PublicController extends BaseApi
{
    public function __construct(
        private Collections $cols, private Products $products, private Orders $orders, private Settings $settings,
        private Reports $reports, private Accounts $accounts, private CsrfTokenManagerInterface $csrf,
        private Otp $otp, private Sms $sms, private Realtime $realtime, private SeoConfig $seoCfg, private Mail $mail, private MailConfig $mailConfig, private Connection $db, private HomeContent $home,
        private \App\Service\Deferred $deferred,
    ) {}

    /** Fiche produit complete (textes, galerie) : le catalogue ne renvoie qu'une liste allegee. */
    #[Route('/api/products/{id}', requirements: ['id' => '\d+'], methods: ['GET'])]
    public function product(int $id): JsonResponse
    {
        $p = $this->products->find($id);
        if (!$p || !$p['active']) throw new ApiException('Produit introuvable', 404);
        return $this->ok(['product' => $p]);
    }

    /** Le navigateur ne tente Socket.io / Mercure que si le serveur les propose (évite des requêtes inutiles). */
    #[Route('/api/realtime/status', methods: ['GET'])]
    public function realtimeStatus(): JsonResponse
    {
        return $this->ok(['enabled' => $this->realtime->enabled()]);
    }

    #[Route('/api/csrf', methods: ['GET'])]
    public function csrf(): JsonResponse
    {
        return $this->ok(['token' => $this->csrf->getToken('api')->getValue()]);
    }

    /** Données publiques de la boutique (seul le contenu actif est exposé). */
    #[Route('/api/catalog', methods: ['GET'])]
    public function catalog(): JsonResponse
    {
        $c = $this->cols;
        return $this->ok([
            'settings' => $this->settings->public(),
            'products' => $this->products->all(true, null, true),
            'categories' => $c->all('categories', true),
            'subcategories' => $c->all('subcategories', true),
            'home' => $this->home->get(),
            'brands' => $c->all('brands', true),
            'samples' => $c->all('samples', true),
            'heroSlides' => $c->all('heroSlides', true),
            'posts' => $c->all('posts', true),
            'social' => $c->all('social', true),
            'brandNews' => $c->all('brandNews', true),
            'shipping' => $c->all('shipping', true),
            'shippingRates' => $c->all('shippingRates', true),
            'seo' => $this->seoCfg->public(),
            'pages' => $c->all('pages', true),
            'faqs' => $c->all('faqs', true),
            'team' => $c->all('team', true),
        ]);
    }

    #[Route('/api/promo/check', methods: ['POST'])]
    public function promo(Request $r): JsonResponse
    {
        $in = $this->body($r);
        $promo = $this->orders->promoByCode((string) ($in['code'] ?? ''));
        $res = Pricing::evalPromo($promo, (float) ($in['subtotal'] ?? 0), false);
        // on n'expose que les règles utiles au calcul d'affichage (le serveur revalide à la commande)
        return $this->ok(['ok' => $res['ok'], 'reason' => $res['reason'] ?? null, 'promo' => $res['ok'] ? $promo : null]);
    }

    #[Route('/api/orders', methods: ['POST'])]
    public function createOrder(Request $r): JsonResponse
    {
        $in = $this->body($r);
        $uid = $r->getSession()->get('customer_id');
        if ($this->settings->all()['otpCheckout'] && !$this->otp->consume((string) ($in['otpToken'] ?? ''), (string) ($in['phone'] ?? ''), (string) ($in['country'] ?? 'DZ'))) {
            throw new ApiException('Vérifiez votre numéro de téléphone par SMS pour valider la commande.', 422, ['otp' => 'Vérification du téléphone requise']);
        }
        $res = $this->orders->create($in, $uid ? (int) $uid : null, $this->ip($r));
        if ($res['errors']) {
            $first = $res['errors']['stock'] ?? 'Données invalides';
            throw new ApiException($first, isset($res['errors']['stock']) ? 409 : 422, $res['errors']);
        }
        $order = $res['order'];
        $this->sms->orderConfirmation($order);
        $this->mail->orderDocument($order, 'order'); // bon de commande envoyé automatiquement (si SMTP actif et e-mail renseigné)
        $this->deferred->add(fn () => $this->mail->newOrderAlert($order)); // alerte e-mail à la boutique, envoyée APRÈS la réponse au client
        $this->realtime->orderCreated($order, $this->realtime->lowStock($res['stock']));
        $this->realtime->stockChanged($res['stock']);
        if (!empty($in['sessionKey']) && preg_match('/^[A-Za-z0-9_-]{8,64}$/', (string) $in['sessionKey'])) {
            $this->reports->event((string) $in['sessionKey'], 'purchase', null, $order['number']);
        }
        if (!empty($in['subscribe']) && !empty($order['email'])) $this->reports->subscribe($order['email'], 'checkout', 'fr', $this->settings->all()['welcomePromo']);
        return $this->ok(['order' => $order, 'stock' => $res['stock']], 201);
    }

    /** Bon de commande imprimable (lien privé : id + jeton secret aléatoire propre à la commande). */
    #[Route('/api/orders/{id}/slip', requirements: ['id' => '\d+'], methods: ['GET'])]
    public function slip(int $id, Request $r): JsonResponse
    {
        $order = $this->orders->byToken($id, (string) $r->query->get('t', ''));
        if (!$order) throw new ApiException('Commande introuvable', 404);
        return $this->ok(['order' => $order, 'settings' => $this->settings->public()]);
    }

    #[Route('/api/newsletter', methods: ['POST'])]
    public function newsletter(Request $r): JsonResponse
    {
        $in = $this->body($r);
        $res = $this->reports->subscribe((string) ($in['email'] ?? ''), (string) ($in['source'] ?? 'popup'), (string) ($in['lang'] ?? 'fr'), $this->settings->all()['welcomePromo']);
        if (!$res['ok']) throw new ApiException($res['error'], 422, ['email' => $res['error']]);
        $code = $this->settings->all()['welcomePromo'];
        $sent = false;
        if (!empty($res['new']) && $this->mail->configured()) {
            $lang = in_array($in['lang'] ?? 'fr', ['fr', 'en', 'ar'], true) ? (string) $in['lang'] : 'fr';
            $sent = $this->mail->welcome(mb_strtolower(trim((string) $in['email'])), $lang, (string) $code)['ok'];
        }
        return $this->ok(['ok' => true, 'code' => $code, 'emailSent' => $sent]);
    }

    #[Route('/api/newsletter/unsubscribe', methods: ['GET'])]
    public function unsubscribe(Request $r): Response
    {
        $e = mb_strtolower(trim((string) $r->query->get('e', '')));
        $ok = $e !== '' && hash_equals(Mail::unsubToken($e), (string) $r->query->get('t', ''));
        if ($ok) $this->reports->unsubscribe($e);
        $msg = $ok ? 'Vous êtes désinscrite de la newsletter BAÏA BEAUTY. / You have been unsubscribed.' : 'Lien invalide ou expiré.';
        return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Newsletter</title><body style="font-family:Arial;background:#f5f1ea;display:grid;place-items:center;min-height:100vh;margin:0"><p style="background:#fff;padding:28px 34px;border-radius:12px;color:#172e48;max-width:420px;text-align:center">' . htmlspecialchars($msg) . '</p></body>', $ok ? 200 : 400, ['Content-Type' => 'text/html; charset=UTF-8']);
    }

    #[Route('/api/contact', methods: ['POST'])]
    public function contact(Request $r): JsonResponse
    {
        $in = $this->body($r);
        if (trim((string) ($in['website'] ?? '')) !== '') return $this->ok(['ok' => true]); // piège anti-robots
        $e = [];
        $name = trim((string) ($in['name'] ?? ''));
        $email = trim((string) ($in['email'] ?? ''));
        $phone = trim((string) ($in['phone'] ?? ''));
        $subject = trim((string) ($in['subject'] ?? ''));
        $message = trim((string) ($in['message'] ?? ''));
        if ($name === '' || mb_strlen($name) > 120) $e['name'] = 'Nom requis';
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($email) > 190) $e['email'] = 'E-mail invalide';
        if ($phone !== '' && !preg_match('/^[+\d][\d\s.-]{7,19}$/', $phone)) $e['phone'] = 'Téléphone invalide';
        if ($subject === '' || mb_strlen($subject) > 190) $e['subject'] = 'Sujet requis';
        if (mb_strlen($message) < 10 || mb_strlen($message) > 3000) $e['message'] = 'Message de 10 à 3000 caractères';
        if ($e) throw new ApiException('Formulaire invalide', 422, $e);
        $ip = $this->ip($r);
        if ((int) $this->db->fetchOne('SELECT COUNT(*) FROM contact_messages WHERE ip_address = ? AND created_at > ?', [$ip, gmdate('Y-m-d H:i:s', time() - 600)]) >= 5) throw new ApiException('Trop de messages, réessayez dans quelques minutes.', 429);
        $this->db->insert('contact_messages', ['name' => $name, 'email' => $email, 'phone' => $phone ?: null, 'subject' => $subject, 'message' => $message, 'ip_address' => $ip, 'created_at' => gmdate('Y-m-d H:i:s')]);
        if ($this->mail->configured()) {
            $to = $this->mailCfgTo();
            if ($to) $this->mail->send($to, 'Contact site : ' . $subject, $this->mail->layout('Nouveau message de ' . $name, '<p style="font-size:14px;line-height:1.6"><b>E-mail :</b> ' . Mail::h($email) . '<br><b>Téléphone :</b> ' . Mail::h($phone ?: '—') . '<br><b>Sujet :</b> ' . Mail::h($subject) . '</p><p style="font-size:15px;line-height:1.6;white-space:pre-wrap">' . Mail::h($message) . '</p>'), 'contact', $email);
        }
        return $this->ok(['ok' => true], 201);
    }

    private function mailCfgTo(): string
    {
        $c = $this->mailConfig->full();
        return $c['contactTo'] ?: (string) $this->settings->all()['contactEmail'];
    }

    // ---------- Suivi du trafic (anonyme) ----------
    private function key(mixed $v): ?string
    {
        return is_string($v) && preg_match('/^[A-Za-z0-9_-]{8,64}$/', $v) ? $v : null;
    }

    #[Route('/api/track/session', methods: ['POST'])]
    public function trackSession(Request $r): Response
    {
        $in = $this->body($r);
        $s = $this->key($in['sessionKey'] ?? null);
        $v = $this->key($in['visitorKey'] ?? null);
        if ($s && $v) {
            $uid = $r->getSession()->get('customer_id');
            $this->reports->startSession($s, $v, $uid ? (int) $uid : null, $this->ip($r), $r->headers->get('User-Agent'), isset($in['referrer']) ? (string) $in['referrer'] : null, $r->headers->get('Accept-Language'));
        }
        return new Response('', 204);
    }

    #[Route('/api/track/view', methods: ['POST'])]
    public function trackView(Request $r): Response
    {
        $in = $this->body($r);
        if ($s = $this->key($in['sessionKey'] ?? null)) $this->reports->view($s, isset($in['productId']) ? (int) $in['productId'] : null, (string) ($in['url'] ?? '/'));
        return new Response('', 204);
    }

    #[Route('/api/track/event', methods: ['POST'])]
    public function trackEvent(Request $r): Response
    {
        $in = $this->body($r);
        if ($s = $this->key($in['sessionKey'] ?? null)) $this->reports->event($s, (string) ($in['step'] ?? ''), isset($in['productId']) ? (int) $in['productId'] : null, isset($in['detail']) ? (string) $in['detail'] : null);
        return new Response('', 204);
    }
}
