<?php

namespace App\Service;

use Doctrine\DBAL\Connection;

final class Orders
{
    public const STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'returned'];

    public function __construct(private Connection $db, private Settings $settings, private Collections $cols) {}

    private static function utc(): \DateTimeImmutable
    {
        return new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
    }

    /** @param list<array<string,mixed>> $rows */
    private function hydrate(array $rows, bool $withToken = false): array
    {
        if (!$rows) return [];
        $ids = array_map(fn ($r) => (int) $r['id'], $rows);
        $ph = implode(',', array_fill(0, count($ids), '?'));
        $items = $hist = [];
        foreach ($this->db->fetchAllAssociative("SELECT * FROM order_items WHERE order_id IN ($ph) ORDER BY id", $ids) as $i) {
            $items[$i['order_id']][] = ['productId' => $i['product_id'] === null ? null : (int) $i['product_id'], 'name' => $i['product_name'], 'brand' => (string) $i['brand_name'],
                'shade' => $i['shade'], 'size' => $i['size'], 'unitPrice' => (float) $i['unit_price'], 'qty' => (int) $i['qty']];
        }
        foreach ($this->db->fetchAllAssociative("SELECT h.*, u.name AS by_name FROM order_status_history h LEFT JOIN users u ON u.id = h.changed_by WHERE h.order_id IN ($ph) ORDER BY h.id", $ids) as $h) {
            $hist[$h['order_id']][] = ['status' => $h['status'], 'date' => Collections::iso($h['created_at']), 'by' => $h['by_name'], 'note' => $h['note']];
        }
        $out = [];
        foreach ($rows as $r) {
            $id = (int) $r['id'];
            $o = [
                'id' => $id, 'number' => $r['order_number'], 'date' => Collections::iso($r['created_at']), 'customer' => $r['customer_name'], 'phone' => $r['phone'],
                'email' => $r['email'], 'country' => $r['country'], 'region' => $r['region'], 'deliveryType' => $r['delivery_type'] ?? 'home', 'address' => $r['address'], 'notes' => $r['notes'],
                'items' => $items[$id] ?? [], 'subtotal' => (float) $r['subtotal'], 'discount' => (float) $r['discount'], 'shipping' => (float) $r['shipping_fee'],
                'tax' => (float) $r['tax'], 'total' => (float) $r['total'], 'promo' => $r['promo_code'], 'sampleName' => $r['sample_name'],
                'payment' => $r['payment_method'], 'paid' => $r['payment_status'] === 'paid', 'status' => $r['status'], 'history' => $hist[$id] ?? [],
            ];
            if ($withToken) $o['token'] = $r['public_token'];
            $out[] = $o;
        }
        return $out;
    }

    public function all(): array
    {
        return $this->hydrate($this->db->fetchAllAssociative('SELECT * FROM orders ORDER BY created_at DESC, id DESC'));
    }

    public function find(int $id, bool $withToken = false): ?array
    {
        return $this->hydrate($this->db->fetchAllAssociative('SELECT * FROM orders WHERE id = ?', [$id]), $withToken)[0] ?? null;
    }

    public function forUser(int $userId, string $email): array
    {
        return $this->hydrate($this->db->fetchAllAssociative(
            'SELECT * FROM orders WHERE user_id = ? OR (email IS NOT NULL AND email = ?) ORDER BY created_at DESC, id DESC', [$userId, $email]), true);
    }

    public function byToken(int $id, string $token): ?array
    {
        $row = $this->db->fetchAssociative('SELECT * FROM orders WHERE id = ?', [$id]);
        if (!$row || !hash_equals((string) $row['public_token'], $token)) return null;
        return $this->hydrate([$row])[0];
    }

    public function promoByCode(string $code, bool $lock = false): ?array
    {
        $r = $this->db->fetchAssociative('SELECT * FROM promo_codes WHERE code = ?' . ($lock ? ' FOR UPDATE' : ''), [strtoupper(trim($code))]);
        if (!$r) return null;
        return ['id' => (int) $r['id'], 'code' => $r['code'], 'type' => $r['type'], 'value' => (float) $r['value'], 'minOrder' => (float) $r['min_order'],
            'maxUses' => $r['max_uses'] === null ? null : (int) $r['max_uses'], 'used' => (int) $r['used_count'], 'firstOrderOnly' => (bool) $r['first_order_only'],
            'start' => $r['starts_at'] ? substr($r['starts_at'], 0, 10) : null, 'end' => $r['ends_at'] ? substr($r['ends_at'], 0, 10) : null, 'active' => (bool) $r['is_active']];
    }

    /** @return array{order:?array,errors:array<string,string>,stock:list<array>} */
    public function create(array $in, ?int $userId = null, ?string $ip = null): array
    {
        $e = [];
        $name = trim((string) ($in['customer'] ?? ''));
        $phone = trim((string) ($in['phone'] ?? ''));
        $email = trim((string) ($in['email'] ?? ''));
        $country = (string) ($in['country'] ?? '');
        $region = trim((string) ($in['region'] ?? ''));
        $delivery = ($in['deliveryType'] ?? 'home') === 'desk' ? 'desk' : 'home';
        $address = trim((string) ($in['address'] ?? ''));
        $notes = trim((string) ($in['notes'] ?? ''));
        if ($name === '' || mb_strlen($name) > 120) $e['customer'] = 'Nom requis';
        if (!preg_match('/^[+\d][\d\s.-]{7,19}$/', $phone)) $e['phone'] = 'Téléphone invalide';
        if ($email !== '' && (!filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($email) > 190)) $e['email'] = 'E-mail invalide';
        if (!in_array($country, ['DZ', 'TN'], true)) $e['country'] = 'Pays invalide';
        if ($region === '' || mb_strlen($region) > 100) $e['region'] = 'Wilaya / gouvernorat requis';
        if ($address === '' || mb_strlen($address) > 500) $e['address'] = 'Adresse requise';
        if (mb_strlen($notes) > 500) $e['notes'] = 'Trop long';
        $lines = array_values(array_filter((array) ($in['lines'] ?? []), 'is_array'));
        if (!$lines || count($lines) > 50) $e['lines'] = 'Panier vide ou trop grand';
        if ($e) return ['order' => null, 'errors' => $e, 'stock' => []];

        $set = $this->settings->all();
        $zones = $this->cols->all('shipping');
        $rates = $this->cols->all('shippingRates', true);
        $this->db->beginTransaction();
        try {
            $ids = array_values(array_unique(array_map(fn ($l) => (int) ($l['productId'] ?? 0), $lines)));
            $ph = implode(',', array_fill(0, count($ids), '?'));
            $prods = [];
            foreach ($this->db->fetchAllAssociative("SELECT p.*, b.name AS brand_name FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.id IN ($ph) FOR UPDATE", $ids) as $p) $prods[(int) $p['id']] = $p;

            $items = [];
            $need = [];
            foreach ($lines as $l) {
                $pid = (int) ($l['productId'] ?? 0);
                $qty = (int) ($l['qty'] ?? 0);
                $p = $prods[$pid] ?? null;
                if (!$p || !$p['is_active'] || $qty < 1 || $qty > 50) throw new \DomainException('Produit indisponible ou quantité invalide');
                $size = isset($l['size']) && $l['size'] !== '' ? (string) $l['size'] : null;
                $shade = isset($l['shade']) && $l['shade'] !== '' ? (string) $l['shade'] : null;
                $price = (float) $p['price'];
                $sizes = $this->db->fetchAllAssociative('SELECT label, price FROM product_sizes WHERE product_id = ?', [$pid]);
                if ($sizes) {
                    $hit = null;
                    foreach ($sizes as $s) if ($s['label'] === $size) $hit = $s;
                    if (!$hit) { $hit = $sizes[0]; $size = $hit['label']; }
                    $price = (float) $hit['price'];
                } else { $size = null; }
                if ($shade !== null && !$this->db->fetchOne('SELECT id FROM product_shades WHERE product_id = ? AND name = ?', [$pid, $shade])) $shade = null;
                $need[$pid] = ($need[$pid] ?? 0) + $qty;
                $items[] = ['pid' => $pid, 'name' => $p['name'], 'brand' => $p['brand_name'], 'shade' => $shade, 'size' => $size, 'price' => $price, 'qty' => $qty];
            }
            foreach ($need as $pid => $q) if ((int) $prods[$pid]['stock'] < $q) throw new \DomainException($prods[$pid]['name'] . ' : stock insuffisant (' . (int) $prods[$pid]['stock'] . ' restant)');

            $subtotal = Pricing::round(array_sum(array_map(fn ($i) => $i['price'] * $i['qty'], $items)));
            $discount = 0.0;
            $promoCode = null;
            $promo = null;
            if (!empty($in['promo'])) {
                $promo = $this->promoByCode((string) $in['promo'], true);
                $prev = (int) $this->db->fetchOne("SELECT COUNT(*) FROM orders WHERE status NOT IN ('cancelled','returned') AND (phone = ? OR (? IS NOT NULL AND user_id = ?))", [$phone, $userId, $userId]) > 0;
                $r = Pricing::evalPromo($promo, $subtotal, $prev);
                if ($r['ok']) { $discount = $r['discount']; $promoCode = $promo['code']; }
            }
            $ship = Pricing::shippingRate($rates, $zones, $set, $country, $region, $delivery, $subtotal - $discount);
            if (!$ship['known'] && array_filter($rates, fn ($r) => $r['country'] === $country)) throw new \DomainException('Livraison indisponible pour cette wilaya');
            $total = Pricing::round($subtotal - $discount + $ship['fee']);
            $now = self::utc()->format('Y-m-d H:i:s');

            $sampleName = null;
            $sampleId = isset($in['sampleId']) ? (int) $in['sampleId'] : 0;
            if ($sampleId) {
                $s = $this->db->fetchAssociative('SELECT * FROM samples WHERE id = ? AND is_active = 1 AND stock > 0 FOR UPDATE', [$sampleId]);
                if ($s) { $sampleName = $s['name']; $this->db->executeStatement('UPDATE samples SET stock = stock - 1 WHERE id = ?', [$sampleId]); } else { $sampleId = 0; }
            }

            $token = bin2hex(random_bytes(16));
            $this->db->insert('orders', [
                'order_number' => 'T' . substr($token, 0, 15), 'user_id' => $userId, 'session_key' => isset($in['sessionKey']) ? substr((string) $in['sessionKey'], 0, 64) : null,
                'customer_name' => $name, 'phone' => $phone, 'email' => $email ?: null, 'country' => $country, 'region' => $region, 'delivery_type' => $delivery, 'address' => $address, 'notes' => $notes ?: null,
                'subtotal' => $subtotal, 'discount' => $discount, 'shipping_fee' => $ship['fee'], 'tax' => Pricing::vat($total, (float) $set['vatRate']), 'total' => $total,
                'currency' => $set['currency'], 'promo_code' => $promoCode, 'sample_id' => $sampleId ?: null, 'sample_name' => $sampleName, 'public_token' => $token,
                'payment_method' => 'cod', 'payment_status' => 'unpaid', 'status' => 'pending', 'ip_address' => $ip, 'created_at' => $now, 'updated_at' => $now,
            ]);
            $id = (int) $this->db->lastInsertId();
            $this->db->update('orders', ['order_number' => $set['orderPrefix'] . (1000 + $id)], ['id' => $id]);
            foreach ($items as $i) {
                $this->db->insert('order_items', ['order_id' => $id, 'product_id' => $i['pid'], 'product_name' => $i['name'], 'brand_name' => $i['brand'], 'shade' => $i['shade'], 'size' => $i['size'],
                    'unit_price' => $i['price'], 'qty' => $i['qty'], 'line_total' => Pricing::round($i['price'] * $i['qty'])]);
            }
            foreach ($need as $pid => $q) $this->db->executeStatement('UPDATE products SET stock = stock - ?, sold_count = sold_count + ? WHERE id = ?', [$q, $q, $pid]);
            if ($promoCode) $this->db->executeStatement('UPDATE promo_codes SET used_count = used_count + 1 WHERE id = ?', [$promo['id']]);
            $this->db->insert('order_status_history', ['order_id' => $id, 'status' => 'pending', 'note' => 'Commande reçue', 'changed_by' => null, 'created_at' => $now]);
            $this->db->commit();
        } catch (\DomainException $d) {
            $this->db->rollBack();
            return ['order' => null, 'errors' => ['stock' => $d->getMessage()], 'stock' => []];
        } catch (\Throwable $t) {
            $this->db->rollBack();
            throw $t;
        }
        $stock = [];
        foreach (array_keys($need) as $pid) $stock[] = ['id' => $pid, 'stock' => (int) $this->db->fetchOne('SELECT stock FROM products WHERE id = ?', [$pid]), 'sold' => (int) $this->db->fetchOne('SELECT sold_count FROM products WHERE id = ?', [$pid])];
        return ['order' => $this->find($id, true), 'errors' => [], 'stock' => $stock];
    }

    /** @return array{order:?array,stock:list<array>,error:?string} */
    public function setStatus(int $id, string $status, ?string $note, int $byUserId): array
    {
        if (!in_array($status, self::STATUSES, true)) return ['order' => null, 'stock' => [], 'error' => 'Statut invalide'];
        $this->db->beginTransaction();
        try {
            $o = $this->db->fetchAssociative('SELECT * FROM orders WHERE id = ? FOR UPDATE', [$id]);
            if (!$o) { $this->db->rollBack(); return ['order' => null, 'stock' => [], 'error' => 'Commande introuvable']; }
            $stock = [];
            if ($o['status'] !== $status) {
                $wasOut = in_array($o['status'], ['cancelled', 'returned'], true);
                $goesOut = in_array($status, ['cancelled', 'returned'], true);
                if ($wasOut !== $goesOut) {
                    $sign = $goesOut ? 1 : -1;
                    foreach ($this->db->fetchAllAssociative('SELECT product_id, qty FROM order_items WHERE order_id = ? AND product_id IS NOT NULL', [$id]) as $i) {
                        $this->db->executeStatement('UPDATE products SET stock = GREATEST(0, stock + ?), sold_count = GREATEST(0, sold_count - ?) WHERE id = ?', [$sign * $i['qty'], $sign * $i['qty'], $i['product_id']]);
                        $stock[] = (int) $i['product_id'];
                    }
                }
                $paid = $status === 'delivered' ? 'paid' : ($status === 'returned' ? 'unpaid' : $o['payment_status']);
                $now = self::utc()->format('Y-m-d H:i:s');
                $this->db->update('orders', ['status' => $status, 'payment_status' => $paid, 'updated_at' => $now], ['id' => $id]);
                $this->db->insert('order_status_history', ['order_id' => $id, 'status' => $status, 'note' => $note, 'changed_by' => $byUserId, 'created_at' => $now]);
            }
            $this->db->commit();
        } catch (\Throwable $t) { $this->db->rollBack(); throw $t; }
        $rows = [];
        foreach (array_unique($stock) as $pid) $rows[] = ['id' => $pid, 'stock' => (int) $this->db->fetchOne('SELECT stock FROM products WHERE id = ?', [$pid]), 'sold' => (int) $this->db->fetchOne('SELECT sold_count FROM products WHERE id = ?', [$pid])];
        return ['order' => $this->find($id), 'stock' => $rows, 'error' => null];
    }

    public function setPaid(int $id, bool $paid): ?array
    {
        $this->db->update('orders', ['payment_status' => $paid ? 'paid' : 'unpaid'], ['id' => $id]);
        return $this->find($id);
    }

    /** @return array{order:?array,errors:array<string,string>} */
    public function update(int $id, array $in): array
    {
        $e = [];
        $c = [];
        foreach (['customer' => ['customer_name', 120], 'phone' => ['phone', 20], 'address' => ['address', 500], 'region' => ['region', 100]] as $k => [$col, $max]) {
            if (!array_key_exists($k, $in)) continue;
            $v = trim((string) $in[$k]);
            if ($v === '' || mb_strlen($v) > $max) $e[$k] = 'Valeur invalide'; else $c[$col] = $v;
        }
        if (array_key_exists('country', $in)) { if (in_array($in['country'], ['DZ', 'TN'], true)) $c['country'] = $in['country']; else $e['country'] = 'Pays invalide'; }
        if (array_key_exists('email', $in)) { $v = trim((string) $in['email']); if ($v !== '' && !filter_var($v, FILTER_VALIDATE_EMAIL)) $e['email'] = 'E-mail invalide'; else $c['email'] = $v ?: null; }
        if (array_key_exists('notes', $in)) { $v = trim((string) $in['notes']); if (mb_strlen($v) > 500) $e['notes'] = 'Trop long'; else $c['notes'] = $v ?: null; }
        if (isset($c['phone']) && !preg_match('/^[+\d][\d\s.-]{7,19}$/', $c['phone'])) $e['phone'] = 'Téléphone invalide';
        if ($e) return ['order' => null, 'errors' => $e];
        if (!$this->db->fetchOne('SELECT id FROM orders WHERE id = ?', [$id])) return ['order' => null, 'errors' => ['_' => 'Commande introuvable']];
        if ($c) $this->db->update('orders', $c, ['id' => $id]);
        return ['order' => $this->find($id), 'errors' => []];
    }

    public function delete(int $id): void
    {
        $this->db->delete('orders', ['id' => $id]);
    }
}
