<?php

namespace App\EventSubscriber;

use App\Exception\ApiException;
use Psr\Log\LoggerInterface;
use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Event\ExceptionEvent;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\Event\ResponseEvent;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Security\Csrf\CsrfToken;
use Symfony\Component\RateLimiter\RateLimiterFactory;
use Symfony\Component\Security\Csrf\CsrfTokenManagerInterface;

/**
 * Pour toutes les routes /api :
 *  - protection CSRF (en-tête X-CSRF-Token lié à la session) sur POST / PUT / PATCH / DELETE
 *  - en-têtes de sécurité (nosniff, anti-clickjacking, pas de cache)
 *  - erreurs toujours renvoyées en JSON, sans fuite de détails techniques (hors mode debug)
 */
final class ApiSubscriber implements EventSubscriberInterface
{
    public function __construct(
        private CsrfTokenManagerInterface $csrf, private LoggerInterface $logger,
        private RateLimiterFactory $apiGlobalLimiter, private RateLimiterFactory $apiWriteLimiter, private RateLimiterFactory $apiOrdersLimiter,
        private RateLimiterFactory $apiPromoLimiter, private RateLimiterFactory $apiFormsLimiter, private RateLimiterFactory $apiOtpLimiter,
        private bool $debug = false,
    ) {}

    /** Limitation de débit des visiteurs, par IP : global, écritures, et seuils stricts pour commandes / codes promo / formulaires / SMS. */
    private function throttle(\Symfony\Component\HttpFoundation\Request $r): ?JsonResponse
    {
        $path = $r->getPathInfo();
        if (str_starts_with($path, '/api/admin')) return null; // géré dans AdminController (session + 2 h)
        $ip = (string) ($r->getClientIp() ?? 'unknown');
        $checks = [$this->apiGlobalLimiter];
        if ($r->getMethod() !== 'GET') {
            if (!str_starts_with($path, '/api/track/')) $checks[] = $this->apiWriteLimiter;
            $special = match (true) {
                $path === '/api/orders' => $this->apiOrdersLimiter,
                $path === '/api/promo/check' => $this->apiPromoLimiter,
                $path === '/api/newsletter', $path === '/api/contact' => $this->apiFormsLimiter,
                $path === '/api/otp/send' => $this->apiOtpLimiter,
                default => null,
            };
            if ($special) $checks[] = $special;
        }
        foreach ($checks as $f) {
            $l = $f->create($ip)->consume();
            if (!$l->isAccepted()) {
                $wait = max(1, $l->getRetryAfter()->getTimestamp() - time());
                return new JsonResponse(['error' => 'Trop de requêtes. Réessayez dans ' . ($wait > 90 ? ceil($wait / 60) . ' min' : $wait . ' s') . '.', 'code' => 'rate_limited'], 429, ['Retry-After' => (string) $wait]);
            }
        }
        return null;
    }

    public static function getSubscribedEvents(): array
    {
        return [KernelEvents::REQUEST => ['onRequest', 8], KernelEvents::RESPONSE => 'onResponse', KernelEvents::EXCEPTION => 'onException'];
    }

    private static function isApi(string $path): bool
    {
        return str_starts_with($path, '/api/') || $path === '/api';
    }

    public function onRequest(RequestEvent $e): void
    {
        $r = $e->getRequest();
        if (!$e->isMainRequest() || !self::isApi($r->getPathInfo())) return;
        if ($resp = $this->throttle($r)) { $e->setResponse($resp); return; }
        if (in_array($r->getMethod(), ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
            $token = (string) $r->headers->get('X-CSRF-Token', '');
            if ($token === '' || !$this->csrf->isTokenValid(new CsrfToken('api', $token))) {
                $e->setResponse(new JsonResponse(['error' => 'Jeton de sécurité invalide ou expiré. Rechargez la page.', 'code' => 'csrf'], 419));
            }
        }
    }

    public function onResponse(ResponseEvent $e): void
    {
        $r = $e->getRequest();
        $h = $e->getResponse()->headers;
        header_remove('X-Powered-By'); // ne pas révéler la version de PHP
        $h->remove('X-Powered-By');
        $h->set('X-Content-Type-Options', 'nosniff');
        $h->set('X-Frame-Options', 'DENY');
        $h->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $h->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
        $h->set('Cross-Origin-Opener-Policy', 'same-origin');
        $h->set('X-Permitted-Cross-Domain-Policies', 'none');
        if ($r->isSecure()) $h->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains'); // HTTPS uniquement
        if (self::isApi($r->getPathInfo())) $h->set('Cache-Control', 'no-store');
    }

    public function onException(ExceptionEvent $e): void
    {
        $r = $e->getRequest();
        if (!self::isApi($r->getPathInfo())) return;
        $t = $e->getThrowable();
        if ($t instanceof ApiException) {
            $e->setResponse(new JsonResponse(['error' => $t->getMessage(), 'errors' => (object) $t->errors], $t->status));
            return;
        }
        if ($t instanceof HttpExceptionInterface) {
            $msg = match ($t->getStatusCode()) { 404 => 'Ressource introuvable', 405 => 'Méthode non autorisée', 429 => 'Trop de requêtes, réessayez plus tard', default => $t->getMessage() ?: 'Requête invalide' };
            $e->setResponse(new JsonResponse(['error' => $msg], $t->getStatusCode(), $t->getHeaders()));
            return;
        }
        $this->logger->error('API error: ' . $t->getMessage(), ['exception' => $t]);
        $body = ['error' => 'Erreur serveur'];
        if ($this->debug) $body['detail'] = $t::class . ': ' . $t->getMessage() . ' @ ' . basename($t->getFile()) . ':' . $t->getLine();
        $e->setResponse(new JsonResponse($body, 500));
    }
}
