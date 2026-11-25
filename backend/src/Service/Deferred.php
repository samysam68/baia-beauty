<?php

namespace App\Service;

/** Tâches à exécuter APRÈS l'envoi de la réponse au visiteur (ex. alerte e-mail à la boutique) : le client n'attend pas. */
final class Deferred
{
    /** @var list<callable> */
    private array $queue = [];

    public function add(callable $task): void
    {
        $this->queue[] = $task;
    }

    public function run(): void
    {
        $tasks = $this->queue;
        $this->queue = [];
        foreach ($tasks as $t) {
            try { $t(); } catch (\Throwable) { /* une tâche différée ne doit jamais casser le reste */ }
        }
    }
}
