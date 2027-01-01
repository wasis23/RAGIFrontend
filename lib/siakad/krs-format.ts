import type {
  DosenPengampuItem,
  DosenPengampuValue,
  RuanganValue,
} from '@/types/siakad.types';

function extractNamaDosen(item: DosenPengampuItem | null | undefined): string {
  if (!item) return '';
  if (typeof item === 'string') return item.trim();
  if (typeof item !== 'object') return '';

  const nama =
    item.dosen?.nama_gelar ||
    item.dosen?.nama_lengkap ||
    item.nama_gelar ||
    item.nama_lengkap ||
    '';

  return typeof nama === 'string' ? nama.trim() : '';
}

/**
 * Format aman nilai `dosen_pengampu` dari berbagai endpoint KRS SIAKAD:
 * - `/krs/available-classes` -> `string | null`
 * - `/krs/active` dan `/krs` -> array pivot `KelasDosenPengampu[]`
 * - fallback object tunggal / array of string / null / undefined
 */
export function formatDosenPengampu(
  value: DosenPengampuValue,
  fallback = '-',
): string {
  if (!value) return fallback;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || fallback;
  }

  if (Array.isArray(value)) {
    const names = value.map(extractNamaDosen).filter(Boolean);
    return names.length > 0 ? names.join(', ') : fallback;
  }

  if (typeof value === 'object') {
    const name = extractNamaDosen(value);
    return name || fallback;
  }

  return fallback;
}

/**
 * Format aman nilai `ruangan` yang bisa berupa string (available-classes)
 * atau objek relasi SINAPRA (krs/active & krs).
 */
export function formatRuanganKelas(
  value: RuanganValue,
  fallback = '-',
): string {
  if (!value) return fallback;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || fallback;
  }

  if (typeof value === 'object') {
    const nama = value.nama_ruangan || value.nama || value.kode_ruangan || '';
    return typeof nama === 'string' && nama.trim() ? nama.trim() : fallback;
  }

  return fallback;
}

/**
 * Format rentang jam kuliah dengan fallback aman ketika jam mulai/selesai null.
 */
export function formatJamKelas(
  jamMulai?: string | null,
  jamSelesai?: string | null,
  fallback = '-',
): string {
  const mulai = typeof jamMulai === 'string' ? jamMulai.trim() : '';
  const selesai = typeof jamSelesai === 'string' ? jamSelesai.trim() : '';
  if (!mulai && !selesai) return fallback;
  return `${mulai || '-'} - ${selesai || '-'}`;
}
