# Sales OS · Data dictionary dan aturan kerja

Gunakan `snake_case` untuk header. ID disimpan sebagai teks dan tetap sama saat data diperbarui. Isi timestamp dengan format ISO 8601 dan offset `+07:00` untuk pencatatan lokal, tanggal tanpa jam dengan `YYYY-MM-DD`, dan nominal IDR dalam angka bulat. Kosongkan data opsional yang belum tersedia. Pakai `unknown` untuk status yang memang punya pilihan itu.

## Fungsi tiap tab

| Tab | Satu baris mewakili | Kolom kunci dan cara pakai |
| --- | --- | --- |
| `MASTER_LEADS` | Satu prospek | `lead_id` unik dan stabil. `source_id` merujuk ke `SOURCE_REGISTRY`. Kontak dipisah menjadi `contact_channel` dan `contact_value`. `consent_at` dan `consent_evidence` merekam dasar follow-up. `lead_score` 0–100 bisa kosong sampai dinilai, dengan alasan di `score_reason`. |
| `RAW_IMPORT` | Satu baris dari suatu batch | `batch_id`, `source_file_id`, `row_number`, dan `source_record_id` merekam asal. `validation_status` berisi `pending`, `accepted`, `duplicate`, atau `invalid`. Isi `lead_id` untuk baris yang berhasil dipetakan, dan `issue` jika ada masalah. |
| `CONTACT_LOG` | Satu interaksi | `contact_id` unik, `lead_id`, waktu, kanal, arah, outcome, dan catatan ringkas. |
| `FOLLOW_UP` | Satu tugas | `task_id` unik, `lead_id`, dan `due_at`. `status` berisi `open`, `done`, atau `canceled`. |
| `PIPELINE` | Satu perpindahan tahap | `event_id` unik, `lead_id`, `from_stage`, `to_stage`, `changed_at`, dan alasan. Tahap aktif ditentukan dari peristiwa terakhir. |
| `SPK_TRACKER` | Satu SPK | `spk_id` unik, `lead_id`, `spk_date`, `spk_status`, status dan tanggal keputusan leasing, tanggal batal, serta tanggal serah terima aktual. |
| `PRODUCT_CATALOG` | Satu model atau varian | `product_id` unik. Baris awal berisi referensi level model. Isi varian, cabang, harga OTR, promo, dan masa berlaku setelah terkonfirmasi. |
| `LEASING` | Satu skema pembiayaan | `scheme_id`, penyedia, model, cabang, DP, tenor bulan, cicilan, sumber, dan masa berlaku. |
| `CAMPAIGNS` | Satu kampanye | `campaign_id`, channel, periode, belanja IDR, dan `source_id` untuk atribusi. |
| `SOURCE_REGISTRY` | Satu sumber | `source_id` unik, URL jika ada, tujuan penggunaan, status review, dan batas akses. |
| `ENGINE_LOGS` | Satu eksekusi proses | `run_id`, `batch_id`, waktu, status, hitungan baris diterima, lolos, duplikat, invalid, dan ringkasan error tanpa data pribadi. |
| `SETTINGS` | Satu pengaturan | `setting_key` unik, `setting_value`, dan penjelasan. Simpan token dan secret di konfigurasi rahasia proyek. |

`primary_areas` dan `secondary_areas` menyimpan nama wilayah yang dipisahkan koma di `setting_value`. Pengaturan Sales OS menerima satu area per baris, menghapus duplikat dalam daftar, dan menolak wilayah yang sama di kedua daftar. `getSalesAreas()` mengembalikan daftar `primary` dan `secondary` untuk filter scraping. Daftar kosong berarti belum ada cakupan wilayah.

## Aturan intake dan CRM

1. Catat file asal dan nomor baris di staging. Gunakan pasangan `source_id` + `source_record_id` untuk menemukan record yang pernah diproses. Untuk sumber tanpa ID stabil, gunakan `source_file_id` + `row_number` saat mengulang file yang sama. Periksa duplikat lintas file secara manual melalui kontak sah yang sudah dinormalisasi. Pisahkan kontak bersama milik kantor/keluarga untuk review. Gabungkan hanya jika identitasnya jelas.
2. Buat `lead_id` sekali untuk lead baru. Intake manual bisa memakai format `LEAD-000001`. Impor aplikasi memakai `LEAD-` diikuti kode stabil dari identitas sumber. Baris duplikat merujuk `lead_id` yang sudah ada. Baris invalid ditahan di staging dengan alasan.
3. Gunakan `consent_status` `unknown`, `granted`, `declined`, atau `opt_out`. Buat tugas outreach hanya saat status `granted` dan ada bukti izin untuk kanal tersebut. Saat izin ditarik, ubah ke `opt_out` dan batalkan tugas outreach terbuka. Dalam kasus duplikat atau bukti bertentangan, tahan outreach sampai statusnya jelas.
4. `first_car_buyer` memakai `yes`, `no`, `unknown`. `payment_method` memakai `cash`, `credit`, `unknown`. Simpan budget sukarela jika perlu untuk konsultasi. Gunakan kanal resmi dealer/leasing untuk dokumen kredit.
5. Catat tahap baru sebagai event di `PIPELINE`. Tahap kerja mengikuti urutan di `progress.md`. Simpan status SPK dan keputusan leasing di `SPK_TRACKER`. Isi `delivered_at` saat unit betul-betul diserahterimakan.

