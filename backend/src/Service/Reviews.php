<?php

namespace App\Service;

use Doctrine\DBAL\Connection;

/** Avis clients : dépôt par un client connecté, modération par l'équipe, note moyenne recalculée sur les avis approuvés. */
final class Reviews
{
    public function __construct(private Connection $db) {}

    private static function shortName(string $name): string
    {
        $parts = preg_split('/\s+/', trim($name)) ?: [];
        $first = $parts[0] ?? 'Client';
        return count($parts) > 1 ? $first . ' ' . mb_strtoupper(mb_substr(end($parts), 0, 1)) . '.' : $first;
    }

    private function out(array $r, bool $admin = false): array
    {
        $o = ['id' => (int) $r['id'], 'author' => $r['author_name'], 'rating' => (int) $r['rating'], 'title' => $r['title'], 'comment' => (string) $r['comment'],
            'lang' => $r['lang'], 'verified' => (bool) $r['verified'], 'date' => Collections::iso($r['created_at'])];
        if ($admin) { $o['status'] = $r['status']; $o['productId'] = (int) $r['product_id']; $o['productName'] = $r['product_name'] ?? ''; }
        return $o;
    }

    public function summary(int $pid): array
    {
        $dist = array_fill(1, 5, 0);
        foreach ($this->db->fetchAllAssociative("SELECT rating, COUNT(*) n FROM reviews WHERE product_id = ? AND status = 'approved' GROUP BY rating", [$pid]) as $r) $dist[(int) $r['rating']] = (int) $r['n'];
        $count = array_sum($dist);
        $avg = $count ? array_sum(array_map(fn ($k, $v) => $k * $v, array_keys($dist), $dist)) / $count : 0;
        return ['count' => $count, 'average' => round($avg, 1), 'distribution' => $dist];
    }

    public function listApproved(int $pid): array
    {
        return array_map(fn ($r) => $this->out($r), $this->db->fetchAllAssociative(
            "SELECT * FROM reviews WHERE product_id = ? AND status = 'approved' ORDER BY created_at DESC, id DESC LIMIT 100", [$pid]));
    }

    /** @return array{review:?array,errors:array<string,string>} */
    public function create(int $pid, array $user, array $in): array
    {
        $e = [];
        if (!$this->db->fetchOne('SELECT id FROM products WHERE id = ? AND is_active = 1', [$pid])) return ['review' => null, 'errors' => ['_' => 'Produit introuvable']];
        $rating = $in['rating'] ?? null;
        if (!is_numeric($rating) || (int) $rating != $rating || $rating < 1 || $rating > 5) $e['rating'] = 'Note de 1 à 5 requise';
        $comment = trim((string) ($in['comment'] ?? ''));
        if (mb_strlen($comment) < 10) $e['comment'] = 'Votre avis doit contenir au moins 10 caractères';
        elseif (mb_strlen($comment) > 1500) $e['comment'] = 'Avis trop long (1500 caractères max)';
        $title = trim((string) ($in['title'] ?? ''));
        if (mb_strlen($title) > 120) $e['title'] = 'Titre trop long';
        if ($this->db->fetchOne('SELECT COUNT(*) FROM reviews WHERE product_id = ? AND user_id = ?', [$pid, $user['id']]) > 0) $e['_'] = 'Vous avez déjà donné votre avis sur ce produit';
        if ($e) return ['review' => null, 'errors' => $e];
        $verified = (int) $this->db->fetchOne(
            "SELECT COUNT(*) FROM orders o JOIN order_items i ON i.order_id = o.id WHERE i.product_id = ? AND o.status = 'delivered' AND (o.user_id = ? OR o.email = ?)",
            [$pid, $user['id'], $user['email']]) > 0 ? 1 : 0;
        $l = $in['lang'] ?? 'fr';
        $lang = in_array($l, ['fr', 'en', 'ar'], true) ? $l : 'fr';
        $this->db->insert('reviews', ['product_id' => $pid, 'user_id' => $user['id'], 'author_name' => self::shortName((string) $user['name']), 'rating' => (int) $rating,
            'title' => $title ?: null, 'comment' => $comment, 'lang' => $lang, 'verified' => $verified, 'status' => 'pending',
            'created_at' => (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d H:i:s')]);
        $id = (int) $this->db->lastInsertId();
        return ['review' => $this->out($this->db->fetchAssociative('SELECT * FROM reviews WHERE id = ?', [$id])), 'errors' => []];
    }

    public function adminList(?string $status): array
    {
        $w = $status && in_array($status, ['pending', 'approved', 'rejected'], true) ? 'WHERE r.status = ' . $this->db->quote($status) : '';
        return array_map(fn ($r) => $this->out($r, true), $this->db->fetchAllAssociative(
            "SELECT r.*, p.name AS product_name FROM reviews r JOIN products p ON p.id = r.product_id $w ORDER BY (r.status = 'pending') DESC, r.created_at DESC LIMIT 500"));
    }

    public function setStatus(int $id, string $status): ?array
    {
        if (!in_array($status, ['pending', 'approved', 'rejected'], true)) return null;
        $r = $this->db->fetchAssociative('SELECT * FROM reviews WHERE id = ?', [$id]);
        if (!$r) return null;
        $this->db->update('reviews', ['status' => $status], ['id' => $id]);
        $this->recompute((int) $r['product_id']);
        return $this->out($this->db->fetchAssociative('SELECT r.*, p.name AS product_name FROM reviews r JOIN products p ON p.id = r.product_id WHERE r.id = ?', [$id]), true);
    }

    public function delete(int $id): bool
    {
        $r = $this->db->fetchAssociative('SELECT product_id FROM reviews WHERE id = ?', [$id]);
        if (!$r) return false;
        $this->db->delete('reviews', ['id' => $id]);
        $this->recompute((int) $r['product_id']);
        return true;
    }

    public function recompute(int $pid): void
    {
        $s = $this->summary($pid);
        $this->db->update('products', ['rating_avg' => $s['average'], 'reviews_count' => $s['count']], ['id' => $pid]);
    }
}
