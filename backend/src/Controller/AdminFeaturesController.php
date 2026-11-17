<?php

namespace App\Controller;

use App\Exception\ApiException;
use App\Service\Accounts;
use App\Service\Realtime;
use App\Service\Reports;
use App\Service\Reviews;
use App\Service\Sms;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;

/** Back-office : modération des avis, analyse des recherches, journal SMS, temps réel, état des intégrations. */
final class AdminFeaturesController extends BaseApi
{
    public function __construct(private Accounts $accounts, private Reviews $reviews, private Reports $reports, private Sms $sms, private Realtime $realtime) {}

    private function staff(Request $r, array $roles): array
    {
        $id = $r->getSession()->get('admin_id');
        $u = $id ? $this->accounts->byId((int) $id) : null;
        if (!$u || !$u['is_active'] || !in_array($u['role'], Accounts::ADMIN_ROLES, true)) throw new ApiException('Connexion requise', 401);
        if (!in_array($u['role'], $roles, true)) throw new ApiException('Accès refusé pour votre rôle', 403);
        return $u;
    }

    private const ALL = ['superadmin', 'admin', 'manager'];
    private const STAFF = ['superadmin', 'admin'];

    #[Route('/api/admin/reviews', methods: ['GET'])]
    public function reviews(Request $r): JsonResponse
    {
        $this->staff($r, self::STAFF);
        return $this->ok(['reviews' => $this->reviews->adminList($r->query->get('status') ?: null)]);
    }

    #[Route('/api/admin/reviews/{id}/status', requirements: ['id' => '\d+'], methods: ['POST'])]
    public function reviewStatus(int $id, Request $r): JsonResponse
    {
        $u = $this->staff($r, self::STAFF);
        $rev = $this->reviews->setStatus($id, (string) ($this->body($r)['status'] ?? ''));
        if (!$rev) throw new ApiException('Avis introuvable', 404);
        $this->reports->log($u, 'Avis', '#' . $id . ' → ' . $rev['status'], $this->ip($r));
        return $this->ok(['review' => $rev]);
    }

    #[Route('/api/admin/reviews/{id}', requirements: ['id' => '\d+'], methods: ['DELETE'])]
    public function reviewDelete(int $id, Request $r): JsonResponse
    {
        $u = $this->staff($r, self::STAFF);
        if (!$this->reviews->delete($id)) throw new ApiException('Avis introuvable', 404);
        $this->reports->log($u, 'Suppression', 'Avis #' . $id, $this->ip($r));
        return $this->ok(['ok' => true]);
    }

    #[Route('/api/admin/search-stats', methods: ['GET'])]
    public function searchStats(Request $r): JsonResponse
    {
        $this->staff($r, self::ALL);
        $from = (string) $r->query->get('from', date('Y-m-d', strtotime('-30 days')));
        $to = (string) $r->query->get('to', date('Y-m-d'));
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $from) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $to)) throw new ApiException('Dates invalides', 422);
        return $this->ok($this->reports->searchStats($from, $to));
    }

    #[Route('/api/admin/sms', methods: ['GET'])]
    public function smsLogs(Request $r): JsonResponse
    {
        $this->staff($r, self::STAFF);
        return $this->ok(['logs' => $this->sms->logs(), 'providers' => $this->sms->providersInfo()]);
    }

    #[Route('/api/admin/sms/test', methods: ['POST'])]
    public function smsTest(Request $r): JsonResponse
    {
        $u = $this->staff($r, self::STAFF);
        $in = $this->body($r);
        $res = $this->sms->send((string) ($in['phone'] ?? ''), (string) ($in['country'] ?? 'DZ'), 'BAIA : SMS de test envoyé depuis le back-office.', 'marketing');
        $this->reports->log($u, 'SMS', 'Test vers ' . mb_substr((string) ($in['phone'] ?? ''), 0, 20) . ' → ' . $res['status'], $this->ip($r));
        return $this->ok($res);
    }

    #[Route('/api/admin/realtime', methods: ['GET'])]
    public function realtime(Request $r): JsonResponse
    {
        return $this->ok($this->realtime->staffTokens($this->staff($r, self::ALL)));
    }

    #[Route('/api/admin/integrations', methods: ['GET'])]
    public function integrations(Request $r): JsonResponse
    {
        $this->staff($r, self::ALL);
        return $this->ok([
            'mercure' => $this->realtime->mercureEnabled(),
            'socketio' => Sms::env('REALTIME_URL') !== '' && Sms::env('REALTIME_SECRET') !== '',
            'onesignal' => Sms::env('ONESIGNAL_APP_ID') !== '' && Sms::env('ONESIGNAL_API_KEY') !== '',
            'twilio' => $this->sms->configured('twilio'),
            'infobip' => $this->sms->configured('infobip'),
            'otpEcho' => Sms::env('SMS_ECHO_OTP') === '1',
        ]);
    }
}
