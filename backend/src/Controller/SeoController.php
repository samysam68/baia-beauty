<?php

namespace App\Controller;

use App\Service\Seo;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

/** Sert l'application React (build) avec balises SEO + contenu pré-rendu, ainsi que sitemap.xml et robots.txt. */
final class SeoController extends AbstractController
{
    public function __construct(private Seo $seo) {}

    #[Route('/sitemap.xml', methods: ['GET'], priority: 10)]
    public function sitemap(Request $r): Response
    {
        return new Response($this->seo->sitemap($r), 200, ['Content-Type' => 'application/xml; charset=UTF-8', 'Cache-Control' => 'public, max-age=3600']);
    }

    #[Route('/robots.txt', methods: ['GET'], priority: 10)]
    public function robots(Request $r): Response
    {
        return new Response($this->seo->robots($r), 200, ['Content-Type' => 'text/plain; charset=UTF-8', 'Cache-Control' => 'public, max-age=3600']);
    }

    #[Route('/{path}', requirements: ['path' => '(?!api(/|$)|uploads/|assets/|img/|video/|\.well-known/|socket\.io/).*'], defaults: ['path' => ''], methods: ['GET', 'HEAD'], priority: -100)]
    public function page(Request $r, string $path = ''): Response
    {
        $file = $this->getParameter('kernel.project_dir') . '/public/index.html';
        if (!is_file($file)) {
            return new Response('Application non construite : exécutez « npm run build » dans le dossier frontend.', 503, ['Content-Type' => 'text/plain; charset=UTF-8']);
        }
        $meta = $this->seo->meta('/' . ltrim($path, '/'), $r);
        $html = $this->seo->render((string) file_get_contents($file), $meta);
        $headers = ['Content-Type' => 'text/html; charset=UTF-8', 'Cache-Control' => 'no-cache'];
        if (str_starts_with('/' . ltrim($path, '/'), '/admin')) {
            // Back-office : politique CSP stricte (aucun script externe ni en ligne), jamais en cache, jamais indexé, jamais dans une iframe
            $headers['Content-Security-Policy'] = "default-src 'self'; script-src 'self' https://cdn.onesignal.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; media-src 'self' blob:; "
                . "connect-src 'self' ws: wss: http://127.0.0.1:* http://localhost:* https://onesignal.com https://*.onesignal.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'";
            $headers['Cache-Control'] = 'no-store, max-age=0';
            $headers['X-Robots-Tag'] = 'noindex, nofollow, noarchive';
        }
        return new Response($html, $meta['status'], $headers);
    }
}
