<?php

namespace App\EventSubscriber;

use App\Service\Deferred;
use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpKernel\Event\TerminateEvent;
use Symfony\Component\HttpKernel\KernelEvents;

/** Exécute les tâches différées une fois la réponse envoyée au navigateur. */
final class TerminateSubscriber implements EventSubscriberInterface
{
    public function __construct(private Deferred $deferred) {}

    public static function getSubscribedEvents(): array
    {
        return [KernelEvents::TERMINATE => 'onTerminate'];
    }

    public function onTerminate(TerminateEvent $e): void
    {
        $this->deferred->run();
    }
}
