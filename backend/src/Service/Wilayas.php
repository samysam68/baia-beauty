<?php

namespace App\Service;

use Doctrine\DBAL\Connection;

/** Liste officielle des 58 wilayas (Algérie) et 24 gouvernorats (Tunisie) + tarifs de départ MODIFIABLES dans le back-office. */
final class Wilayas
{
    public const DZ = ['Adrar', 'Chlef', 'Laghouat', 'Oum El Bouaghi', 'Batna', 'Béjaïa', 'Biskra', 'Béchar', 'Blida', 'Bouira', 'Tamanrasset', 'Tébessa', 'Tlemcen', 'Tiaret',
        'Tizi Ouzou', 'Alger', 'Djelfa', 'Jijel', 'Sétif', 'Saïda', 'Skikda', 'Sidi Bel Abbès', 'Annaba', 'Guelma', 'Constantine', 'Médéa', 'Mostaganem', "M'Sila", 'Mascara',
        'Ouargla', 'Oran', 'El Bayadh', 'Illizi', 'Bordj Bou Arréridj', 'Boumerdès', 'El Tarf', 'Tindouf', 'Tissemsilt', 'El Oued', 'Khenchela', 'Souk Ahras', 'Tipaza', 'Mila',
        'Aïn Defla', 'Naâma', 'Aïn Témouchent', 'Ghardaïa', 'Relizane', 'Timimoun', 'Bordj Badji Mokhtar', 'Ouled Djellal', 'Béni Abbès', 'In Salah', 'In Guezzam', 'Touggourt',
        'Djanet', "El M'Ghair", 'El Menia'];
    public const TN = ['Tunis', 'Ariana', 'Ben Arous', 'Manouba', 'Nabeul', 'Zaghouan', 'Bizerte', 'Béja', 'Jendouba', 'Le Kef', 'Siliana', 'Sousse', 'Monastir', 'Mahdia', 'Sfax',
        'Kairouan', 'Kasserine', 'Sidi Bouzid', 'Gabès', 'Médenine', 'Tataouine', 'Gafsa', 'Tozeur', 'Kébili'];

    private const DZ_SOUTH = ['Adrar', 'Laghouat', 'Béchar', 'Tamanrasset', 'Ouargla', 'Illizi', 'Tindouf', 'El Oued', 'Ghardaïa', 'Timimoun', 'Bordj Badji Mokhtar', 'Ouled Djellal',
        'Béni Abbès', 'In Salah', 'In Guezzam', 'Touggourt', 'Djanet', "El M'Ghair", 'El Menia', 'Biskra', 'El Bayadh', 'Naâma'];

    /** Insère les wilayas absentes (ne modifie jamais un tarif existant). @return int nombre ajouté */
    public static function seed(Connection $db): int
    {
        $n = 0;
        $rows = [];
        foreach (self::DZ as $w) {
            $south = in_array($w, self::DZ_SOUTH, true);
            [$home, $desk] = $w === 'Alger' ? [500, 350] : ($south ? [1000, 700] : [700, 450]);
            $rows[] = ['DZ', $w, $home, $desk, $south ? 3 : 2, $south ? 6 : 4];
        }
        foreach (self::TN as $g) $rows[] = ['TN', $g, 900, 700, 3, 6];
        foreach ($rows as [$c, $r, $h, $d, $a, $b]) {
            if ($db->fetchOne('SELECT id FROM shipping_rates WHERE country = ? AND region = ?', [$c, $r])) continue;
            $db->insert('shipping_rates', ['country' => $c, 'region' => $r, 'home_fee' => $h, 'desk_fee' => $d, 'days_min' => $a, 'days_max' => $b, 'is_active' => 1]);
            $n++;
        }
        return $n;
    }
}
