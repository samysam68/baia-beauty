<?php

namespace App\Command;

use App\Service\DemoSeeder;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;

#[AsCommand(name: 'app:seed-demo', description: 'Réinitialise la base avec les données de démonstration (comptes, catalogue, commandes, trafic)')]
final class SeedDemoCommand extends Command
{
    public function __construct(private DemoSeeder $seeder)
    {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $t = microtime(true);
        $c = $this->seeder->run();
        $output->writeln('<info>Base de démonstration prête</info> (' . round(microtime(true) - $t, 1) . ' s)');
        foreach ($c as $k => $v) $output->writeln(sprintf('  %-12s %d', $k, $v));
        $output->writeln("\nComptes : superadmin@baia.local / Super@123 · admin@baia.local / Admin@123 · manager@baia.local / Manager@123 · client@baia.local / Client@123");
        return Command::SUCCESS;
    }
}
