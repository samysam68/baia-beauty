<?php

namespace App\Command;

use Doctrine\DBAL\Connection;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputArgument;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;

#[AsCommand(name: 'app:import-catalog', description: "Importe le catalogue réel (JSON issu de l'Excel) ; --reset supprime d'abord les données de test")]
final class ImportCatalogCommand extends Command
{
    private const PLACEHOLDER = '/brand/placeholder.png';
    private const CATS = [
        'Maquillage' => ['makeup', 'Maquillage', 'Makeup', 'مكياج'], 'Soins visage' => ['skincare', 'Soins visage', 'Skincare', 'العناية بالبشرة'],
        'Parfums' => ['fragrance', 'Parfums', 'Fragrance', 'عطور'], 'Cheveux' => ['hair', 'Cheveux', 'Hair', 'الشعر'],
        'Corps & bain' => ['body', 'Corps & bain', 'Body & bath', 'الجسم والاستحمام'], 'Maison & bougies' => ['home', 'Maison & bougies', 'Home & candles', 'المنزل والشموع'],
        'Accessoires' => ['tools', 'Accessoires', 'Tools', 'إكسسوارات'],
    ];

    public function __construct(private Connection $db)
    {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addArgument('json', InputArgument::REQUIRED, 'Fichier JSON (tools/xlsx_to_json.py)')
            ->addOption('reset', null, InputOption::VALUE_NONE, "Supprime les données de test (commandes, clients de démo, avis, trafic, catalogue de démo) avant l'import");
    }

    private static function slug(string $s): string
    {
        $s = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $s) ?: $s;
        return trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($s)), '-');
    }

    protected function execute(InputInterface $in, OutputInterface $out): int
    {
        $data = json_decode((string) file_get_contents($in->getArgument('json')), true);
        if (!$data || empty($data['products'])) { $out->writeln('<error>JSON vide ou illisible</error>'); return Command::FAILURE; }
        $db = $this->db;

        if ($in->getOption('reset')) {
            $db->executeStatement('SET FOREIGN_KEY_CHECKS = 0');
            foreach (['funnel_events', 'page_views', 'sessions', 'sms_logs', 'activity_log', 'campaigns', 'order_status_history', 'order_items', 'orders', 'cart_items', 'carts',
                'samples', 'wishlists', 'reviews', 'search_logs', 'otp_codes', 'product_sizes', 'product_shades', 'product_images', 'products', 'brands', 'addresses', 'newsletter_subscribers'] as $t) {
                $db->executeStatement("TRUNCATE TABLE `$t`");
            }
            $db->executeStatement("DELETE FROM users WHERE role = 'customer'");
            $db->executeStatement('SET FOREIGN_KEY_CHECKS = 1');
            $out->writeln('Données de test supprimées (commandes, clients de démo, avis, trafic, anciens produits et marques).');
        }

        $catId = [];
        $order = 1;
        foreach (self::CATS as $label => [$k, $fr, $en, $ar]) {
            $id = $db->fetchOne('SELECT id FROM categories WHERE slug = ?', [$k]);
            if ($id) {
                $db->update('categories', ['name_fr' => $fr, 'name_en' => $en, 'name_ar' => $ar, 'sort_order' => $order, 'is_active' => 1], ['id' => $id]);
            } else {
                $db->insert('categories', ['slug' => $k, 'name_fr' => $fr, 'name_en' => $en, 'name_ar' => $ar, 'image' => "/img/cat-$k.svg", 'sort_order' => $order, 'is_active' => 1]);
                $id = $db->lastInsertId();
            }
            $catId[$label] = (int) $id;
            $order++;
        }

        $brandId = [];
        $now = gmdate('Y-m-d H:i:s');
        foreach ($data['products'] as $p) {
            $b = $p['brand'];
            if (isset($brandId[$b])) continue;
            $slug = self::slug($b);
            $row = $db->fetchAssociative('SELECT id FROM brands WHERE slug = ?', [$slug]);
            if ($row) { $brandId[$b] = (int) $row['id']; continue; }
            $meta = $data['brands'][$b] ?? [];
            $img = ($meta['logo'] ?? '') !== '' ? '/brand/' . $meta['logo'] : self::PLACEHOLDER;
            $db->insert('brands', ['slug' => $slug, 'name' => $b, 'image' => $img, 'description_fr' => ($meta['desc_fr'] ?? '') ?: null, 'is_brand_of_month' => 0, 'is_active' => 1, 'created_at' => $now]);
            $brandId[$b] = (int) $db->lastInsertId();
        }

        $n = $upd = $skip = 0;
        $seen = [];
        $db->beginTransaction();
        try {
            foreach ($data['products'] as $p) {
                if ($p['price'] === null || !isset($catId[$p['category']])) {
                    $skip++;
                    $out->writeln("<comment>ignoré : {$p['sku']} {$p['name']} (prix ou catégorie manquants)</comment>");
                    continue;
                }
                $price = $p['promo'] ?: $p['price'];
                $old = $p['promo'] ? $p['price'] : null;
                $cols = ['brand_id' => $brandId[$p['brand']], 'category_id' => $catId[$p['category']], 'name' => mb_substr($p['name'], 0, 190),
                    'description_fr' => $p['desc_fr'] ?: null, 'price' => $price, 'old_price' => $old, 'stock' => $p['stock'], 'badge' => $old ? 'sale' : null,
                    'is_active' => $p['active'] ? 1 : 0];
                $sku = $p['sku'];
                $id = $db->fetchOne('SELECT id FROM products WHERE sku = ?', [$sku]);
                if ($id && !empty($seen[$sku])) { $sku .= '-2'; $id = $db->fetchOne('SELECT id FROM products WHERE sku = ?', [$sku]); }
                $seen[$p['sku']] = true;
                if ($id) {
                    $db->update('products', $cols, ['id' => $id]);
                    $upd++;
                    if ($p['image'] !== '') $db->update('product_images', ['url' => '/uploads/products/' . $p['image']], ['product_id' => $id, 'is_main' => 1]);
                } else {
                    $base = substr(self::slug($p['brand'] . ' ' . $p['name']), 0, 160);
                    $slug = $base;
                    $i = 1;
                    while ($db->fetchOne('SELECT COUNT(*) FROM products WHERE slug = ?', [$slug]) > 0) $slug = $base . '-' . (++$i);
                    $db->insert('products', $cols + ['sku' => $sku, 'slug' => $slug, 'is_new' => 0]);
                    $id = $db->lastInsertId();
                    $n++;
                    $img = $p['image'] !== '' ? '/uploads/products/' . $p['image'] : self::PLACEHOLDER;
                    $db->insert('product_images', ['product_id' => $id, 'url' => $img, 'alt' => mb_substr($p['name'], 0, 190), 'sort_order' => 0, 'is_main' => 1]);
                }
            }
            $db->commit();
        } catch (\Throwable $e) {
            $db->rollBack();
            throw $e;
        }

        $out->writeln("<info>Import terminé</info> : $n créés, $upd mis à jour, $skip ignorés · " . count($brandId) . ' marques');
        return Command::SUCCESS;
    }
}
