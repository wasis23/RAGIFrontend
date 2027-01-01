import type { SelectOption } from '@/components/ui/Select';

export interface AdminProdiEligiblePersonnel {
  id: number;
  name: string;
  username: string | null;
  email: string | null;
  personnel_type: string;
  personnel_identifier: string;
  homebase: string | null;
}

export interface AdminProdiProgramOption {
  id: number;
  kode_prodi: string;
  nama: string;
}

export type MahasiswaStatusCode = 'A' | 'C' | 'G' | 'M' | 'N' | 'U';

export const MAHASISWA_STATUS_LABELS: Record<MahasiswaStatusCode, string> = {
  A: 'Aktif',
  C: 'Cuti',
  G: 'Sedang Double Degree',
  M: 'Kampus Merdeka',
  N: 'Non-Aktif',
  U: 'Menunggu Ujian',
};

export const MAHASISWA_STATUS_OPTIONS: SelectOption[] = Object.entries(MAHASISWA_STATUS_LABELS).map(
  ([value, label]) => ({ value, label }),
);

export function mahasiswaStatusLabel(status?: string | null): string {
  const code = status?.trim().toUpperCase() as MahasiswaStatusCode | undefined;
  return code ? MAHASISWA_STATUS_LABELS[code] ?? status ?? '-' : '-';
}

export function isMahasiswaAktif(status?: string | null): boolean {
  return status?.trim().toUpperCase() === 'A';
}

export interface Mahasiswa {
    id: number;
    nim: string;
    nama_lengkap: string;
    program_studi_id: number;
    angkatan: number;
    status: MahasiswaStatusCode;
    // ... add more properties based on backend models
}

export interface MataKuliah {
    id: number;
    kode_mk: string;
    nama: string;
    sks_teori: number;
    sks_praktik: number;
    total_sks: number;
    semester_anjuran: number;
    tipe: 'wajib' | 'pilihan' | 'wajib_prodi';
}

export interface DosenRingkas {
    id?: number;
    nama_lengkap?: string | null;
    nama_gelar?: string | null;
}

export interface DosenPengampuPivot {
    id?: number;
    kelas_id?: number;
    dosen_id?: number;
    penugasan_id?: number | null;
    peran?: string | null;
    sks_substansi_total?: number | string | null;
    rencana_minggu_pertemuan?: number | null;
    realisasi_minggu_pertemuan?: number | null;
    jenis_evaluasi_id?: number | null;
    id_feeder?: string | null;
    sync_status?: string | null;
    last_synced_at?: string | null;
    dosen?: DosenRingkas | null;
    nama_lengkap?: string | null;
    nama_gelar?: string | null;
}

export type DosenPengampuItem = string | DosenPengampuPivot;
export type DosenPengampuValue =
    | string
    | DosenPengampuPivot
    | DosenPengampuItem[]
    | null
    | undefined;

export interface RuanganRingkas {
    id?: number;
    nama?: string | null;
    nama_ruangan?: string | null;
    kode_ruangan?: string | null;
}

export type RuanganValue = string | RuanganRingkas | null | undefined;

export interface Kelas {
    id: number;
    kode_kelas: string;
    nama_kelas: string;
    mata_kuliah_id: number;
    mata_kuliah?: MataKuliah;
    kuota_krs: number;
    hari?: string | null;
    jam_mulai?: string | null;
    jam_selesai?: string | null;
    ruangan?: RuanganValue;
    dosen_pengampu?: DosenPengampuValue;
}

export interface KrsDetailItem {
    id: number;
    status?: string | null;
    sks?: number | null;
    dosen_nama?: string | null;
    dosen?: DosenPengampuValue;
    nama_mata_kuliah?: string | null;
    kode_mk?: string | null;
    kelas?: (Partial<Kelas> & {
        mata_kuliah?: Partial<MataKuliah> & { sks?: number | null };
        sks?: number | null;
    }) | null;
    mata_kuliah?: (Partial<MataKuliah> & { sks?: number | null }) | null;
    master_kelas?: { nama_kelas?: string | null } | null;
}

export interface AvailableKrsClassItem {
    id: number;
    kode_kelas?: string | null;
    nama_kelas?: string | null;
    mata_kuliah?: Partial<MataKuliah> | null;
    dosen_pengampu?: DosenPengampuValue;
    semester?: number | null;
    sks?: number | null;
    hari?: string | null;
    jam_mulai?: string | null;
    jam_selesai?: string | null;
    ruangan?: RuanganValue;
    terisi?: number | null;
    kapasitas?: number | null;
    is_bentrok?: boolean;
}

export interface Krs {
    id: number;
    mahasiswa_id: number;
    tahun_akademik_id: number;
    total_sks_diambil: number;
    status: 'draft' | 'diajukan' | 'disetujui' | 'dikunci' | 'dibatalkan';
    locked_by_keuangan: boolean;
}

/**
 * Whitelist kolom `sort_by` pada daftar master mata kuliah.
 *
 * Nama kolom nyata pada tabel `siakad_mata_kuliah` (backend whitelist
 * `MataKuliahController`), bukan entitas master, jadi closed-set yang stabil.
 */
export const MATAKULIAH_SORT_BY_OPTIONS: SelectOption[] = [
  { value: 'nama', label: 'Nama Mata Kuliah' },
  { value: 'kode_mk', label: 'Kode MK' },
  { value: 'total_sks', label: 'Total SKS' },
  { value: 'semester_anjuran', label: 'Semester' },
  { value: 'tipe', label: 'Tipe MK' },
  { value: 'created_at', label: 'Tanggal Dibuat' },
];

/**
 * Pindah program studi — pemilik mutasi SIAKAD.
 * SIKEU hanya menerima proyeksi via event MahasiswaPindahProdi.
 */
export type PindahProdiStatus = 'pending' | 'approved' | 'rejected' | 'applied' | 'cancelled';

export interface PindahProdi {
  id: number;
  mahasiswa_id: number;
  old_program_studi_id?: number | null;
  new_program_studi_id: number;
  tahun_akademik_id?: number | null;
  semester_efektif?: number | null;
  tanggal_efektif?: string | null;
  alasan: string;
  referensi_surat?: string | null;
  status: PindahProdiStatus;
  hasil_cek_keuangan?: 'layak' | 'ada_tunggakan' | null;
  catatan_keuangan?: string | null;
  created_at?: string;
}
