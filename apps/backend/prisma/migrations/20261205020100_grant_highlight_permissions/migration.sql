-- Data migration (bukan perubahan schema). Modul HIGHLIGHT baru ditambahkan setelah
-- migration 20261004080100_seed_role_permission_matrix dijalankan, jadi role Teknisi & View
-- di environment yang sudah ada BELUM punya baris role_permissions untuk modul ini —
-- seed.ts sendiri sudah mencakup HIGHLIGHT di OPERATIONAL_MODULES/VIEW_ROLE_MODULES, tapi
-- seed.ts hanya jalan manual (bukan bagian dari `prisma migrate deploy` di CMD Dockerfile),
-- jadi perbaikan ini dibuat sebagai migration supaya otomatis ikut jalan saat deploy.
-- Idempotent: ON CONFLICT DO NOTHING, aman dijalankan berulang / di environment baru
-- (di mana seed.ts yang akan membuat baris ini duluan, lalu migration ini no-op).
-- Pola identik dengan 20261103110000_grant_teknisi_work_order.

-- Teknisi: full CRUD (gating ini HANYA untuk entry Highlight MANUAL — lihat catatan
-- enum PermissionModule.HIGHLIGHT di schema.prisma; highlight CM/PM/WO yang sudah ada tetap
-- ikut permission modul asalnya masing-masing).
INSERT INTO "role_permissions" (id, role_id, module, can_view, can_create, can_edit, can_delete, created_at, updated_at)
SELECT gen_random_uuid(), r.id, 'HIGHLIGHT'::"PermissionModule", true, true, true, true, now(), now()
FROM "roles" r
WHERE r.name = 'Teknisi'
ON CONFLICT (role_id, module) DO NOTHING;

-- View: read-only, konsisten dengan modul lain yang sudah bisa dilihat role ini.
INSERT INTO "role_permissions" (id, role_id, module, can_view, can_create, can_edit, can_delete, created_at, updated_at)
SELECT gen_random_uuid(), r.id, 'HIGHLIGHT'::"PermissionModule", true, false, false, false, now(), now()
FROM "roles" r
WHERE r.name = 'View'
ON CONFLICT (role_id, module) DO NOTHING;
