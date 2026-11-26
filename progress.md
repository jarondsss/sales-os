# Sales OS

**v0.1.0 · Fase 9 selesai · 25 November 2026 (WIB)**

Sales OS adalah alat kerja pribadi Juan untuk mengelola prospek pembeli mobil pertama, terutama pembelian kredit. Target kerja awal **4 SPK per bulan** atau sekitar 1 per minggu. SPK (Surat Pemesanan Kendaraan), approval leasing, dan serah terima unit dicatat sebagai metrik terpisah.

## Status sekarang

- [x] Rangkuman rencana, keputusan, dan daftar kebutuhan tersedia di `progress.md`.
- [x] Folder Drive `sales-os` dan 23 subfolder sudah tersedia di akun `anjurondali@gmail.com`. [Folder Sales OS](https://drive.google.com/drive/folders/1uhzFCI0t2wUaV-tA0vPopJhkxK8RDRKb)
- [x] Master Database dibuat sebagai Google Sheets di `01-Database`. Terverifikasi 12 tab, zona waktu Asia/Jakarta, referensi empat model awal, serta target 4 SPK per bulan. [Sales Master Database](https://docs.google.com/spreadsheets/d/1d-Fs_lAw8Q0dVfvLL8wuGaG7z9G_BkSFhLJOpmEGUyo/edit)
- [x] Data dictionary dan aturan kerja tersimpan di `00-System`. Salinan workspace tersedia di `data-dictionary.md`. [Folder 00-System](https://drive.google.com/drive/folders/1QxWg3qtzCVedOTGqb1mH388JOOKbFr1u)
- [x] Uji manual di workbook awal menghasilkan satu lead dari batch tiga baris. Duplikat menunjuk ke lead yang sama, baris invalid tertahan, dan follow-up dibatalkan setelah opt-out. Semua baris dummy sudah dibersihkan. Workbook operasional Juan dibuat dari template kosong dan isi awalnya sudah dicek.
- [x] `.env.local` sudah dibuat dan diisi. `.gitignore` mengecualikan file env lokal. Autentikasi service account Google, OpenRouter API key, dan token Apify berhasil diuji.
- [x] Drive API dan Sheets API sudah aktif. Service account berhasil membaca folder `sales-os` dan Master Database lewat API. Izin service account terverifikasi sebagai **Viewer** di folder dan **Editor** di spreadsheet.
- [x] Uji tulis service account lolos di spreadsheet terpisah. Nilai dummy berhasil ditulis, dibaca kembali, lalu dihapus. Sel uji terverifikasi kosong. [Spreadsheet uji fase 3](https://docs.google.com/spreadsheets/d/1D4RDoVq92S8GTS6abUsC0eN-tosnvuXd8eDHwQja89A/edit)
- [x] Login Google OAuth lokal melalui Auth.js berhasil. Juan mengonfirmasi berhasil masuk ke Sales OS di `http://localhost:3000`.
- [x] Repo GitHub `jarondsss/sales-os` terverifikasi private. `.env.example` mendokumentasikan variabel konfigurasi dan `.gitignore` mengecualikan env lokal serta output kerja. [Repo Sales OS](https://github.com/jarondsss/sales-os)
- [x] Halaman setelah login bisa membaca dan menyimpan target SPK bulanan melalui API. Uji aplikasi lokal membaca target 4 SPK dari Master Database. Uji simpan dan reload lolos di spreadsheet uji, lalu nilai awal dipulihkan.
- [x] Project `sales-os` di Vercel Hobby sudah terhubung ke branch `main` di GitHub. Build uji berstatus Ready. Halaman awal merespons HTTP 200 dan API target SPK merespons HTTP 401 tanpa sesi. [Deployment uji](https://sales-os-alpha-ten.vercel.app)
- [x] Environment Vercel sudah diisi dengan konfigurasi spreadsheet uji dan secret sesi khusus Vercel. Redeploy berstatus Ready. Halaman awal, respons HTTP 401 tanpa sesi, dan redirect Auth.js ke Google terverifikasi.
- [x] Callback Google untuk Vercel sudah ditambahkan. Login akun Juan berhasil dan form terverifikasi pada lebar 390 px. Target di spreadsheet uji disimpan dari 4 ke 5, terbaca setelah reload, lalu dipulihkan ke 4 dan dicek ulang.
- [x] Form impor `INBOUND` menerima batch JSON setelah login. Baris valid disimpan di `MASTER_LEADS`, hasil per baris di `RAW_IMPORT`, dan ringkasan di `ENGINE_LOGS`. Uji replay, deduplikasi lintas file, dan request paralel lolos di spreadsheet dummy.
- [x] OpenRouter gratis berhasil mengenali sampel dummy intent tinggi dan rendah. Uji fallback manual, skor, dan cakupan `unknown` lolos. Form penilaian tersedia untuk simulasi dan penyimpanan skor di detail lead.
- [x] CRM menyediakan ringkasan bulanan, filter prospek, pipeline, follow-up, histori impor, dan pengaturan target. Lead dummy diuji dari impor, izin kontak, follow-up, dan skor hingga SPK, approval, delivery, serta opt-out. Data uji dibersihkan setelah verifikasi desktop dan mobile.

Gunakan folder dan spreadsheet milik Juan di atas untuk konfigurasi aplikasi.

## Target dan asumsi operasional

| Parameter | Hipotesis awal |
| --- | --- |
| Segmen | Pembeli mobil pertama, terutama kredit |
| Area utama | Pamulang, Ciputat, Tangerang Selatan |
| Area sekunder | BSD, Serpong, Tangerang |
| Produk utama | Ayla dan Sigra |
| Produk sekunder | Xenia dan Rocky |
| Channel uji | Inbound dan referral, konten edukasi, komunitas yang relevan, leads dealer, canvassing, pameran, dan kemitraan UMKM/perusahaan |

Area, produk, dan target aktivitas bisa disesuaikan setelah dealer memberi wilayah resmi, produk yang tersedia, dan aturan pemasaran. Simulasi awal untuk 26 hari kerja memakai 800 prospek → 200 respons → 80 qualified → 40 konsultasi kredit → 16 hot → 4 SPK → estimasi 2–3 delivery. Rasio prospek ke SPK dalam simulasi 0,5%. Validasi asumsi setelah dua minggu menggunakan jumlah prospek unik dan conversion aktual per channel. Ramp-up yang dibahas adalah 1–2 SPK di bulan pertama, 2–3 di bulan kedua, dan 3–4 di bulan ketiga. Angka ini berupa hipotesis kerja sampai data cabang tersedia.

## Keputusan dan stack

| Komponen | Rencana | Status keputusan |
| --- | --- | --- |
| Deployment | Vercel sebagai hosting utama | Dipilih Juan |
| Pusat data | Google Drive untuk file dan arsip, satu Google Sheets untuk data operasional | Dipilih sebagai satu workflow mengikuti konsep MasterMove |
| Aplikasi | Next.js + TypeScript, Tailwind CSS, shadcn/ui, Recharts | Stack rencana MVP |
| Backend | Next.js API routes server-side, Google Drive API dan Sheets API | Stack rencana MVP |
| Akses | Auth.js + Google OAuth, satu akun yang diizinkan, mobile-first | Default MVP dari pembahasan |
| Repo | GitHub private, `jarondsss/sales-os` | Sudah dibuat dan visibilitasnya terverifikasi |
| AI aplikasi | OpenRouter untuk klasifikasi, `openrouter/free` sebagai model uji | Klasifikasi sampel dummy terverifikasi |
| Riset dan development | ChatGPT Plus untuk riset manual, Codex untuk development | Rencana operasional |
| Scraping dan batch | Python lokal atau Apify sebagai runner terpisah dari Vercel | Pilihan runner per sumber masih terbuka |
| Penjadwalan | Google Apps Script setelah alur manual stabil | Rencana fase akhir |
| Skoring | Rule-based 0–100, `Lead ID` sebagai penghubung CRM | Rencana MVP |

ChatGPT Plus dipakai untuk riset manual. Aplikasi menggunakan API key OpenRouter sendiri. Penggunaan OpenAI API memiliki penagihan terpisah dari Plus. Akses ChatGPT ke Drive bersifat opsional dan bergantung pada koneksi serta izin akun. [OpenAI Help Center](https://help.openai.com/en/articles/6950777-what-is-chatgpt-plus) · [OpenRouter Free Models](https://openrouter.ai/collections/free-models)

## Arsitektur

```mermaid
flowchart LR
    Source[Inbound and approved sources] --> Collect[Manual import or external scraper]
    Collect --> Raw[Google Drive raw files]
    Raw --> Process[Validate, normalize and deduplicate]
    Process --> AI[OpenRouter intent classification]
    Process --> Score[Rule-based scoring and human review]
    AI --> Score
    Score --> Sheets[Google Sheets Master Database]
    User[Juan on mobile or desktop] --> Login[Google OAuth]
    Login --> App[Next.js dashboard on Vercel]
    App --> API[Protected server API routes]
    API --> Sheets
    API --> Raw
    GitHub[Private GitHub repository] --> App
    Schedule[Google Apps Script schedule] --> Process
```

Vercel menjalankan dashboard, CRM, dan operasi API singkat, termasuk klasifikasi satu record jika dibutuhkan. Python atau Apify menangani scraping serta batch panjang. Saat penjadwalan dibutuhkan, Apps Script memindai file baru secara berkala atau memicu pekerjaan yang sudah disiapkan. Desain autentikasi antarproses ditetapkan sebelum job terjadwal diaktifkan.

### Struktur Google Drive

```text
sales-os/
├── 00-System/           # Architecture, Business Rules, Data Dictionary
├── 01-Database/         # Sales Master Database (Google Sheets)
├── 02-Scraping/
│   ├── Raw/
│   ├── Processed/
│   ├── Failed/
│   └── Archive/
├── 03-Intelligence/     # Market Research, Competitor Research, Product Knowledge
├── 04-Marketing/        # Copywriting, Content, Campaign
├── 05-Reports/          # Daily, Weekly, Monthly
└── 06-Engine/           # Prompt Library, Workflow Configuration, Scraping Logs
```

### Master Database

| Tab | Isi |
| --- | --- |
| `MASTER_LEADS` | Satu record per `Lead ID`, sumber dan URL, area, kontak jika boleh dipakai, izin/opt-out, intent, produk, metode bayar, timeline, budget DP/cicilan sukarela, skor, dan catatan |
| `RAW_IMPORT` | Staging per batch, referensi file sumber, dan hasil validasi |
| `CONTACT_LOG` | Riwayat komunikasi per `Lead ID` |
| `FOLLOW_UP` | Tanggal, tugas, dan status tindak lanjut |
| `PIPELINE` | Tahap saat ini dan riwayat perpindahan |
| `SPK_TRACKER` | Tanggal SPK, status leasing, pembatalan, dan delivery |
| `PRODUCT_CATALOG`, `LEASING` | Produk, harga, promo, dan skema kredit resmi dengan masa berlaku |
| `CAMPAIGNS`, `SOURCE_REGISTRY` | Performa channel, sumber, dan batas penggunaan datanya |
| `ENGINE_LOGS`, `SETTINGS` | Ringkasan pemrosesan dan konfigurasi operasional tanpa secrets |

### Referensi produk

Gunakan katalog resmi Astra Daihatsu sebagai referensi model, varian, dan spesifikasi untuk `PRODUCT_CATALOG`. Ayla, Sigra, Xenia, dan Rocky yang masuk fokus awal tercantum di katalog. Konfirmasi harga OTR, stok, dan promo ke cabang sebelum dipakai untuk penawaran. [Katalog mobil baru Astra Daihatsu](https://www.astra-daihatsu.id/c/mobil-baru-daihatsu)

## Ingest, klasifikasi, dan scoring

Impor yang tersedia saat ini menerima file JSON untuk sumber `INBOUND`. Gunakan `source_file_id` yang stabil dan 1–100 baris dengan `lead_name`, serta `source_record_id` dan `area` jika tersedia. Form menyertakan contoh file dan laporan per baris. Unggah sumber mentah ke Drive secara manual bila diperlukan dan catat ID-nya di `source_file_id`. Dukungan CSV, XLSX, dan pemasukan file ke Drive oleh aplikasi masih di backlog.

### Pilot prospek usaha lokal

Runner `gosom/google-maps-scraper` berjalan di Windows dengan Node.js 24.2+ dan `.env.local` Sales OS. Command membaca area dari `SETTINGS`, menjalankan satu pencarian, lalu menampilkan hingga 10 kandidat unik yang alamatnya cocok dan mencantumkan nomor HP Indonesia di listing. Nomor tampil dalam format `+62` bersama link Google Maps. File mentah sementara dibersihkan.

Untuk pakai dashboard, jalankan `npm run dev`, buka `http://127.0.0.1:3000`, masuk, lalu pilih **Cari bisnis**. Isi kata kunci dan pilih area dari Pengaturan. Dashboard lokal dan command terminal memakai runner yang sama. Pencarian tersedia di komputer tempat executable dipasang.

Setelah review, klik **Simpan hasil ke database** untuk menyimpan kandidat yang tampil ke tab `PROSPEK_BISNIS`. Bagian **Prospek bisnis tersimpan** membaca daftar dari Sheet dan memperbaruinya setelah penyimpanan. Sheet ini ada di `02-Scraping` dan dikonfigurasi lewat `GOOGLE_PROSPECTS_SHEETS_ID`. Berikan akses Editor ke service account Sales OS. Penyimpanan ulang menghitung prospek yang sudah ada tanpa menambah baris untuk bisnis yang sama. [Sales OS - Prospek Bisnis](https://docs.google.com/spreadsheets/d/1MFhP0lUkkPrPpwD4sZhHE7D8_OptdBLQKlckTKANMJA/edit)

```powershell
npm run scrape:business -- "grosir frozen food" "Ciputat"
```

Di mesin baru, unduh aset `google_maps_scraper-1.21.0-windows-amd64.exe` dari [rilis gosom v1.21.0](https://github.com/gosom/google-maps-scraper/releases/tag/v1.21.0). Cocokkan SHA-256 dengan checksum rilis, lalu simpan sebagai `outputs/maps-scraper/google-maps-scraper.exe`. Pasang browser dari root project dengan PowerShell.

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $PWD 'outputs/maps-scraper/browsers'
$env:PLAYWRIGHT_INSTALL_ONLY = '1'
try { & .\outputs\maps-scraper\google-maps-scraper.exe }
finally { Remove-Item Env:PLAYWRIGHT_INSTALL_ONLY }
```

Uji live `grosir frozen food` di Ciputat membaca 16 listing dan menampilkan 9 bisnis dengan nomor HP. Hasil tetap tampil saat berpindah menu dan kembali. Minat beli kendaraan, pemilik nomor, dan kepemilikan situs perlu diverifikasi secara terpisah.

### Alur impor dan klasifikasi

1. Mulai dengan inbound atau upload CSV, JSON, dan XLSX. Setelah impor stabil, tambahkan sumber satu per satu. Kandidatnya meliputi sinyal minat di forum/posting publik, direktori bisnis dan Maps untuk kemitraan UMKM, direktori perusahaan untuk employee benefit, serta marketplace untuk intel harga dan promo. Cek ketentuan dan tujuan penggunaan tiap sumber sebelum mengaktifkannya.
2. Simpan batch mentah di Drive dan staging di `RAW_IMPORT`. Validasi format, normalisasi tanggal/area/kontak yang sah, dan cek duplikat melalui ID sumber atau kunci yang disepakati. Impor ulang batch yang sama harus menghasilkan satu record per lead. Simpan ringkasan hasil dan arahkan batch bermasalah ke `Failed` dengan alasan yang bisa diperbaiki.
3. Sales OS memetakan catatan ke label sinyal yang telah ditentukan. OpenRouter menerima label tersebut dan mengembalikan tingkat intent. Aplikasi memvalidasi respons. Saat model gagal, kena limit, atau bukti ambigu, intent bernilai `unknown` sampai dipilih manual.
4. Form penilaian menghitung skor dan menunjukkan rincian faktor. Dari detail lead, Juan bisa menyimpan intent, skor, dan alasan penilaian ke `MASTER_LEADS`. Draft outreach bisa disiapkan untuk review Juan. Pengiriman dilakukan manual setelah status izin diperiksa.

| Faktor scoring uji | Bobot |
| --- | ---: |
| Buying intent | 30% |
| Kesesuaian budget yang disampaikan prospek | 20% |
| Timeline pembelian | 20% |
| Respons komunikasi | 15% |
| Kesesuaian produk | 10% |
| Kesesuaian area | 5% |

Band awal **Hot 80–100**, **Warm 60–79**, **Potential 40–59**, dan **Cold 0–39**. Bukti kuat mendapat bobot penuh, bukti sebagian mendapat setengah bobot, dan ketidakcocokan yang diketahui mendapat nol. Faktor `unknown` mendapat nol poin dan mengurangi cakupan bukti. Band muncul saat bobot faktor yang diketahui mencapai 60%. Skor belum tersedia jika semua faktor masih `unknown`. Keputusan kelayakan kredit tetap di leasing.

## Dashboard dan CRM MVP

| Halaman | Pekerjaan yang bisa dilakukan |
| --- | --- |
| Ringkasan | Pantau SPK bulanan, distribusi pipeline, approval rate, delivery, dan hasil per sumber |
| Prospek | Cari lead, filter area, produk, izin, intent, dan skor. Edit profil serta simpan evaluasi dari detail lead |
| Impor | Impor batch JSON inbound, lihat validasi per baris dan riwayat batch terakhir |
| Pipeline | Buka kartu dari tahap saat ini dan pindahkan lewat kontrol di detail. Riwayat tahap tersimpan di `PIPELINE` |
| Follow-up | Lihat tugas jatuh tempo, terjadwal, dan selesai. Catat komunikasi dan perubahan izin dari detail lead |
| Cari bisnis | Cari lewat runner lokal, review nomor dan link Maps, simpan hasil, lalu buka kembali daftar prospek dari Google Sheets |
| WhatsApp | Pilih prospek, buat draft dengan AI atau tulis manual, lalu buka WhatsApp Web untuk kirim manual. AI memakai nama usaha, kategori, dan area. Klik kanan link login atau chat lalu pilih **Open link in split view** di Chrome desktop untuk tampilan berdampingan. [Folder Flyer](https://drive.google.com/drive/folders/1Zt2gUJ-fgyJlEXvgEZ8tC9LNHh8x1acq) |
| Pengaturan | Ubah target SPK, area utama, dan area sekunder di `SETTINGS` |

Alur CRM utama **New → Contacted → Responded → Qualified → Credit Simulation → Appointment / Test Drive → Negotiation → SPK → Leasing Survey → Credit Approval → Delivery → After Sales → Referral**. Pengajuan kredit yang ditolak masuk `Review`. Setelah SPK aktif dibatalkan, lead bisa dinilai ulang atau ditutup sebagai `Lost` dengan alasan. Perubahan tahap dan tanggal tersimpan di `PIPELINE`.

SPK tunai bisa lanjut dari `SPK` ke `Delivery`. SPK kredit harus melalui `Leasing Survey` dan approval. Catat pembatalan sebelum delivery untuk memisahkan pembatalan dari jumlah SPK ditandatangani. Opt-out membatalkan follow-up terbuka dan menahan pembuatan tugas atau pencatatan kontak outbound baru.

Backlog setelah alur inti berjalan mencakup reminder, briefing harian, review mingguan/bulanan, konten marketing, dan simulasi kredit dari skema resmi. Simulasi kredit dan analitik lanjutan punya fase tersendiri setelah dashboard inti tervalidasi.

## Kredensial dan input

| Kebutuhan | Status dan pekerjaan tersisa |
| --- | --- |
| Google Cloud | Project tersedia. Drive API dan Sheets API aktif dan sudah dites dengan service account. |
| Google OAuth | Login lokal dan Vercel terverifikasi. Callback Vercel terdaftar di Google dengan URI `https://sales-os-alpha-ten.vercel.app/api/auth/callback/google`. |
| Akses server ke Drive/Sheets | Autentikasi dan akses baca terverifikasi. Folder memberi izin Viewer dan Master Database memberi izin Editor ke service account. Uji tulis, baca balik, dan pembersihan data dummy lolos di spreadsheet uji. |
| Google Drive/Sheets | ID folder dan spreadsheet operasional sudah diisi di `.env.local` dan cocok dengan tautan pada bagian Status sekarang. |
| GitHub dan Vercel | Repo private `jarondsss/sales-os` terhubung ke project `sales-os` di Vercel Hobby. Deployment, login, dan alur baca-tulis diuji dengan spreadsheet dummy untuk uji pribadi. |
| OpenRouter | API key tersedia di lokal dan sebagai Secret di deployment uji. `openrouter/free` teruji pada sampel dummy. Validasi kualitas klasifikasi dan kuota dengan skenario operasional menyusul. |
| Apify | Token dan alur baca dataset terverifikasi dalam satu smoke test Website Content Crawler pada situs latihan. Actor dan sumber untuk pilot lead masih perlu ditetapkan. [Run uji](https://console.apify.com/view/runs/MFXQYGfyoiAzuTDbb) |
| Dealer dan leasing | Wilayah resmi, pricelist/promo aktif, skema leasing, kebijakan marketing, aturan penggunaan data prospek, pembagian leads, median SPK cabang, rasio approval, dan definisi KPI SPK/DO |

Konfigurasi rencana, dengan nilai kosong untuk kredensial dan ID. Nama akhir mengikuti konfigurasi aplikasi saat scaffold dibuat.

```dotenv
AUTH_SECRET=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
ALLOWED_GOOGLE_EMAIL=
GOOGLE_SERVICE_ACCOUNT_EMAIL=
GOOGLE_PRIVATE_KEY=
GOOGLE_DRIVE_FOLDER_ID=
GOOGLE_SHEETS_ID=
OPENROUTER_API_KEY=
OPENROUTER_MODEL=openrouter/free
APIFY_API_TOKEN=
```

Simpan secret aplikasi di Vercel Environment Variables dan `.env.local` untuk pengembangan lokal. Simpan token Apify di konfigurasi rahasia runner yang membutuhkannya. Abaikan `.env.local` di Git. Contoh konfigurasi di repo cukup berisi nama variabel. Akses OAuth untuk login dashboard dan akses service account untuk data diuji secara terpisah.

## Privasi dan akses

- Prioritaskan inbound dan kontak yang memang mengizinkan komunikasi sales. Catat sumber, tujuan penggunaan, izin, dan opt-out. Gunakan sinyal publik individu untuk riset dan review. Follow-up hanya masuk antrean saat ada dasar penggunaan kanal yang sesuai. Hentikan outreach saat prospek opt-out.
- Kumpulkan data minimum untuk mengelola hubungan sales. Gunakan kanal resmi dealer/leasing untuk NIK, SLIK, slip gaji, rekening, dan dokumen kredit. Simpan hanya ringkasan budget yang diberikan prospek jika dibutuhkan untuk konsultasi.
- API klasifikasi mengirim label sinyal yang telah ditentukan ke OpenRouter dan meminta routing dengan `data_collection: deny`. Catatan asli dan faktor scoring diproses di aplikasi. Deployment Hobby untuk uji pribadi memakai sampel dummy. Cek pengaturan privasi provider sesuai kebijakan dealer sebelum AI memakai data operasional. [OpenRouter Privacy and Data Logging](https://openrouter.ai/docs/guides/privacy/data-logging)
- Batasi dashboard, API, dan data Drive/Sheets ke akun yang diizinkan. Uji akses tanpa login dan dari akun di luar allowlist, termasuk di preview. Pakai data dummy untuk development dan preview. Log cukup mencatat ID batch, jumlah record, dan status/error yang disaring.
- Tetapkan aturan retensi serta penghapusan data bersama dealer sebelum impor real. Simpan akses ke data mentah dan arsip sebatas yang diperlukan untuk operasional.

## Roadmap dan checklist

- [x] **1. Google Drive.** Folder induk dan 23 subfolder terverifikasi di Drive Juan.
- [x] **2. Master Database.** Google Sheets operasional dan data dictionary terverifikasi di Drive Juan. Alur manual dummy diuji di workbook awal dan baris uji sudah dibersihkan.
- [x] **3. Google Cloud.** Drive API, Sheets API, akses baca service account, dan uji tulis dummy terverifikasi. Juan mengonfirmasi login Google OAuth lokal berhasil.
- [x] **4. GitHub.** Repo private terverifikasi. `.gitignore` mengecualikan file rahasia dan `.env.example` berisi contoh konfigurasi tanpa secret.
- [x] **5. Next.js.** Login lokal dan pengaturan target SPK tersedia. `GET` dan `PUT` di `/api/settings/spk-target` memerlukan sesi akun yang diizinkan. `PUT` menerima `monthlySpkTarget` sebagai bilangan bulat positif dan menyimpan nilai pada baris `monthly_spk_target` di `SETTINGS`. Build dan uji baca-tulis aplikasi lolos.
- [x] **6. Vercel.** Koneksi repo, env spreadsheet uji, build, callback Google, login, proteksi API, dan baca-tulis dari tampilan mobile deployment terverifikasi.
- [x] **7. Data processing.** Impor JSON `INBOUND` lolos dengan 1 baris valid, 1 duplikat ber-`Lead ID` sama, dan 1 invalid. Replay mengembalikan hasil yang sama. Uji penyimpanan, konflik isi file, dua impor paralel, dan pembersihan baris uji lulus.
- [x] **8. OpenRouter.** Klasifikasi sampel dummy dengan model gratis, validasi skema output, fallback saat 429/timeout/respons invalid, dan scoring berbobot dengan cakupan `unknown` lolos uji.
- [x] **9. Dashboard & CRM.** Lead dummy berhasil diproses dari intake hingga SPK kredit, approval, dan delivery. Uji mobile 390 px mencakup pencatatan izin, riwayat kontak dan follow-up, opt-out, serta skor tersimpan. KPI bulan WIB, pembersihan data uji, dan build desktop lolos.
- [ ] **10. Scraping & automation.** Pilot satu sumber yang disetujui, lalu jadwalkan pemindaian/impor dan reminder setelah uji manual lolos. Verifikasi logging serta retry tanpa duplikasi.

Pengaturan area sudah tersedia untuk fase 10. Runner bisa memakai `getSalesAreas()` untuk membaca `primary_areas` dan `secondary_areas` sebagai daftar terstruktur. Daftar kosong berarti belum ada cakupan wilayah yang dikonfigurasi.

Estimasi lama tujuh hari adalah gambaran awal MVP. Jadwal aktual mengikuti kesiapan akses, kualitas data, dan uji tiap fase.

## Biaya rencana

| Komponen | Anggaran awal |
| --- | --- |
| Vercel | Juan memilih Hobby untuk uji pribadi dengan data dummy. Anggaran operasional tetap memakai asumsi Pro **US$20/bulan**, sebelum pajak dan tambahan pemakaian. [Vercel Pricing](https://vercel.com/pricing) |
| OpenRouter | Mulai dengan model gratis dalam kuota. Update anggaran setelah volume dan kualitas tersedia. [OpenRouter Free Models](https://openrouter.ai/collections/free-models) |
| Google Drive, Sheets, Apps Script | Manfaatkan akses dan kuota akun yang tersedia. |
| Scraping | Hipotesis awal Rp0–100.000/bulan, tergantung runner dan volume. |
| Digital ads | Opsional, hipotesis awal Rp300.000–600.000/bulan. |
| ChatGPT Plus dan Codex | Gunakan akses yang sudah tersedia. |

Rencana tambahan bulanan **US$20 untuk hosting + Rp0–700.000 untuk scraping dan ads**, sebelum pajak, transportasi, pulsa, serta penggunaan hosting/API yang melebihi alokasi. Angka rupiah berasal dari simulasi awal, sementara tarif Vercel dirujuk dari halaman pricing.

## Riwayat keputusan

| Tanggal | Keputusan atau pembaruan |
| --- | --- |
| 25 Nov 2026 | Fokus pembeli mobil pertama secara kredit dengan target kerja 4 SPK per bulan. |
| 25 Nov 2026 | Gunakan satu workflow dari Google Drive, mengikuti konsep MasterMove. Sales OS menggunakan `Lead ID` sebagai pusat alur prospek. |
| 25 Nov 2026 | Rencana AI memakai OpenRouter untuk klasifikasi dan ChatGPT Plus untuk riset manual. Lead scoring memakai aturan. |
| 25 Nov 2026 | Juan menetapkan Vercel sebagai deployment utama. |
| 25 Nov 2026 | Rencana dikonsolidasi. Ditambahkan kriteria lolos per fase, pengujian allowlist, dan fallback manual sebagai usulan implementasi. |
| 25 Nov 2026 | Fase 1 dan 2 selesai. Folder privat, Master Database, data dictionary, dan uji manual dummy terverifikasi. |
| 25 Nov 2026 | Struktur Drive, Master Database, dan data dictionary dibuat ulang dan diverifikasi di akun Juan. Tautan operasional diperbarui. |
| 25 Nov 2026 | `.env.local` diisi. Autentikasi OpenRouter, Apify, dan service account Google lolos. Akses baca Drive dan Sheets serta izin Editor untuk Master Database terverifikasi. Uji tulis dummy dan login OAuth masih pending. |
| 25 Nov 2026 | Uji tulis dummy lolos di spreadsheet terpisah. Next.js dan Auth.js berjalan lokal dengan redirect Google yang terverifikasi. Login akun Juan hingga sesi terbentuk masih pending. |
| 25 Nov 2026 | Juan mengonfirmasi login Google OAuth lokal berhasil. Fase 3 selesai. |
| 25 Nov 2026 | Repo GitHub private `jarondsss/sales-os` terverifikasi. Contoh env dan aturan Git untuk env lokal sudah disiapkan. |
| 25 Nov 2026 | Fase 5 selesai. API dan form target SPK terhubung ke Google Sheets. Akses tanpa sesi, akun di luar allowlist, request lintas origin, dan nilai negatif ditolak saat uji. |
| 25 Nov 2026 | Juan memilih Vercel Hobby untuk uji pribadi dengan spreadsheet dummy. Project terhubung ke GitHub dan build berstatus Ready. Environment dan callback Google menyusul. |
| 25 Nov 2026 | Environment uji dan Vercel Secrets disimpan dengan persetujuan Juan. Redeploy Ready. Auth.js mengirim callback Vercel yang tepat, dan Google mengembalikan `redirect_uri_mismatch`. |
| 25 Nov 2026 | Juan menambahkan callback Vercel di Google. Login, form mobile, simpan, dan baca balik data uji berhasil. Nilai awal dipulihkan. Fase 6 selesai untuk deployment uji Hobby. |
| 25 Nov 2026 | Fase 7 selesai. Impor JSON, hasil validasi per baris, dan deduplikasi terverifikasi melalui browser lokal dan Sheets API di spreadsheet dummy. |
| 25 Nov 2026 | Fase 8 selesai. Klasifikasi OpenRouter memakai label sinyal, dengan fallback manual dan aturan scoring berbobot. Sampel dummy dan kondisi gagal teruji. |
| 25 Nov 2026 | Fase 9 selesai. Dashboard dan CRM terhubung ke Sheets. Uji lead dummy sampai delivery, opt-out, skor per lead, dan KPI bulanan lulus. Data uji dipulihkan ke kondisi sebelum tes. |
| 25 Nov 2026 | Area utama dan sekunder bisa diedit dari Pengaturan dan dibaca sebagai daftar untuk filter scraping. Uji HP, penyimpanan paralel, dan pemulihan data dummy lulus. |

Sumber rencana dan keputusan. [Percakapan awal Sales OS](chatgpt-conversation://6b066b3c-bf58-83ec-b37c-d4691940a1ed)
