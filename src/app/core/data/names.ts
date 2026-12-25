import { ParcelKind } from '../models/types';

export const FIRST = ['Budi', 'Siti', 'Agus', 'Dewi', 'Rizky', 'Putri', 'Andi', 'Rina', 'Fajar', 'Maya', 'Hendra', 'Lestari', 'Yusuf', 'Nadia', 'Eko', 'Wulan', 'Dimas', 'Ayu', 'Bayu', 'Intan', 'Rahmat', 'Citra', 'Irfan', 'Sari', 'Teguh', 'Melati', 'Galih', 'Anisa', 'Joko', 'Fitri', 'Arif', 'Kartika', 'Ilham', 'Larasati', 'Wahyu', 'Nurul'];
export const LAST = ['Santoso', 'Wijaya', 'Pratama', 'Hidayat', 'Kusuma', 'Saputra', 'Nugroho', 'Lestari', 'Setiawan', 'Rahayu', 'Wibowo', 'Siregar', 'Hasibuan', 'Nasution', 'Gunawan', 'Permana', 'Utomo', 'Handayani', 'Firmansyah', 'Maulana', 'Suryani', 'Purnama', 'Halim', 'Simanjuntak', 'Daeng'];
export const STREETS = ['Jl. Melati', 'Jl. Kenanga', 'Jl. Merdeka', 'Jl. Sudirman', 'Jl. Diponegoro', 'Jl. Ahmad Yani', 'Jl. Gatot Subroto', 'Jl. Pahlawan', 'Jl. Veteran', 'Jl. Mawar', 'Jl. Cendana', 'Jl. Kartini', 'Jl. Pemuda', 'Jl. Hayam Wuruk', 'Jl. Imam Bonjol', 'Jl. Dr. Soetomo', 'Jl. Raya Ketintang', 'Jl. Teuku Umar'];
export const COMPLEX = ['Perumahan Griya Asri', 'Komplek Bumi Indah', 'Ruko Sentra Niaga', 'Apartemen Green Park', 'Kos Putri Anggrek', 'Perumahan Taman Sari', 'Gedung Graha Utama', 'Kantor Pos Pembantu', 'Toko Sumber Rejeki'];

export const ITEMS: Record<ParcelKind, string[]> = {
  document: ['Berkas kontrak', 'Ijazah legalisir', 'Dokumen tender', 'Map laporan'],
  fashion: ['Kemeja batik', 'Sepatu sneakers', 'Tas kulit', 'Hijab satin', 'Jaket denim'],
  electronics: ['Earbuds nirkabel', 'Power bank', 'Keyboard mekanik', 'Router WiFi', 'Kamera mirrorless'],
  food: ['Bolu gulung', 'Kopi bubuk', 'Keripik tempe', 'Madu hutan', 'Dodol Garut'],
  fragile: ['Set gelas kristal', 'Keramik hias', 'Lampu meja kaca', 'Cermin dinding'],
  general: ['Perlengkapan dapur', 'Buku paket', 'Suku cadang motor', 'Mainan edukasi', 'Alat tulis kantor'],
};

export const VEHICLE_MODELS = {
  motor: ['Honda Vario 125', 'Yamaha NMAX', 'Honda BeAT', 'Suzuki Address'],
  van: ['Suzuki Carry Blind Van', 'Daihatsu Gran Max', 'Mitsubishi L300'],
  truck: ['Mitsubishi Colt Diesel', 'Hino Dutro', 'Isuzu Elf'],
} as const;

export const PLATE_PREFIX: Record<string, string> = { JKT: 'B', BDG: 'D', SMG: 'H', YOG: 'AB', SUB: 'L', MLG: 'N', DPS: 'DK', MDN: 'BK', PLM: 'BG', UPG: 'DD' };
