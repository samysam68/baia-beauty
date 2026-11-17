<?php
// Base MySQL distante (ex. TiDB Cloud) : connexion chiffrée quand DB_SSL=1 (certificats du système).
use Symfony\Component\DependencyInjection\Loader\Configurator\ContainerConfigurator;

return static function (ContainerConfigurator $c): void {
    if (($_ENV['DB_SSL'] ?? $_SERVER['DB_SSL'] ?? getenv('DB_SSL')) === '1') {
        $c->extension('doctrine', ['dbal' => ['options' => [
            \PDO::MYSQL_ATTR_SSL_CA => ($_ENV['DB_SSL_CA'] ?? $_SERVER['DB_SSL_CA'] ?? getenv('DB_SSL_CA')) ?: '/etc/ssl/certs/ca-certificates.crt',
            \PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT => true,
        ]]]);
    }
};
