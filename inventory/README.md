# Inventory Management System

Modul inventory terpisah dari aplikasi DriveSpace yang sudah ada di root repository.

Stack: React + Vite + TypeScript + Tailwind, Express API, PostgreSQL + Prisma, JWT + RBAC.

Fondasi MVP: dashboard KPI/grafik/peringatan, master produk/kategori/satuan/gudang/supplier, transaksi stok IN/OUT dengan serializable transaction, RBAC empat role, audit log, soft delete, batch dan tanggal kedaluwarsa.

Menjalankan: salin `.env.example` ke `.env`, isi PostgreSQL dan JWT_SECRET, jalankan `npm install`, `npm run db:generate`, `npm run db:migrate`, atur `SEED_ADMIN_EMAIL` dan `SEED_ADMIN_PASSWORD`, jalankan `npm run db:seed`, lalu `npm run dev`. Web di localhost:5173, API di localhost:4000.

Belum termasuk semua workflow PO, retur, transfer, approval opname, kamera barcode, impor/ekspor, cetak dokumen, reset password email, dan deployment produksi. Wajib lakukan pengujian integrasi dan audit keamanan sebelum produksi.
