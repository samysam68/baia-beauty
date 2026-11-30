<?php

namespace App\Service;

use Doctrine\DBAL\Connection;

/**
 * Contenu éditable de la page d'accueil (Back-office > Page d'accueil).
 * Stocké en un seul document JSON. Un champ vide = le site utilise son texte par défaut (traductions fr / en / ar).
 * Toute valeur est validée côté serveur : types fixes, longueur limitée, images = chemin /… ou https://….
 */
final class HomeContent
{
    public function __construct(private Connection $db) {}

    private static function l3(): array
    {
        return ['fr' => '', 'en' => '', 'ar' => ''];
    }

    public static function defaults(): array
    {
        $l = self::l3();
        return [
            'animations' => true,
            'announce' => ['enabled' => true, 'text' => $l],
            'usps' => [['title' => $l, 'text' => $l], ['title' => $l, 'text' => $l], ['title' => $l, 'text' => $l]],
            'categoriesTitle' => $l,
            'concept' => ['eyebrow' => '', 'title' => $l, 'text' => $l, 'cta' => $l, 'img' => ''],
            'weekPickTitle' => $l,
            'newsTitle' => $l,
            'brandMonth' => ['title' => $l, 'text' => $l, 'cta' => $l],
            'socialTitle' => $l,
            'newsletter' => ['title' => $l, 'text' => $l, 'cta' => $l],
            'footer' => ['about' => $l, 'pay' => $l],
        ];
    }

    public function get(): array
    {
        $raw = $this->db->fetchOne('SELECT data FROM site_content WHERE id = 1');
        $saved = $raw ? json_decode((string) $raw, true) : [];
        if (!is_array($saved)) $saved = [];
        $err = [];
        return $this->clean(self::defaults(), $saved, '', $err);
    }

    /** @return array<string,string> erreurs par champ (ex. « concept.img ») */
    public function save(array $in): array
    {
        $err = [];
        $clean = $this->clean(self::defaults(), $in, '', $err);
        if ($err) return $err;
        $this->db->executeStatement('INSERT INTO site_content (id, data) VALUES (1, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)', [json_encode($clean, JSON_UNESCAPED_UNICODE)]);
        return [];
    }

    /** Parcourt le modèle : seules les clés connues sont gardées, chacune avec son type (booléen / texte). */
    private function clean(mixed $tpl, mixed $in, string $path, array &$err): mixed
    {
        if (is_bool($tpl)) return filter_var($in, FILTER_VALIDATE_BOOLEAN);
        if (is_string($tpl)) {
            $s = trim((string) (is_scalar($in) ? $in : ''));
            $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/u', '', $s) ?? '';
            if (mb_strlen($s) > 500) $err[$path] = 'Trop long (500 caractères max)';
            elseif (str_ends_with($path, '.img') && $s !== '' && !preg_match('#^(/|https?://)#i', $s)) $err[$path] = 'Image : chemin (/…) ou URL https://…';
            return $s;
        }
        $in = is_array($in) ? $in : [];
        $out = [];
        foreach ($tpl as $k => $t) $out[$k] = $this->clean($t, $in[$k] ?? $t, ltrim($path . '.' . $k, '.'), $err);
        return $out;
    }
}
