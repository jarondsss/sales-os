export const jabodetabek: Record<string, string[]> = {
  "Kota Jakarta Pusat": ["Cempaka Putih", "Gambir", "Johar Baru", "Kemayoran", "Menteng", "Sawah Besar", "Senen", "Tanah Abang"],
  "Kota Jakarta Utara": ["Cilincing", "Kelapa Gading", "Koja", "Pademangan", "Penjaringan", "Tanjung Priok"],
  "Kota Jakarta Barat": ["Cengkareng", "Grogol Petamburan", "Kalideres", "Kebon Jeruk", "Kembangan", "Palmerah", "Taman Sari", "Tambora"],
  "Kota Jakarta Selatan": ["Cilandak", "Jagakarsa", "Kebayoran Baru", "Kebayoran Lama", "Mampang Prapatan", "Pancoran", "Pasar Minggu", "Pesanggrahan", "Setiabudi", "Tebet"],
  "Kota Jakarta Timur": ["Cakung", "Cipayung", "Ciracas", "Duren Sawit", "Jatinegara", "Kramat Jati", "Makasar", "Matraman", "Pasar Rebo", "Pulo Gadung"],
  "Kabupaten Kepulauan Seribu": ["Kepulauan Seribu Selatan", "Kepulauan Seribu Utara"],
  "Kota Bogor": ["Bogor Barat", "Bogor Selatan", "Bogor Tengah", "Bogor Timur", "Bogor Utara", "Tanah Sareal"],
  "Kabupaten Bogor": ["Babakan Madang", "Bojonggede", "Caringin", "Cariu", "Ciampea", "Ciawi", "Cibinong", "Cibungbulang", "Cigombong", "Cigudeg", "Cijeruk", "Cileungsi", "Ciomas", "Cisarua", "Ciseeng", "Citeureup", "Dramaga", "Gunung Putri", "Gunung Sindur", "Jasinga", "Jonggol", "Kemang", "Klapanunggal", "Leuwiliang", "Leuwisadeng", "Megamendung", "Nanggung", "Pamijahan", "Parung", "Parung Panjang", "Rancabungur", "Rumpin", "Sukajaya", "Sukamakmur", "Sukaraja", "Tajurhalang", "Tamansari", "Tanjungsari", "Tenjo", "Tenjolaya"],
  "Kota Depok": ["Beji", "Bojongsari", "Cilodong", "Cimanggis", "Cinere", "Cipayung", "Limo", "Pancoran Mas", "Sawangan", "Sukmajaya", "Tapos"],
  "Kota Tangerang": ["Batuceper", "Benda", "Cibodas", "Ciledug", "Cipondoh", "Jatiuwung", "Karang Tengah", "Karawaci", "Larangan", "Neglasari", "Periuk", "Pinang", "Tangerang"],
  "Kota Tangerang Selatan": ["Ciputat", "Ciputat Timur", "Pamulang", "Pondok Aren", "Serpong", "Serpong Utara", "Setu"],
  "Kabupaten Tangerang": ["Balaraja", "Cikupa", "Cisauk", "Cisoka", "Curug", "Gunung Kaler", "Jambe", "Jayanti", "Kelapa Dua", "Kemiri", "Kosambi", "Kresek", "Kronjo", "Legok", "Mauk", "Mekar Baru", "Pagedangan", "Pakuhaji", "Panongan", "Pasar Kemis", "Rajeg", "Sepatan", "Sepatan Timur", "Sindang Jaya", "Solear", "Sukadiri", "Sukamulya", "Teluknaga", "Tigaraksa"],
  "Kota Bekasi": ["Bantargebang", "Bekasi Barat", "Bekasi Selatan", "Bekasi Timur", "Bekasi Utara", "Jatiasih", "Jatisampurna", "Medan Satria", "Mustika Jaya", "Pondok Gede", "Pondok Melati", "Rawalumbu"],
  "Kabupaten Bekasi": ["Babelan", "Bojongmangu", "Cabangbungin", "Cibarusah", "Cibitung", "Cikarang Barat", "Cikarang Pusat", "Cikarang Selatan", "Cikarang Timur", "Cikarang Utara", "Karangbahagia", "Kedungwaringin", "Muaragembong", "Pebayuran", "Serang Baru", "Setu", "Sukakarya", "Sukatani", "Sukawangi", "Tambelang", "Tambun Selatan", "Tambun Utara", "Tarumajaya"],
};

export const districtCode = (city: string, name: string) => `${city}:${name}`;
export const areaLabel = (value: string) => value.includes(":") ? value.slice(value.indexOf(":") + 1) : value;
export const districtCodes = new Set(Object.entries(jabodetabek).flatMap(([city, names]) => names.map((name) => districtCode(city, name))));

export const salesKeywords: Record<string, string[]> = {
  "Antar barang": ["katering", "bakery", "toko roti", "frozen food", "laundry", "kurir", "ekspedisi", "logistik", "toko bunga", "distributor sembako", "agen gas LPG", "distributor minuman"],
  "Material & niaga": ["toko bangunan", "material bangunan", "toko besi", "toko kayu", "mebel", "furniture", "grosir sayur", "agen galon", "distributor air minum", "hasil tani"],
  "Angkutan penumpang": ["rental mobil", "sewa mobil", "travel wisata", "tour and travel", "shuttle", "antar jemput sekolah", "transportasi karyawan"],
  "Operasional usaha": ["kontraktor", "developer perumahan", "perusahaan outsourcing", "distributor farmasi", "klinik", "apotek", "sekolah swasta", "pesantren", "koperasi"],
};

export function extraSalesKeywords(terms: Iterable<string | undefined>) {
  const seen = new Set(["all", ...Object.keys(salesKeywords), ...Object.values(salesKeywords).flat()].map((word) => word.toLowerCase()));
  const extra: string[] = [];
  for (const raw of terms) {
    const term = raw?.trim() ?? "";
    const key = term.toLowerCase();
    if (term && !seen.has(key)) { seen.add(key); extra.push(term); }
  }
  return extra;
}
