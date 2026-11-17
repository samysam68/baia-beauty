<?php

namespace App\Command;

use App\Service\Wilayas;
use Doctrine\DBAL\Connection;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;

#[AsCommand(name: 'app:seed-wilayas', description: 'Ajoute les 58 wilayas et 24 gouvernorats avec des tarifs de départ (ne touche pas aux tarifs existants)')]
final class SeedWilayasCommand extends Command
{
    public function __construct(private Connection $db)
    {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $output->writeln('<info>' . Wilayas::seed($this->db) . ' wilaya(s)/gouvernorat(s) ajouté(s)</info>');
        return Command::SUCCESS;
    }
}
