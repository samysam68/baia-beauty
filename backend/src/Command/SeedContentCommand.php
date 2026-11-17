<?php

namespace App\Command;

use App\Service\Content;
use Doctrine\DBAL\Connection;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;

#[AsCommand(name: 'app:seed-content', description: 'Ajoute les pages À propos / Contact et la FAQ de départ (ne touche pas au contenu existant)')]
final class SeedContentCommand extends Command
{
    public function __construct(private Connection $db)
    {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $output->writeln('<info>' . Content::seed($this->db) . ' élément(s) ajouté(s)</info>');
        return Command::SUCCESS;
    }
}
