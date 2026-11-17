<?php

namespace App\Exception;

final class ApiException extends \RuntimeException
{
    /** @param array<string,string> $errors */
    public function __construct(string $message, public readonly int $status = 400, public readonly array $errors = [])
    {
        parent::__construct($message);
    }
}