## Hitung KPI bulanan

Gunakan bulan kalender `Asia/Jakarta`. Hitung SPK dari `spk_id` unik dengan tanggal tanda tangan dalam periode. Laporkan SPK dibatalkan terpisah melalui `canceled_at`. Hitung approval dari keputusan berstatus `approved` pada tanggal keputusan di periode yang dipilih. Hitung delivery dari `spk_id` unik dengan `delivered_at` dalam periode. Untuk approval rate, gunakan approval dibagi semua pengajuan yang sudah diputus pada periode, dengan kasus pending ditampilkan terpisah. Samakan definisi KPI dengan cabang sebelum dipakai untuk laporan resmi.

## Impor JSON inbound dari aplikasi

- Gunakan sumber `INBOUND` yang sudah ada di `SOURCE_REGISTRY`. Payload berisi `source_file_id` yang stabil dan `rows` dengan 1–100 objek. Ukuran file maksimal 128 KB. `lead_name` wajib. `source_record_id` dan `area` opsional. Nomor baris dihitung dari 1 berdasarkan posisi di `rows`.
- Aplikasi mencatat status dan alasan per baris di `RAW_IMPORT`. Baris valid baru ditambahkan ke `MASTER_LEADS` dengan `consent_status` bernilai `unknown`. `ENGINE_LOGS` menyimpan hitungan batch tanpa nama lead.
- Pakai ID file yang sama untuk mengulang batch dengan hasil normalisasi yang sama. Isi berbeda dengan ID file yang sama ditolak. Pakai ID file baru untuk versi yang dikoreksi. ID record yang stabil akan dicocokkan lintas file. Untuk baris tanpa ID record, pencocokan otomatis berlaku pada file dan posisi baris yang sama.
- Journal impor disimpan sebagai developer metadata di workbook. Pertahankan metadata dan `RAW_IMPORT` bersama agar replay bisa mengembalikan laporan asli.

## Aturan uji intent dan scoring

- `buying_intent` memakai `high`, `medium`, `low`, atau `unknown`. Pilihan manual didahulukan. Catatan dipetakan ke label sinyal, dan label tersebut yang dikirim ke OpenRouter untuk uji klasifikasi.
- Bobot intent, budget, timeline, respons, produk, dan area masing-masing 30, 20, 20, 15, 10, dan 5. Bukti kuat mendapat bobot penuh, sebagian mendapat setengah bobot, dan faktor yang diketahui tidak cocok mendapat nol. Faktor `unknown` mendapat nol poin dan tidak dihitung ke cakupan.
- Skor dibulatkan ke integer. Bila cakupan bukti di bawah 60%, band prioritas belum diberikan. Bila semua faktor `unknown`, skor juga belum diberikan.
- Hasil penilaian tampil bersama sumber dan rincian poin. Saat disimpan dari detail lead, CRM mencatat `buying_intent`, `lead_score`, dan `score_reason` berisi faktor serta cakupan bukti.

## Transaksi CRM

- Follow-up dan kontak outbound memerlukan kanal dengan status `granted` dan bukti izin. Perubahan izin dicatat di `CONTACT_LOG`. Opt-out dan penarikan izin membatalkan tugas terbuka dalam transaksi yang sama.
- SPK baru dicatat dari tahap `Negotiation`. `leasing_status` dimulai sebagai `pending` untuk kredit atau `not_required` untuk tunai. Keputusan kredit dan delivery dicatat bersama perpindahan tahap yang sesuai. Pembatalan dicatat terpisah dari tanggal tanda tangan.
- CRM menyimpan satu jurnal metadata per aksi agar pengiriman ulang dengan `requestId` yang sama bisa terkonfirmasi tanpa menggandakan catatan. Pertahankan metadata jurnal bersama baris CRM yang terkait.

## Skenario uji manual

Gunakan satu batch dummy berisi lead inbound valid, pengulangan baris dengan ID sumber yang sama, dan baris tanpa ID sumber maupun identitas yang cukup. Hasil yang dicari adalah satu lead master, duplikat menunjuk ke lead yang sama, dan baris invalid tertahan. Catat interaksi, satu tugas, dan satu perpindahan tahap dengan `lead_id` tersebut. Simulasikan opt-out dan cek tugas terbuka ditutup. Bersihkan data uji dari file operasional setelah verifikasi.
