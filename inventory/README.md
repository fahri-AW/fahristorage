# Inventory Management System

Modul inventory terpisah dari aplikasi DriveSpace yang sudah ada di root repository.

## Stack
- React + Vite + TypeScript
- Tailwind CSS
- Node.js + Express API
- PostgreSQL + Prisma
- Zod validation

## Fitur pada fondasi awal
- Dashboard inventori responsif dengan KPI, grafik, peringatan, dan transaksi terakhir.
- Master produk, kategori, gudang, supplier.
- Pencatatan barang masuk dan keluar dengan transaksi database dan pencegahan stok minus.
- RBAC: SUPER_ADMIN, WAREHOUSE_MANAGER, WAREHOUSE_STAFF, AUDITOR.
- Audit log immutable melalui API aplikasi.
- Soft delete master data.
- Model batch dan tanggal kedaluwarsa.
- Seed data demo.

## Menjalankan
1. Salin `.env.example` menjadi `.env`.
2. Jalankan PostgreSQL.
3. `npm install`
4. `npm run db:generate`
5. `npm run db:migrate`
6. `npm run db:seed`
7. `npm run dev`

Frontend tersedia di http://localhost:5173 dan API di http://localhost:4000.

> Ini merupakan fondasi MVP yang siap dikembangkan. Integrasi barcode kamera, import/export Excel/PDF, workflow approval PO/transfer/opname lengkap, email reset password, serta deployment production memerlukan konfigurasi provider dan pengujian lanjutan. Jangan gunakan data demo sebagai data bisnis riil.
