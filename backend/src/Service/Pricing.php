<?php

namespace App\Service;

/** Prix, promo, livraison et TVA : calculés TOUJOURS côté serveur (le navigateur n'est jamais source de vérité). */
final class Pricing
{
    public static function round(float $n): float
    {
        return round($n, 2);
    }

    public static function vat(float $total, float $rate): float
    {
        return self::round($total - $total / (1 + $rate / 100));
    }

    /** @param array{ok:bool,discount:float,reason?:string} $r */
    public static function evalPromo(?array $promo, float $subtotal, bool $hasPrevious, ?\DateTimeImmutable $now = null): array
    {
        if (!$promo) return ['ok' => false, 'discount' => 0.0, 'reason' => 'unknown'];
        if (!$promo['active']) return ['ok' => false, 'discount' => 0.0, 'reason' => 'inactive'];
        $day = ($now ?? new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d');
        if (($promo['start'] && $day < $promo['start']) || ($promo['end'] && $day > $promo['end'])) return ['ok' => false, 'discount' => 0.0, 'reason' => 'expired'];
        if ($promo['maxUses'] !== null && $promo['used'] >= $promo['maxUses']) return ['ok' => false, 'discount' => 0.0, 'reason' => 'used'];
        if ($subtotal < $promo['minOrder']) return ['ok' => false, 'discount' => 0.0, 'reason' => 'min'];
        if ($promo['firstOrderOnly'] && $hasPrevious) return ['ok' => false, 'discount' => 0.0, 'reason' => 'first'];
        $raw = $promo['type'] === 'percent' ? $subtotal * $promo['value'] / 100 : $promo['value'];
        return ['ok' => true, 'discount' => self::round(min($subtotal, $raw))];
    }

    /** @param list<array<string,mixed>> $zones */
    public static function shipping(array $zones, array $settings, string $country, float $amount): array
    {
        $zone = null;
        foreach ($zones as $z) if ($z['country'] === $country && $z['active']) { $zone = $z; break; }
        if (!$zone) {
            $free = $amount >= $settings['freeShippingThreshold'];
            return ['fee' => $free ? 0.0 : (float) $settings['defaultShippingFee'], 'free' => $free, 'daysMin' => 2, 'daysMax' => 4];
        }
        if ($zone['mode'] === 'free') return ['fee' => 0.0, 'free' => true, 'daysMin' => $zone['daysMin'], 'daysMax' => $zone['daysMax']];
        if ($zone['mode'] === 'fixed') return ['fee' => (float) $zone['fee'], 'free' => $zone['fee'] == 0, 'daysMin' => $zone['daysMin'], 'daysMax' => $zone['daysMax']];
        $free = $amount >= $zone['threshold'];
        return ['fee' => $free ? 0.0 : (float) $zone['fee'], 'free' => $free, 'daysMin' => $zone['daysMin'], 'daysMax' => $zone['daysMax']];
    }

    /** Livraison par wilaya : tarif à domicile ou au bureau ; gratuite au-delà du seuil général. Retombe sur les règles par pays si la wilaya est inconnue. */
    public static function shippingRate(array $rates, array $zones, array $settings, string $country, string $region, string $type, float $amount): array
    {
        foreach ($rates as $r) {
            if ($r['country'] === $country && $r['region'] === $region && $r['active']) {
                $fee = (float) ($type === 'desk' ? $r['deskFee'] : $r['homeFee']);
                $free = $amount >= (float) $settings['freeShippingThreshold'] || $fee == 0.0;
                return ['fee' => $free ? 0.0 : $fee, 'free' => $free, 'daysMin' => $r['daysMin'], 'daysMax' => $r['daysMax'], 'known' => true];
            }
        }
        return self::shipping($zones, $settings, $country, $amount) + ['known' => false];
    }
}
