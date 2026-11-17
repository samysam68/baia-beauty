<?php

namespace App\Controller;

use App\Exception\ApiException;
use App\Service\Accounts;
use App\Service\Otp;
use App\Service\Realtime;
use App\Service\Reports;
use App\Service\Reviews;
use App\Service\Settings;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\RateLimiter\RateLimiterFactory;
use Symfony\Component\Routing\Attribute\Route;

/** Avis clients, code de vérification SMS, analyse des recherches, temps réel côté client. */
final class FeaturesController extends BaseApi
{
    public function __construct(
        private Reviews $reviews, private Otp $otp, private Reports $reports, private Accounts $accounts, private Realtime $realtime,
        private Settings $settings, private RateLimiterFactory $reviewLimiter,
    ) {}

    private function customer(Request $r): ?array
    {
        $id = $r->getSession()->get('customer_id');
        $u = $id ? $this->accounts->byId((int) $id) : null;
        return $u && $u['role'] === 'customer' && $u['is_active'] ? $u : null;
    }

    // ---------- Avis ----------
    #[Route('/api/products/{id}/reviews', requirements: ['id' => '\d+'], methods: ['GET'])]
    public function list(int $id): JsonResponse
    {
        return $this->ok(['reviews' => $this->reviews->listApproved($id), 'summary' => $this->reviews->summary($id)]);
    }

    #[Route('/api/products/{id}/reviews', requirements: ['id' => '\d+'], methods: ['POST'])]
    public function create(int $id, Request $r): JsonResponse
    {
        $u = $this->customer($r) ?? throw new ApiException('Connectez-vous pour donner votre avis', 401);
        if (!$this->reviewLimiter->create('u' . $u['id'])->consume()->isAccepted()) throw new ApiException('Trop d\'avis envoyés. Réessayez plus tard.', 429);
        $res = $this->reviews->create($id, $u, $this->body($r));
        if ($res['errors']) $this->fail($res['errors'], $res['errors']['_'] ?? 'Données invalides', isset($res['errors']['_']) ? 409 : 422);
        $this->realtime->notifyStaff('review', 'Nouvel avis à modérer', ($res['review']['author']) . ' : ' . $res['review']['rating'] . '/5', '/admin/reviews');
        return $this->ok(['review' => $res['review']], 201);
    }

    // ---------- Recherches ----------
    #[Route('/api/track/search', methods: ['POST'])]
    public function search(Request $r): Response
    {
        $in = $this->body($r);
        $q = mb_strtolower(trim(preg_replace('/\s+/', ' ', (string) ($in['q'] ?? '')) ?? ''));
        if ($q !== '' && mb_strlen($q) <= 120) {
            $sk = is_string($in['sessionKey'] ?? null) && preg_match('/^[A-Za-z0-9_-]{8,64}$/', $in['sessionKey']) ? $in['sessionKey'] : null;
            $this->reports->logSearch($q, max(0, (int) ($in['results'] ?? 0)), $sk, in_array($in['lang'] ?? '', ['fr', 'en', 'ar'], true) ? $in['lang'] : null);
        }
        return new Response('', 204);
    }

    // ---------- OTP ----------
    #[Route('/api/otp/send', methods: ['POST'])]
    public function otpSend(Request $r): JsonResponse
    {
        $in = $this->body($r);
        $res = $this->otp->send((string) ($in['phone'] ?? ''), (string) ($in['country'] ?? 'DZ'), $this->ip($r));
        if (!$res['ok']) throw new ApiException($res['error'], 429 === 0 ? 429 : 422, ['phone' => $res['error']]);
        return $this->ok(['ok' => true, 'expiresIn' => $res['expiresIn'], 'devCode' => $res['devCode']]);
    }

    #[Route('/api/otp/verify', methods: ['POST'])]
    public function otpVerify(Request $r): JsonResponse
    {
        $in = $this->body($r);
        $res = $this->otp->verify((string) ($in['phone'] ?? ''), (string) ($in['country'] ?? 'DZ'), (string) ($in['code'] ?? ''));
        if (!$res['ok']) throw new ApiException($res['error'], 422, ['code' => $res['error']]);
        return $this->ok(['ok' => true, 'token' => $res['token']]);
    }

    // ---------- Temps réel (client connecté) ----------
    #[Route('/api/me/realtime', methods: ['GET'])]
    public function realtime(Request $r): JsonResponse
    {
        $u = $this->customer($r) ?? throw new ApiException('Connexion requise', 401);
        return $this->ok($this->realtime->customerTokens($u));
    }

    #[Route('/api/public/integrations', methods: ['GET'])]
    public function integrations(): JsonResponse
    {
        return $this->ok(['pushAppId' => \App\Service\Sms::env('ONESIGNAL_APP_ID') ?: null, 'otpCheckout' => (bool) $this->settings->all()['otpCheckout']]);
    }
}
