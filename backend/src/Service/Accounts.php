<?php

namespace App\Service;

use Doctrine\DBAL\Connection;

/** Comptes : clients (role = customer) et équipe du back-office (superadmin / admin / manager). Mots de passe hachés (bcrypt). */
final class Accounts
{
    public const ADMIN_ROLES = ['superadmin', 'admin', 'manager'];

    public function __construct(private Connection $db) {}

    public static function passwordError(string $pw): ?string
    {
        if (strlen($pw) < 8) return '8 caractères minimum';
        if (strlen($pw) > 200) return 'Mot de passe trop long';
        if (!preg_match('/[A-Za-z]/', $pw) || !preg_match('/\d/', $pw)) return 'Mélangez lettres et chiffres';
        return null;
    }

    public static function hash(string $pw): string
    {
        return password_hash($pw, PASSWORD_DEFAULT);
    }

    private static function now(): string
    {
        return (new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d H:i:s');
    }

    public function byId(int $id): ?array
    {
        return $this->db->fetchAssociative('SELECT * FROM users WHERE id = ?', [$id]) ?: null;
    }

    public function byEmail(string $email): ?array
    {
        return $this->db->fetchAssociative('SELECT * FROM users WHERE email = ?', [mb_strtolower(trim($email))]) ?: null;
    }

    /** Vérifie un mot de passe en temps constant (même si le compte n'existe pas) et re-hache si besoin. */
    public function verify(?array $user, string $password): bool
    {
        $hash = $user['password_hash'] ?? '$2y$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv';
        $ok = password_verify($password, $hash);
        if ($ok && $user && password_needs_rehash($user['password_hash'], PASSWORD_DEFAULT)) {
            $this->db->update('users', ['password_hash' => self::hash($password)], ['id' => $user['id']]);
        }
        return $ok && $user !== null;
    }

    public function touchLogin(int $id): void
    {
        $this->db->update('users', ['last_login_at' => self::now()], ['id' => $id]);
    }

    public function customerOut(array $u): array
    {
        return ['id' => (int) $u['id'], 'name' => $u['name'], 'email' => $u['email'], 'phone' => $u['phone'] ?? null];
    }

    public function adminOut(array $u): array
    {
        return ['id' => (int) $u['id'], 'name' => $u['name'], 'email' => $u['email'], 'phone' => $u['phone'], 'role' => $u['role'], 'active' => (bool) $u['is_active'],
            'twoFactor' => (bool) ($u['totp_enabled'] ?? 0), 'createdAt' => Collections::iso($u['created_at']), 'lastLoginAt' => Collections::iso($u['last_login_at'])];
    }

    /** @return array{user:?array,errors:array<string,string>} */
    public function registerCustomer(array $in): array
    {
        $e = [];
        $name = trim((string) ($in['name'] ?? ''));
        $email = mb_strtolower(trim((string) ($in['email'] ?? '')));
        $phone = trim((string) ($in['phone'] ?? ''));
        $pw = (string) ($in['password'] ?? '');
        if ($name === '' || mb_strlen($name) > 150) $e['name'] = 'Nom requis';
        if (!filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($email) > 190) $e['email'] = 'E-mail invalide';
        elseif ($this->byEmail($email)) $e['email'] = 'Un compte existe déjà avec cet e-mail';
        if ($phone !== '' && !preg_match('/^[+\d][\d\s.-]{7,19}$/', $phone)) $e['phone'] = 'Téléphone invalide';
        if ($err = self::passwordError($pw)) $e['password'] = $err;
        if ($e) return ['user' => null, 'errors' => $e];
        $this->db->insert('users', ['name' => $name, 'email' => $email, 'password_hash' => self::hash($pw), 'phone' => $phone ?: null, 'role' => 'customer',
            'preferred_lang' => 'fr', 'newsletter_opt_in' => 0, 'is_active' => 1, 'created_at' => self::now(), 'updated_at' => self::now()]);
        return ['user' => $this->byId((int) $this->db->lastInsertId()), 'errors' => []];
    }

    /** @return array{user:?array,errors:array<string,string>} */
    public function updateProfile(int $id, array $in): array
    {
        $e = [];
        $c = [];
        if (array_key_exists('name', $in)) { $v = trim((string) $in['name']); if ($v === '' || mb_strlen($v) > 150) $e['name'] = 'Nom requis'; else $c['name'] = $v; }
        if (array_key_exists('email', $in)) {
            $v = mb_strtolower(trim((string) $in['email']));
            if (!filter_var($v, FILTER_VALIDATE_EMAIL)) $e['email'] = 'E-mail invalide';
            elseif ($this->db->fetchOne('SELECT COUNT(*) FROM users WHERE email = ? AND id <> ?', [$v, $id]) > 0) $e['email'] = 'E-mail déjà utilisé';
            else $c['email'] = $v;
        }
        if (array_key_exists('phone', $in)) { $v = trim((string) $in['phone']); if ($v !== '' && !preg_match('/^[+\d][\d\s.-]{7,19}$/', $v)) $e['phone'] = 'Téléphone invalide'; else $c['phone'] = $v ?: null; }
        if ($e) return ['user' => null, 'errors' => $e];
        if ($c) $this->db->update('users', $c, ['id' => $id]);
        return ['user' => $this->byId($id), 'errors' => []];
    }

    /** @return array<string,string> */
    public function changePassword(int $id, string $current, string $next): array
    {
        $u = $this->byId($id);
        if (!$u || !password_verify($current, $u['password_hash'])) return ['current' => 'Mot de passe actuel incorrect'];
        if ($err = self::passwordError($next)) return ['next' => $err];
        $this->db->update('users', ['password_hash' => self::hash($next)], ['id' => $id]);
        return [];
    }

    // ---------- Équipe back-office ----------
    public function adminList(): array
    {
        return array_map(fn ($u) => $this->adminOut($u), $this->db->fetchAllAssociative("SELECT * FROM users WHERE role IN ('superadmin','admin','manager') ORDER BY id"));
    }

    /** @return array{user:?array,errors:array<string,string>} */
    public function saveAdmin(array $in, ?int $id, int $actorId): array
    {
        $e = [];
        $name = trim((string) ($in['name'] ?? ''));
        $email = mb_strtolower(trim((string) ($in['email'] ?? '')));
        $role = (string) ($in['role'] ?? 'manager');
        $active = !empty($in['active']);
        $pw = (string) ($in['password'] ?? '');
        $existing = $id ? $this->byId($id) : null;
        if ($id && (!$existing || !in_array($existing['role'], self::ADMIN_ROLES, true))) return ['user' => null, 'errors' => ['_' => 'Utilisateur introuvable']];
        if ($name === '' || mb_strlen($name) > 150) $e['name'] = 'Nom requis';
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $e['email'] = 'E-mail invalide';
        elseif ($this->db->fetchOne('SELECT COUNT(*) FROM users WHERE email = ? AND id <> ?', [$email, $id ?? 0]) > 0) $e['email'] = 'E-mail déjà utilisé';
        if (!in_array($role, self::ADMIN_ROLES, true)) $e['role'] = 'Rôle invalide';
        if (!$id && ($err = AdminSecurity::staffPasswordError($pw, $email))) $e['password'] = $err;
        if ($id && $pw !== '' && ($err = AdminSecurity::staffPasswordError($pw, $email, $existing['password_hash'] ?? null))) $e['password'] = $err;
        if ($existing && !$e) {
            $supers = (int) $this->db->fetchOne("SELECT COUNT(*) FROM users WHERE role = 'superadmin' AND is_active = 1");
            if ($existing['role'] === 'superadmin' && ($role !== 'superadmin' || !$active) && $supers <= 1) $e['role'] = 'Il doit rester au moins un super administrateur actif';
            if ($id === $actorId && (!$active || $role !== $existing['role'])) $e['role'] = 'Vous ne pouvez pas modifier votre propre rôle ni désactiver votre compte';
        }
        if ($e) return ['user' => null, 'errors' => $e];
        $c = ['name' => $name, 'email' => $email, 'phone' => trim((string) ($in['phone'] ?? '')) ?: null, 'role' => $role, 'is_active' => $active ? 1 : 0, 'updated_at' => self::now()];
        if ($existing) { $c['failed_logins'] = 0; $c['locked_until'] = null; } // le superadmin peut débloquer un compte
        if ($pw !== '') $c['password_hash'] = self::hash($pw);
        if ($id) { $this->db->update('users', $c, ['id' => $id]); }
        else { $c['password_hash'] = self::hash($pw); $c['created_at'] = self::now(); $this->db->insert('users', $c); $id = (int) $this->db->lastInsertId(); }
        return ['user' => $this->adminOut($this->byId($id)), 'errors' => []];
    }

    public function deleteAdmin(int $id, int $actorId): ?string
    {
        $u = $this->byId($id);
        if (!$u || !in_array($u['role'], self::ADMIN_ROLES, true)) return 'Utilisateur introuvable';
        if ($id === $actorId) return 'Vous ne pouvez pas supprimer votre propre compte';
        if ($u['role'] === 'superadmin' && (int) $this->db->fetchOne("SELECT COUNT(*) FROM users WHERE role = 'superadmin' AND is_active = 1") <= 1) return 'Impossible de supprimer le dernier super administrateur';
        $this->db->delete('users', ['id' => $id]);
        return null;
    }

    public function customerIdOfOrder(int $orderId): ?int
    {
        $v = $this->db->fetchOne('SELECT user_id FROM orders WHERE id = ?', [$orderId]);
        return $v === false || $v === null ? null : (int) $v;
    }
}
