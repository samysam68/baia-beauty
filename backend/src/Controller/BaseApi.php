<?php

namespace App\Controller;

use App\Exception\ApiException;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;

abstract class BaseApi extends AbstractController
{
    protected function ok(mixed $data, int $status = 200): JsonResponse
    {
        return new JsonResponse($data, $status, [], false);
    }

    /** Corps JSON (objet) — taille limitée, profondeur limitée. */
    protected function body(Request $r): array
    {
        $raw = $r->getContent();
        if (strlen($raw) > 2_000_000) throw new ApiException('Requête trop volumineuse', 413);
        if ($raw === '') return [];
        try {
            $d = json_decode($raw, true, 16, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            throw new ApiException('JSON invalide', 400);
        }
        return is_array($d) ? $d : [];
    }

    protected function ip(Request $r): ?string
    {
        return $r->getClientIp();
    }

    protected function fail(array $errors, string $message = 'Données invalides', int $status = 422): never
    {
        throw new ApiException($message, $status, $errors);
    }
}
