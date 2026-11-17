<?php

namespace App\Command;

use Doctrine\DBAL\Connection;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputArgument;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;

#[AsCommand(name: 'app:import-images', description: 'Importe en masse des photos produits : dossier de fichiers nommés EAN.jpg, EAN_2.jpg, EAN_3.png…')]
final class ImportImagesCommand extends Command
{
    public function __construct(private Connection $db, private string $projectDir = '')
    {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addArgument('dossier', InputArgument::REQUIRED, 'Dossier contenant les images (nom = code-barres, suffixe _2, _3… pour la galerie)');
    }

    protected function execute(InputInterface $in, OutputInterface $out): int
    {
        $src = rtrim((string) $in->getArgument('dossier'), '/\\');
        if (!is_dir($src)) { $out->writeln('<error>Dossier introuvable</error>'); return Command::FAILURE; }
        $dest = ($this->projectDir ?: dirname(__DIR__, 2)) . '/public/uploads/products';
        if (!is_dir($dest)) mkdir($dest, 0775, true);
        $db = $this->db;
        $ok = $bad = $unknown = 0;
        $files = glob($src . '/*.*') ?: [];
        natsort($files);
        $done = [];
        foreach ($files as $f) {
            if (!preg_match('/^(\d{8,14})(?:[_-](\d{1,2}))?\.(jpe?g|png|webp)$/i', basename($f), $m)) { $bad++; $out->writeln('<comment>nom ignoré : ' . basename($f) . '</comment>'); continue; }
            $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($f);
            if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true) || !@getimagesize($f)) { $bad++; $out->writeln('<comment>image invalide : ' . basename($f) . '</comment>'); continue; }
            $id = $db->fetchOne('SELECT id FROM products WHERE sku = ?', [$m[1]]);
            if (!$id) { $unknown++; $out->writeln('<comment>code-barres inconnu : ' . basename($f) . '</comment>'); continue; }
            $rank = max(1, (int) ($m[2] ?? 1));
            $name = $m[1] . ($rank > 1 ? "_$rank" : '') . '.' . strtolower($m[3] === 'jpeg' ? 'jpg' : $m[3]);
            copy($f, $dest . '/' . $name);
            $url = '/uploads/products/' . $name;
            if (empty($done[$id])) { // première image du lot pour ce produit : remplace le visuel provisoire
                $db->executeStatement("DELETE FROM product_images WHERE product_id = ? AND (url LIKE '/brand/placeholder%' OR url LIKE '/uploads/products/%')", [$id]);
                $done[$id] = true;
            }
            $db->insert('product_images', ['product_id' => $id, 'url' => $url, 'alt' => (string) $db->fetchOne('SELECT name FROM products WHERE id = ?', [$id]),
                'sort_order' => $rank - 1, 'is_main' => $rank === 1 ? 1 : 0]);
            $ok++;
        }
        // produits dont le lot n'a pas d'image n°1 : la plus petite devient principale
        $db->executeStatement('UPDATE product_images pi JOIN (SELECT product_id, MIN(sort_order) m FROM product_images GROUP BY product_id) x ON x.product_id = pi.product_id AND x.m = pi.sort_order SET pi.is_main = 1');
        $out->writeln("<info>$ok image(s) importée(s)</info>, $bad ignorée(s), $unknown code(s)-barres inconnu(s), " . count($done) . ' produit(s) concerné(s)');
        return Command::SUCCESS;
    }
}
