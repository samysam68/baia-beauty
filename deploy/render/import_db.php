<?php
// Importe la structure + le catalogue (deploy/baia-data.sql) dans la base distante.
// Usage (PowerShell) : définir DB_HOST, DB_PORT, DB_USER, DB_PASS, DB_NAME dans le terminal, puis : php deploy/render/import_db.php
foreach (['DB_HOST', 'DB_USER', 'DB_PASS', 'DB_NAME'] as $k) if (getenv($k) === false) exit("Variable manquante : $k\n");
$m = mysqli_init();
mysqli_options($m, MYSQLI_OPT_SSL_VERIFY_SERVER_CERT, true);
$m->ssl_set(null, null, null, null, null);
if (!@$m->real_connect(getenv('DB_HOST'), getenv('DB_USER'), getenv('DB_PASS'), getenv('DB_NAME'), (int) (getenv('DB_PORT') ?: 4000), null, MYSQLI_CLIENT_SSL)) exit('Connexion impossible : ' . mysqli_connect_error() . "\n");
$m->set_charset('utf8mb4');
$sql = file_get_contents($argv[1] ?? (__DIR__ . '/../baia-data.sql'));
if (!$m->multi_query($sql)) exit('Erreur : ' . $m->error . "\n");
$n = 0;
do { $n++; if ($r = $m->store_result()) $r->free(); } while ($m->more_results() && $m->next_result());
if ($m->errno) exit("Erreur à l'instruction $n : " . $m->error . "\n");
echo "Import terminé ($n instructions). Produits : " . $m->query('SELECT COUNT(*) FROM products')->fetch_row()[0] . "\n";
