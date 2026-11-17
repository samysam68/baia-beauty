<?php
// À lancer après chaque import : le réseau de Render coupe les réponses contenant des liens sociaux « vides »
// (ex. https://www.instagram.com/). On les remplace par des adresses de profil provisoires (à remplacer par les vraies dans le back-office).
$m = mysqli_init(); mysqli_options($m, MYSQLI_OPT_SSL_VERIFY_SERVER_CERT, true);
$m->real_connect(getenv('DB_HOST'), getenv('DB_USER'), getenv('DB_PASS'), getenv('DB_NAME'), (int) getenv('DB_PORT'), null, MYSQLI_CLIENT_SSL) or exit("connexion impossible\n");
$m->query("UPDATE social_posts SET url = 'https://www.instagram.com/baiabeauty' WHERE url LIKE '%instagram.com/'");
$m->query("UPDATE social_posts SET url = 'https://www.tiktok.com/@baiabeauty' WHERE url LIKE '%tiktok.com/'");
foreach (['instagram' => 'https://www.instagram.com/baiabeauty', 'tiktok' => 'https://www.tiktok.com/@baiabeauty', 'facebook' => 'https://www.facebook.com/baiabeauty'] as $k => $v) {
    $s = $m->prepare("UPDATE settings SET setting_value = ? WHERE setting_key = ? AND (setting_value = '' OR setting_value LIKE '%.com/')"); $s->bind_param('ss', $v, $k); $s->execute();
}
echo "liens sociaux corriges\n";
