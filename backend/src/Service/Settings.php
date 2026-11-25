<?php

namespace App\Service;

use Doctrine\DBAL\Connection;

final class Settings
{
    public const DEFAULTS = [
        'shopName' => 'BAIA', 'currency' => 'DZD', 'vatRate' => 19, 'freeShippingThreshold' => 15000, 'defaultShippingFee' => 600,
        'lowStockThreshold' => 5, 'eurRate' => 177.6, 'welcomePromo' => 'BAIA10', 'defaultLang' => 'fr', 'orderPrefix' => 'BA-',
        'contactEmail' => 'contact@baia.local', 'contactPhone' => '0550 00 00 00', 'address' => 'Alger, Algérie', 'legalName' => 'BAIA SARL',
        'taxId' => '000000000000000', 'tradeRegister' => '00/00-0000000A00', 'smsProvider' => '', 'instagram' => 'https://www.instagram.com/',
        'tiktok' => 'https://www.tiktok.com/', 'facebook' => 'https://www.facebook.com/',
        'docFooter' => 'Merci pour votre confiance. Paiement à la livraison.', 'maintenance' => false,
        'smsOnOrder' => true, 'smsOnStatus' => true, 'otpCheckout' => false, 'siteUrl' => '',
        'seoTitle' => 'BAIA : maquillage, soins et parfums des plus grandes marques',
        'seoDescription' => 'BAIA, votre boutique beauté en ligne en Algérie et en Tunisie : maquillage, soins du visage et parfums des plus grandes marques. Produits 100 % authentiques, paiement à la livraison.',
    ];
    private const BOOL = ['maintenance', 'smsOnOrder', 'smsOnStatus', 'otpCheckout'];
    private const NUM = ['vatRate', 'freeShippingThreshold', 'defaultShippingFee', 'lowStockThreshold', 'eurRate'];
    private const PUBLIC = ['shopName', 'currency', 'vatRate', 'freeShippingThreshold', 'defaultShippingFee', 'defaultLang',
        'contactEmail', 'contactPhone', 'address', 'legalName', 'taxId', 'tradeRegister', 'docFooter', 'instagram', 'tiktok', 'facebook', 'maintenance', 'orderPrefix', 'otpCheckout', 'seoTitle', 'seoDescription', 'siteUrl'];

    public function __construct(private Connection $db) {}

    public function all(): array
    {
        $s = self::DEFAULTS;
        foreach ($this->db->fetchAllAssociative('SELECT setting_key, setting_value FROM settings') as $r) {
            $k = $r['setting_key'];
            if (!array_key_exists($k, $s)) continue;
            $s[$k] = in_array($k, self::NUM, true) ? +$r['setting_value'] : (in_array($k, self::BOOL, true) ? $r['setting_value'] === '1' : $r['setting_value']);
        }
        return $s;
    }

    public function public(): array
    {
        return array_intersect_key($this->all(), array_flip(self::PUBLIC));
    }

    /** @return array<string,string> erreurs */
    public function update(array $in): array
    {
        $e = [];
        $clean = [];
        foreach (self::DEFAULTS as $k => $d) {
            if (!array_key_exists($k, $in)) continue;
            $v = $in[$k];
            if (in_array($k, self::NUM, true)) {
                if (!is_numeric($v) || $v < 0 || ($k === 'vatRate' && $v > 100) || ($k === 'eurRate' && ($v < 1 || $v > 100000))) { $e[$k] = 'Valeur invalide'; continue; }
                $clean[$k] = (string) $v;
            } elseif (in_array($k, self::BOOL, true)) {
                $clean[$k] = $v ? '1' : '0';
            } else {
                $s = trim((string) $v);
                if (mb_strlen($s) > 480) { $e[$k] = 'Trop long'; continue; }
                if (in_array($k, ['instagram', 'tiktok', 'facebook'], true) && $s !== '' && !preg_match('#^https://#i', $s)) { $e[$k] = 'Doit commencer par https://'; continue; }
                if ($k === 'contactEmail' && $s !== '' && !filter_var($s, FILTER_VALIDATE_EMAIL)) { $e[$k] = 'E-mail invalide'; continue; }
                if ($k === 'siteUrl' && $s !== '' && !preg_match('#^https?://#i', $s)) { $e[$k] = 'Doit commencer par http:// ou https://'; continue; }
                if ($k === 'smsProvider' && $s !== '' && !isset(\App\Service\Sms::PROVIDERS[$s])) { $e[$k] = 'Fournisseur inconnu'; continue; }
                if ($k === 'defaultLang' && !in_array($s, ['fr', 'en', 'ar'], true)) { $e[$k] = 'Langue invalide'; continue; }
                if (($k === 'shopName' || $k === 'currency') && $s === '') { $e[$k] = 'Champ requis'; continue; }
                $clean[$k] = $s;
            }
        }
        if ($e) return $e;
        $oldRate = $this->all()['eurRate'];
        foreach ($clean as $k => $v) {
            $this->db->executeStatement('INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)', [$k, $v]);
        }
        // Le taux euro -> dinar a change : on recalcule le prix en dinars des produits qui ont un prix en euros
        if (isset($clean['eurRate']) && abs((float) $clean['eurRate'] - (float) $oldRate) > 0.00001) $this->applyEurRate((float) $clean['eurRate']);
        return [];
    }

    /** Prix en dinars = prix en euros x taux, pour les produits importes avec un prix en euros. @return int nombre de produits mis a jour */
    public function applyEurRate(?float $rate = null): int
    {
        $rate ??= (float) $this->all()['eurRate'];
        return (int) $this->db->executeStatement('UPDATE products SET price = ROUND(price_eur * ?, 2) WHERE price_eur IS NOT NULL AND price_eur > 0', [$rate]);
    }
}
