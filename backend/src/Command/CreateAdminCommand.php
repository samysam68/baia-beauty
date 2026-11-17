<?php

namespace App\Command;

use App\Service\Accounts;
use App\Service\AdminSecurity;
use Doctrine\DBAL\Connection;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputArgument;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;

#[AsCommand(name: 'app:create-admin', description: 'Crée (ou met à jour) un compte du back-office avec un mot de passe fort — à utiliser sur le serveur de test / production')]
final class CreateAdminCommand extends Command
{
    public function __construct(private Connection $db)
    {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addArgument('email', InputArgument::REQUIRED, 'E-mail de connexion')
            ->addArgument('password', InputArgument::REQUIRED, 'Mot de passe (12 car. min., majuscule, minuscule, chiffre, symbole)')
            ->addOption('name', null, InputOption::VALUE_REQUIRED, 'Nom affiché', 'Administrateur')
            ->addOption('role', null, InputOption::VALUE_REQUIRED, 'superadmin | admin | manager', 'superadmin');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $email = mb_strtolower(trim((string) $input->getArgument('email')));
        $pw = (string) $input->getArgument('password');
        $role = (string) $input->getOption('role');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) { $output->writeln('<error>E-mail invalide</error>'); return Command::FAILURE; }
        if (!in_array($role, Accounts::ADMIN_ROLES, true)) { $output->writeln('<error>Rôle invalide</error>'); return Command::FAILURE; }
        if ($err = AdminSecurity::staffPasswordError($pw, $email)) { $output->writeln('<error>Mot de passe refusé : ' . $err . '</error>'); return Command::FAILURE; }
        $row = ['name' => (string) $input->getOption('name'), 'email' => $email, 'password_hash' => Accounts::hash($pw), 'role' => $role, 'is_active' => 1, 'failed_logins' => 0, 'locked_until' => null];
        $id = $this->db->fetchOne('SELECT id FROM users WHERE email = ?', [$email]);
        if ($id) { $this->db->update('users', $row, ['id' => $id]); $output->writeln("<info>Compte mis à jour : $email ($role)</info>"); }
        else { $this->db->insert('users', $row); $output->writeln("<info>Compte créé : $email ($role)</info>"); }
        return Command::SUCCESS;
    }
}
