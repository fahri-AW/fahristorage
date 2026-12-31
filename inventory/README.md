# Stockwise Inventory Management System

Aplikasi inventory terpisah di `inventory/`. Aplikasi lain di root repository tidak diubah.

## Stack
- React 18, Vite, TypeScript, Tailwind CSS, Recharts, Lucide
- Express 4, TypeScript, Zod, Helmet, CORS, rate limiting
- PostgreSQL, Prisma ORM
- JWT dan bcrypt

## Menjalankan lokal
1. Gunakan Node.js 20 LTS dan PostgreSQL 15+.
2. `cd inventory`
3. Salin `.env.example` menjadi `.env`.
4. Isi `DATABASE_URL` dan buat `JWT_SECRET` acak minimal 32 karakter.
5. Isi `SEED_ADMIN_EMAIL` dan `SEED_ADMIN_PASSWORD` dengan kredensial milik Anda. Jangan gunakan password contoh pada production.
6. Jalankan `npm install`.
7. Jalankan `npm run db:generate`.
8. Jalankan `npm run db:migrate -- --name init`.
9. Jalankan `npm run db:seed`.
10. Jalankan `npm run dev`.
11. Frontend: http://localhost:5173. API: http://localhost:4000/api/health.

## Perintah
- `npm run dev`: jalankan API dan frontend.
- `npm run build`: build API dan frontend.
- `npm run typecheck`: pemeriksaan TypeScript.
- `npm run db:generate`: generate Prisma Client.
- `npm run db:migrate -- --name init`: buat migration development.
- `npm run db:seed`: buat akun super admin dan data awal.

## Endpoint yang tersedia
Semua endpoint selain health dan login membutuhkan Bearer JWT.
- `POST /api/auth/login`
- `GET /api/dashboard`
- `GET|POST /api/products`, `DELETE /api/products/:id` (soft delete)
- `GET /api/categories`, `GET /api/units`, `GET /api/warehouses`, `GET /api/suppliers`
- `POST|GET /api/movements` untuk stok masuk/keluar
- `GET /api/reports/stock-card/:productId?from=YYYY-MM-DD&to=YYYY-MM-DD&warehouseId=...`
- `GET /api/reports/low-stock`
- `GET /api/reports/dead-stock?days=90`
- `GET /api/reports/expiring?days=30`
- `GET /api/audit-logs` untuk Super Admin, Manager, Auditor

## Status implementasi yang jujur
Fondasi yang tersedia: autentikasi login, role guard API, master produk create/list/soft-delete, daftar kategori/satuan/gudang/supplier, transaksi IN/OUT, dashboard, stock card, low-stock/dead-stock/expiry report, audit log, responsive dashboard shell, dan seed data.

Belum selesai dan jangan dianggap tersedia: UI CRUD penuh untuk semua master data, manajemen pengguna dan reset password, lupa password/email delivery, purchase order workflow dan partial receiving, surat jalan, transfer antar gudang/in-transit, stock opname dengan approval, retur pembelian/penjualan, batch-aware FIFO, average-cost accounting, barcode camera/label printing, import/export CSV/XLSX/PDF, cetak dokumen, chart historis berbasis API, filter laporan lengkap, multi-tenant, automated tests, observability, backup/restore, serta deployment production.

## Catatan keamanan dan integritas
- Ganti secret dan kredensial seed sebelum deployment.
- Gunakan HTTPS, origin CORS spesifik, database private network, backup terjadwal, dan secret manager.
- Endpoint mutasi memakai validasi Zod dan transaksi serializable. Tetap jalankan concurrency/integration test sebelum produksi.
- Token saat ini disimpan pada localStorage oleh frontend. Untuk deployment berisiko tinggi, pindahkan ke secure HttpOnly SameSite cookie dan tambahkan CSRF strategy.
- Metode valuasi FIFO/average belum diimplementasikan. Angka dashboard saat ini memakai kuantitas x harga beli produk terakhir, bukan valuasi akuntansi FIFO/average.
- Jalankan build, typecheck, migrasi, dan uji API terhadap database staging sebelum digunakan untuk data bisnis.
