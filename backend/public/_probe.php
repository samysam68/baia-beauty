<?php
header('Content-Type: text/plain');
$port = $_SERVER['SERVER_PORT'] ?? getenv('PORT');
foreach (['/', '/shop', '/api/csrf'] as $p) {
    $ctx = stream_context_create(['http' => ['timeout' => 40, 'ignore_errors' => true, 'header' => "Connection: close\r\n"]]);
    $t = microtime(true);
    $body = @file_get_contents("http://127.0.0.1:$port$p", false, $ctx);
    echo "== $p  len=" . strlen((string) $body) . '  ' . round(microtime(true) - $t, 2) . "s\n";
    foreach ($http_response_header ?? [] as $h) echo "   $h\n";
}
echo 'mem peak ' . round(memory_get_peak_usage(true) / 1048576) . " Mo\n";
echo @file_get_contents('/sys/fs/cgroup/memory.max') . @file_get_contents('/sys/fs/cgroup/memory.current');
