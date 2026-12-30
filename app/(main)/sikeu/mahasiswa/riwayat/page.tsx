'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import QRCode from 'qrcode';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  Filter,
  Printer,
  RotateCcw,
  Search,
  X,
  AlertCircle,
} from 'lucide-react';
import { formatDateTime, formatRupiah, getApiErrorMessage } from '@/lib/utils';
import { useCampusBranding } from '@/hooks/useCampusBranding';
import { useAuthStore } from '@/store/authStore';
import { sikeuService } from '@/services/sikeu.service';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { Drawer } from '@/components/ui/Drawer';
import { DropdownMenu, type DropdownMenuItem } from '@/components/ui/DropdownMenu';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import type {
  StudentPaymentMatchOptions,
  StudentPaymentMatchPayment,
} from '@/types/sikeu-payment-match.types';

const paymentMatchSchema = z.object({
  to_detail_tagihan_id: z.number().int().positive('Pilih komponen tagihan tujuan.'),
  alasan: z.string().trim().min(10, 'Alasan minimal 10 karakter.').max(2000, 'Alasan maksimal 2000 karakter.'),
});

type PaymentMatchFormValues = z.infer<typeof paymentMatchSchema>;

type RiwayatFilter = 'all' | 'mapped' | 'unmapped' | 'pending';

function terbilangInt(angka: number): string {
  const n = Math.floor(Math.abs(angka));
  const huruf = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
  let hasil = '';
  if (n < 12) hasil = huruf[n];
  else if (n < 20) hasil = terbilangInt(n - 10) + ' Belas';
  else if (n < 100) hasil = terbilangInt(Math.floor(n / 10)) + ' Puluh ' + huruf[n % 10];
  else if (n < 200) hasil = 'Seratus ' + terbilangInt(n - 100);
  else if (n < 1000) hasil = terbilangInt(Math.floor(n / 100)) + ' Ratus ' + terbilangInt(n % 100);
  else if (n < 2000) hasil = 'Seribu ' + terbilangInt(n - 1000);
  else if (n < 1000000) hasil = terbilangInt(Math.floor(n / 1000)) + ' Ribu ' + terbilangInt(n % 1000);
  else if (n < 1000000000) hasil = terbilangInt(Math.floor(n / 1000000)) + ' Juta ' + terbilangInt(n % 1000000);
  else if (n < 1000000000000) hasil = terbilangInt(Math.floor(n / 1000000000)) + ' Milyar ' + terbilangInt(n % 1000000000);
  return hasil.replace(/\s+/g, ' ').trim();
}

function angkaTerbilang(nilai: number): string {
  return (terbilangInt(nilai) || 'Nol') + ' Rupiah';
}

function RiwayatContent() {
  const searchParams = useSearchParams();
  const initialFilter = (searchParams.get('filter') === 'unmapped'
    ? 'unmapped'
    : searchParams.get('filter') === 'pending'
    ? 'pending'
    : searchParams.get('filter') === 'mapped'
    ? 'mapped'
    : 'all') as RiwayatFilter;

  const { namaKampus, logoUrl } = useCampusBranding();
  const { user } = useAuthStore();

  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState<any[]>([]);
  const [bills, setBills] = useState<any[]>([]);
  const [komponenData, setKomponenData] = useState<any>(null);
  const [paymentMatchOptions, setPaymentMatchOptions] = useState<StudentPaymentMatchOptions | null>(null);
  const [selectedLegacyPayment, setSelectedLegacyPayment] = useState<StudentPaymentMatchPayment | null>(null);
  const [selectedMatchKeys, setSelectedMatchKeys] = useState<string[]>([]);
  const [selectedReceipt, setSelectedReceipt] = useState<any | null>(null);
  const [receiptQrUrl, setReceiptQrUrl] = useState('');

  const [statusFilter, setStatusFilter] = useState<RiwayatFilter>(initialFilter);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilterDrawer, setShowFilterDrawer] = useState(false);
  const [draftStatusFilter, setDraftStatusFilter] = useState<RiwayatFilter>(initialFilter);
  const [draftSearchQuery, setDraftSearchQuery] = useState('');
  const hasActiveFilter = statusFilter !== 'all' || searchQuery.trim().length > 0;

  const {
    register: registerPaymentMatch,
    handleSubmit: handlePaymentMatchSubmit,
    reset: resetPaymentMatchForm,
    formState: { errors: paymentMatchErrors, isSubmitting: submittingPaymentMatch },
  } = useForm<PaymentMatchFormValues>({
    resolver: zodResolver(paymentMatchSchema),
    defaultValues: { to_detail_tagihan_id: 0, alasan: '' },
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [resHistory, resBills, resKomponen, resMatches] = await Promise.all([
        sikeuService.getMyPaymentHistory().catch(() => ({ data: [] })),
        sikeuService.getMyBills().catch(() => ({ data: [] })),
        sikeuService.getMyKomponenPembayaran().catch(() => ({ data: null })),
        sikeuService.getStudentPaymentMatchOptions().catch(() => ({ data: null })),
      ]);
      setPayments(Array.isArray(resHistory.data) ? resHistory.data : []);
      setBills(Array.isArray(resBills.data) ? resBills.data : []);
      setKomponenData(resKomponen?.data ?? null);
      setPaymentMatchOptions(resMatches?.data ?? null);
    } catch {
      toast.error('Gagal memuat riwayat pembayaran mahasiswa.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const kode = selectedReceipt?.kode_transaksi;
    if (!kode) return;
    let cancelled = false;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const verifyUrl = `${origin}/validasi-pembayaran/${encodeURIComponent(kode)}`;
    QRCode.toDataURL(verifyUrl, { margin: 1, width: 120 })
      .then((url: string) => {
        if (!cancelled) setReceiptQrUrl(url);
      })
      .catch(() => {
        if (!cancelled) setReceiptQrUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [selectedReceipt]);

  const studentProfile = bills[0]?.mahasiswa || payments[0]?.mahasiswa || {
    nama: (user as any)?.nama_lengkap || (user as any)?.name || user?.username || '-',
    nim: (user as any)?.nim || user?.username || '-',
    prodi: (user as any)?.program_studi?.nama || (user as any)?.prodi || '-',
    angkatan: (user as any)?.tahun_angkatan || (user as any)?.angkatan || '-',
  };

  const isUnmappedPayment = (p: any) => Boolean(p.is_legacy && !p.has_detail_rincian);

  const counts = useMemo(() => {
    const unmapped = payments.filter(isUnmappedPayment);
    const pending = payments.filter((p) => p.status === 'pending');
    const mapped = payments.filter((p) => !isUnmappedPayment(p));
    const totalNominal = payments
      .filter((p) => p.status !== 'rejected')
      .reduce((s, p) => s + (Number(p.jumlah_bayar) || 0), 0);
    return {
      all: payments.length,
      mapped: mapped.length,
      unmapped: unmapped.length,
      pending: pending.length,
      totalNominal,
    };
  }, [payments]);

  const filteredPayments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return payments.filter((p) => {
      if (statusFilter === 'unmapped' && !isUnmappedPayment(p)) return false;
      if (statusFilter === 'mapped' && isUnmappedPayment(p)) return false;
      if (statusFilter === 'pending' && p.status !== 'pending') return false;
      if (!q) return true;
      const haystack = [
        p.kode_transaksi,
        p.periode_label,
        p.rincian_pembayaran,
        p.catatan_bersih,
        p.channel_bayar,
        ...(Array.isArray(p.details) ? p.details.map((d: any) => `${d.nama_biaya || ''} ${d.keterangan || ''}`) : []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [payments, statusFilter, searchQuery]);

  const openPaymentMatch = (payment: StudentPaymentMatchPayment) => {
    setSelectedLegacyPayment(payment);
    setSelectedMatchKeys([]);
    resetPaymentMatchForm({ to_detail_tagihan_id: 1, alasan: '' });
  };

  const existingMatchDetailOptions = selectedLegacyPayment
    ? (paymentMatchOptions?.tagihan_tujuan ?? []).flatMap((bill) =>
        bill.id === selectedLegacyPayment.tagihan_asal.id
          ? []
          : bill.details
              .filter((detail) => detail.sisa > 0.01)
              .map((detail) => ({
                key: `detail-${detail.id}`,
                kind: 'detail' as const,
                id: detail.id,
                label: `${bill.nomor_tagihan} — ${detail.nama_biaya}`,
                sisa: detail.sisa,
              }))
      )
    : [];

  const unbilledKomponenOptions = selectedLegacyPayment
    ? [...(komponenData?.pembayaran_wajib || []), ...(komponenData?.pembayaran_mendatang || [])]
        .filter((k: any) => k.status_bayar !== 'lunas' && !k.tagihan_id && Number(k.nominal || 0) > 0)
        .map((k: any) => ({
          key: `tarif-${k.setting_tarif_id}`,
          kind: 'tarif' as const,
          id: Number(k.setting_tarif_id),
          label: `${k.nama_biaya || k.nama || 'Komponen'} (Buat Tagihan Otomatis)`,
          sisa: Number(k.nominal || 0),
        }))
    : [];

  const paymentMatchTargetOptions = [...existingMatchDetailOptions, ...unbilledKomponenOptions];
  const totalSelectedMatchSisa = paymentMatchTargetOptions
    .filter((opt) => selectedMatchKeys.includes(opt.key))
    .reduce((sum, opt) => sum + opt.sisa, 0);

  const submitPaymentMatch = handlePaymentMatchSubmit(async (values) => {
    if (!selectedLegacyPayment) return;
    if (selectedMatchKeys.length === 0) {
      toast.error('Pilih minimal 1 komponen tagihan tujuan.');
      return;
    }
    if (totalSelectedMatchSisa + 0.01 < selectedLegacyPayment.jumlah_bayar) {
      toast.error('Total sisa komponen yang dipilih belum mencukupi nominal pembayaran.');
      return;
    }
    try {
      const selectedOpts = paymentMatchTargetOptions.filter((opt) => selectedMatchKeys.includes(opt.key));
      const detailIds: number[] = selectedOpts.filter((opt) => opt.kind === 'detail').map((opt) => opt.id);
      const tarifOpts = selectedOpts.filter((opt) => opt.kind === 'tarif');
      if (tarifOpts.length > 0) {
        const resTagihan = await sikeuService.createTagihanMandiri(tarifOpts.map((opt) => opt.id));
        const createdTagihanId = Number(
          resTagihan.data?.tagihan_id ?? resTagihan.data?.tagihan?.id ?? resTagihan.data?.id ?? 0
        );
        const refreshedOpts = await sikeuService.getStudentPaymentMatchOptions();
        const createdBill = (refreshedOpts.data?.tagihan_tujuan ?? []).find((b) => b.id === createdTagihanId);
        if (createdBill) {
          createdBill.details.forEach((d) => {
            if (!detailIds.includes(d.id)) detailIds.push(d.id);
          });
        }
      }
      if (detailIds.length === 0) {
        toast.error('Gagal menyiapkan rincian tagihan tujuan.');
        return;
      }
      const response = await sikeuService.createStudentPaymentMatch({
        pembayaran_id: selectedLegacyPayment.id,
        to_detail_tagihan_ids: detailIds,
        alasan: values.alasan,
      });
      toast.success(response.message || 'Usulan pencocokan berhasil dikirim.');
      setSelectedLegacyPayment(null);
      setSelectedMatchKeys([]);
      await loadData();
    } catch (error: unknown) {
      toast.error(getApiErrorMessage(error, 'Gagal mengirim usulan pencocokan.'));
    }
  });

  const handleOpenReceipt = (payment: any) => {
    const mhs = payment.mahasiswa || studentProfile;
    setSelectedReceipt({
      kode_transaksi: payment.kode_transaksi,
      nomor_kuitansi: `KWT-${payment.kode_transaksi}`,
      tanggal_bayar: payment.waktu_bayar,
      jumlah_bayar: payment.jumlah_bayar,
      terbilang: angkaTerbilang(payment.jumlah_bayar),
      channel_bayar: payment.channel_bayar,
      periode_label: payment.periode_label,
      rincian_pembayaran: payment.rincian_pembayaran,
      mahasiswa: {
        nama: mhs.nama || mhs.nama_lengkap || studentProfile.nama,
        nim: mhs.nim || studentProfile.nim,
        prodi: mhs.prodi || studentProfile.prodi,
        angkatan: mhs.angkatan || studentProfile.angkatan,
      },
      catatan: payment.catatan || 'Pelunasan Biaya Pendidikan',
    });
  };

  const filterPills: Array<{ key: RiwayatFilter; label: string; count: number; tone: string }> = [
    { key: 'all', label: 'Semua', count: counts.all, tone: 'slate' },
    { key: 'mapped', label: 'Sudah Terpetakan', count: counts.mapped, tone: 'emerald' },
    { key: 'unmapped', label: 'Belum Terpetakan', count: counts.unmapped, tone: 'amber' },
    { key: 'pending', label: 'Menunggu Verifikasi', count: counts.pending, tone: 'indigo' },
  ];

  const riwayatColumns: ColumnDef<any>[] = [
    {
      key: 'kode_transaksi',
      label: 'No. Transaksi',
      render: (p) => <span className="font-mono font-bold text-[#17213a] text-xs">{p.kode_transaksi}</span>,
    },
    {
      key: 'waktu_bayar',
      label: 'Waktu Bayar',
      render: (p) => (
        <div className="text-[#5b677c] whitespace-nowrap">
          <div className="font-semibold text-[#17213a] text-xs">{p.waktu_bayar?.split(' ')[0] || p.waktu_bayar}</div>
          <div className="text-2xs">{p.waktu_bayar?.split(' ')[1] || ''}</div>
        </div>
      ),
    },
    {
      key: 'rincian',
      label: 'Rincian Biaya',
      render: (p) => {
        const unmapped = isUnmappedPayment(p);
        return (
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-[#17213a] text-xs">{p.periode_label || 'Biaya Kuliah'}</span>
              {p.is_legacy && (
                <span className="px-1.5 py-0.5 rounded text-2xs font-bold bg-amber-100 text-amber-800">
                  Migrasi
                </span>
              )}
            </div>
            {Array.isArray(p.details) && p.details.length > 0 ? (
              <ul className="mt-1 space-y-0.5 text-2xs text-[#5b677c] max-w-sm">
                {p.details.map((d: any, dIdx: number) => (
                  <li key={dIdx}>
                    • <span className="font-semibold text-[#17213a]">{d.keterangan || d.nama_biaya}</span>
                    {d.terbayar != null && Number(d.terbayar) > 0 && (
                      <span className="font-mono text-emerald-700 ml-1">({formatRupiah(Number(d.terbayar))})</span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <span className="text-2xs text-[#5b677c] block max-w-sm mt-0.5">
                {p.rincian_pembayaran || p.catatan_bersih || 'Belum memiliki rincian komponen'}
              </span>
            )}
            {unmapped && (
              <span className="inline-block mt-1 text-2xs font-bold text-[#a85400]">
                Belum terpetakan — ajukan cocokkan tagihan
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'channel_bayar',
      label: 'Metode',
      render: (p) => (
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#17213a] bg-slate-100 px-2.5 py-1 rounded-xl text-xs">
          <CreditCard size={13} className="text-[var(--module-primary)]" />
          {p.channel_bayar || 'LOKET_KASIR'}
        </span>
      ),
    },
    {
      key: 'jumlah_bayar',
      label: 'Jumlah',
      align: 'right',
      render: (p) => (
        <span className="font-mono font-bold text-[var(--module-primary)] text-xs tabular-nums">
          {formatRupiah(p.jumlah_bayar)}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      align: 'center',
      render: (p) =>
        p.status === 'pending' ? (
          <span className="px-2.5 py-0.5 rounded-full text-2xs font-bold uppercase bg-amber-100 text-amber-800 inline-flex items-center gap-1">
            <Clock size={12} /> Menunggu
          </span>
        ) : p.status === 'rejected' ? (
          <span className="px-2.5 py-0.5 rounded-full text-2xs font-bold uppercase bg-rose-100 text-rose-800 inline-flex items-center gap-1">
            <X size={12} /> Ditolak
          </span>
        ) : (
          <span className="px-2.5 py-0.5 rounded-full text-2xs font-bold uppercase bg-emerald-100 text-emerald-800 inline-flex items-center gap-1">
            <CheckCircle2 size={12} /> Lunas
          </span>
        ),
    },
    {
      key: 'aksi',
      label: 'Aksi',
      align: 'right',
      render: (p) => {
        const match = paymentMatchOptions?.pembayaran.find((item) => item.id === p.id);
        const items: DropdownMenuItem[] = [];
        if (p.status === 'success') {
          items.push({
            label: 'Cetak Kuitansi',
            icon: <Printer size={14} />,
            onClick: () => handleOpenReceipt(p),
          });
        } else if (p.bukti_bayar_url) {
          items.push({
            label: 'Lihat Bukti',
            icon: <FileText size={14} />,
            onClick: () => {
              window.open(p.bukti_bayar_url, '_blank');
            },
          });
        }
        if (match?.is_eligible) {
          items.push({
            label: 'Cocokkan Tagihan',
            icon: <CheckCircle2 size={14} />,
            onClick: () => openPaymentMatch(match),
          });
        }

        return (
          <div className="flex flex-col items-end gap-1">
            {match?.status_pencocokan === 'pending' && (
              <span className="text-2xs font-bold text-amber-700">Menunggu persetujuan</span>
            )}
            {match?.status_pencocokan === 'approved' && (
              <span className="text-2xs font-bold text-[var(--module-primary)]">Sudah dicocokkan</span>
            )}
            {items.length > 0 ? <DropdownMenu items={items} align="right" /> : <span className="text-2xs text-slate-400">-</span>}
          </div>
        );
      },
    },
  ];

  return (
    <div className="w-full space-y-5 animate-fade-in pb-12">
      {/* Header selaras desain mockup */}
      <section className="bg-gradient-to-br from-[#1a2236] to-[#2a2d5c] rounded-3xl px-6 sm:px-8 py-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-[30px] font-bold tracking-tight leading-tight">
            Riwayat Pembayaran &amp; Kuitansi
          </h1>
          <p className="text-sm text-[#d5dbe8]">
            Pantau status transaksi, cetak kuitansi resmi, dan cocokkan pembayaran migrasi.
          </p>
        </div>
        <Link href="/sikeu/mahasiswa/tagihan">
          <Button
            variant="secondary"
            icon={<ArrowLeft size={16} />}
            className="min-h-[42px] rounded-xl font-bold text-xs bg-white/15 hover:bg-white/25 text-white border border-white/20"
          >
            Tagihan &amp; Bayar
          </Button>
        </Link>
      </section>

      {/* Ringkasan rekonsiliasi 3 kartu (klik untuk filter cepat) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`text-left bg-white border rounded-3xl px-6 py-5 flex flex-col gap-1.5 transition cursor-pointer ${statusFilter === 'all' ? 'border-[var(--module-primary)] ring-1 ring-[var(--module-primary)]/30' : 'border-slate-200 hover:border-slate-300'}`}
        >
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Total Tercatat</span>
          <span className="text-[26px] font-bold text-slate-900 tabular-nums leading-tight">
            {counts.all} transaksi
          </span>
          <span className="text-xs text-slate-500 font-mono">{formatRupiah(counts.totalNominal)}</span>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('mapped')}
          className={`text-left bg-white border rounded-3xl px-6 py-5 flex flex-col gap-1.5 transition cursor-pointer ${statusFilter === 'mapped' ? 'border-[var(--module-primary)] ring-1 ring-[var(--module-primary)]/30' : 'border-slate-200 hover:border-slate-300'}`}
        >
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Sudah Terpetakan</span>
          <span className="text-[26px] font-bold text-emerald-700 tabular-nums leading-tight">
            {counts.mapped} transaksi
          </span>
          <span className="text-xs text-slate-500">Sudah terhubung ke rincian komponen</span>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('unmapped')}
          className={`text-left rounded-3xl px-6 py-5 flex flex-col gap-1.5 border transition cursor-pointer ${
            statusFilter === 'unmapped'
              ? 'bg-amber-50 border-amber-500 ring-1 ring-amber-400/40'
              : counts.unmapped > 0
              ? 'bg-amber-50/70 border-amber-200 hover:border-amber-300'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">Belum Terpetakan</span>
          <span className={`text-[26px] font-bold tabular-nums leading-tight ${counts.unmapped > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
            {counts.unmapped} transaksi
          </span>
          <span className="text-xs text-slate-500">
            {counts.unmapped > 0 ? 'Klik kartu ini untuk mengecek' : 'Seluruh transaksi sudah sesuai'}
          </span>
        </button>
      </div>

      {/* Konten utama + tombol Filter Drawer */}
      <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold text-slate-600">
            Menampilkan <strong>{filteredPayments.length}</strong> dari <strong>{counts.all}</strong> transaksi
            {hasActiveFilter ? ' (terfilter)' : ''}
          </p>
          <div className="flex items-center gap-2">
            {hasActiveFilter && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                icon={<RotateCcw size={14} />}
                onClick={() => {
                  setStatusFilter('all');
                  setSearchQuery('');
                }}
                className="text-xs font-bold"
              >
                Reset
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<Filter size={15} />}
              onClick={() => {
                setDraftStatusFilter(statusFilter);
                setDraftSearchQuery(searchQuery);
                setShowFilterDrawer(true);
              }}
              className={`text-xs font-bold ${hasActiveFilter ? 'border-[var(--module-primary)] text-[var(--module-primary)]' : ''}`}
            >
              Filter
            </Button>
          </div>
        </div>

        {counts.unmapped > 0 && statusFilter !== 'unmapped' && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
            <div className="flex items-center gap-2">
              <AlertCircle size={16} className="text-amber-700 shrink-0" />
              <span>
                Terdapat <strong>{counts.unmapped} pembayaran migrasi</strong> yang belum terpetakan ke komponen biaya.
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setStatusFilter('unmapped')}
              className="text-xs font-bold border-amber-300 bg-white text-amber-900"
            >
              Tampilkan Belum Terpetakan
            </Button>
          </div>
        )}

        <DataTable
          columns={riwayatColumns}
          data={filteredPayments}
          isLoading={loading}
          keyExtractor={(row, idx) => row.id ?? idx}
          rowClassName={(row) => (isUnmappedPayment(row) ? 'bg-amber-50/40 hover:bg-amber-50/70' : '')}
          emptyMessage="Tidak ada transaksi yang cocok dengan filter ini."
        />
      </section>

      {/* Modal Usulan Pencocokan Pembayaran */}
      <Modal
        isOpen={!!selectedLegacyPayment}
        onClose={() => !submittingPaymentMatch && setSelectedLegacyPayment(null)}
        title="Usulkan Pencocokan Pembayaran"
        size="lg"
      >
        {selectedLegacyPayment && (
          <form onSubmit={submitPaymentMatch} noValidate className="space-y-4">
            <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-4 text-xs">
              <p className="font-bold text-indigo-950">Transaksi {selectedLegacyPayment.kode_transaksi}</p>
              <p className="mt-1 text-indigo-900">
                Tagihan asal {selectedLegacyPayment.tagihan_asal.nomor_tagihan} ·{' '}
                {selectedLegacyPayment.waktu_bayar ? formatDateTime(selectedLegacyPayment.waktu_bayar) : '-'} ·{' '}
                <strong>{formatRupiah(selectedLegacyPayment.jumlah_bayar)}</strong>
              </p>
            </div>

            {paymentMatchTargetOptions.length > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Pilih Komponen Tagihan Tujuan *</span>
                  <span className={totalSelectedMatchSisa + 0.01 >= selectedLegacyPayment.jumlah_bayar ? 'text-emerald-700' : 'text-amber-700'}>
                    Terpilih: {formatRupiah(totalSelectedMatchSisa)} / {formatRupiah(selectedLegacyPayment.jumlah_bayar)}
                  </span>
                </div>
                <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                  {paymentMatchTargetOptions.map((opt) => {
                    const checked = selectedMatchKeys.includes(opt.key);
                    return (
                      <label
                        key={opt.key}
                        className={`flex items-center justify-between gap-3 px-3 py-2.5 text-xs cursor-pointer ${checked ? 'bg-primary-50/70' : 'hover:bg-slate-50'}`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Checkbox
                            id={`match-${opt.key}`}
                            checked={checked}
                            onChange={(e) => {
                              setSelectedMatchKeys((prev) =>
                                e.target.checked ? [...prev, opt.key] : prev.filter((k) => k !== opt.key)
                              );
                            }}
                          />
                          <span className="font-medium text-slate-800">{opt.label}</span>
                        </span>
                        <span className="font-semibold text-slate-700 whitespace-nowrap">
                          {formatRupiah(opt.sisa)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                Belum ada komponen tagihan yang belum lunas.
              </p>
            )}

            <Textarea
              label="Alasan pengajuan *"
              required
              rows={4}
              placeholder="Jelaskan mengapa pembayaran ini perlu dipasangkan ke tagihan tersebut."
              {...registerPaymentMatch('alasan')}
              error={paymentMatchErrors.alasan?.message}
            />

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <Button type="button" variant="outline" onClick={() => setSelectedLegacyPayment(null)} disabled={submittingPaymentMatch}>
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={submittingPaymentMatch}
                disabled={
                  paymentMatchTargetOptions.length === 0 ||
                  selectedMatchKeys.length === 0 ||
                  totalSelectedMatchSisa + 0.01 < selectedLegacyPayment.jumlah_bayar
                }
              >
                Kirim Usulan
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Kuitansi Resmi dengan QR Verifikasi */}
      {selectedReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto print:fixed print:inset-0 print:z-[9999] print:bg-white print:p-0 print:overflow-visible print:block">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6 print:max-w-none print:max-h-none print:overflow-visible print:rounded-none print:shadow-none print:p-0">
            <div className="flex items-center justify-between border-b pb-4 print:hidden">
              <div className="flex items-center gap-2">
                <span className="badge badge-green font-bold">Kuitansi Pembayaran Lunas</span>
                <span className="text-xs text-slate-500 font-mono">{selectedReceipt.kode_transaksi}</span>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="primary" size="sm" icon={<Printer size={15} />} onClick={() => window.print()} className="text-xs font-bold">
                  Cetak Kuitansi
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedReceipt(null)}>
                  Tutup
                </Button>
              </div>
            </div>

            <div className="printable-document">
              <div className="p-6 sm:p-8 border-2 border-slate-900 rounded-xl bg-white space-y-5 text-slate-900 relative overflow-hidden">
                <div className="border-b-2 border-slate-900 pb-3 flex justify-between items-start">
                  <div className="flex items-start gap-3">
                    {logoUrl && <img src={logoUrl} alt={namaKampus} className="w-11 h-11 object-contain shrink-0" />}
                    <div>
                      <h3 className="font-extrabold text-base uppercase text-slate-900">{namaKampus}</h3>
                      <h4 className="font-bold text-xs text-slate-700 uppercase">KUITANSI PEMBAYARAN BIAYA PENDIDIKAN</h4>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-mono font-bold text-slate-900">{selectedReceipt.nomor_kuitansi}</div>
                    <div className="text-[10px] text-slate-500">Tgl: {selectedReceipt.tanggal_bayar}</div>
                  </div>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="grid grid-cols-12 gap-2 py-1 border-b border-slate-200">
                    <span className="col-span-4 text-slate-500 font-semibold">Telah Terima Dari:</span>
                    <span className="col-span-8 font-bold text-slate-900">
                      {selectedReceipt.mahasiswa?.nama} ({selectedReceipt.mahasiswa?.nim})
                    </span>
                  </div>
                  <div className="grid grid-cols-12 gap-2 py-1 border-b border-slate-200">
                    <span className="col-span-4 text-slate-500 font-semibold">Uang Sejumlah:</span>
                    <span className="col-span-8 italic font-bold text-slate-900">&quot;{selectedReceipt.terbilang}&quot;</span>
                  </div>
                  <div className="grid grid-cols-12 gap-2 py-1 border-b border-slate-200">
                    <span className="col-span-4 text-slate-500 font-semibold">Untuk Pembayaran:</span>
                    <span className="col-span-8 font-semibold text-slate-800">
                      {selectedReceipt.periode_label} — {selectedReceipt.rincian_pembayaran || selectedReceipt.catatan}
                    </span>
                  </div>
                  <div className="grid grid-cols-12 gap-2 py-1 border-b border-slate-200">
                    <span className="col-span-4 text-slate-500 font-semibold">Metode &amp; Referensi:</span>
                    <span className="col-span-8 font-mono">{selectedReceipt.channel_bayar} · {selectedReceipt.kode_transaksi}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 items-end pt-3 gap-4">
                  <div className="bg-slate-900 text-white p-3.5 rounded-xl print:bg-slate-100 print:text-slate-900 print:border-2 print:border-slate-900">
                    <div className="text-[10px] text-slate-300 font-bold uppercase print:text-slate-600">Jumlah Terbayar:</div>
                    <div className="font-mono text-xl font-black text-amber-300 print:text-slate-900">
                      {formatRupiah(selectedReceipt.jumlah_bayar)}
                    </div>
                  </div>
                  <div className="text-right">
                    {receiptQrUrl && (
                      <div className="flex flex-col items-end">
                        <img src={receiptQrUrl} alt="QR Code Verifikasi" className="w-20 h-20 rounded border border-slate-200" />
                        <span className="text-[9px] font-mono text-slate-400 mt-1">Scan QR verifikasi keaslian</span>
                      </div>
                    )}
                    <div className="mt-2 border-t border-slate-800 font-bold text-slate-900 pt-1 text-xs">
                      Petugas Keuangan SIKEU
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Slide-Out Filter Drawer */}
      <Drawer
        open={showFilterDrawer}
        onClose={() => setShowFilterDrawer(false)}
        title="Filter & Pencarian Riwayat"
        width="400px"
        footer={
          <div className="flex items-center justify-between gap-3 w-full">
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={<RotateCcw size={14} />}
              onClick={() => {
                setDraftStatusFilter('all');
                setDraftSearchQuery('');
                setStatusFilter('all');
                setSearchQuery('');
                setShowFilterDrawer(false);
              }}
            >
              Reset Filter
            </Button>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowFilterDrawer(false)}>
                Batal
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                icon={<Filter size={14} />}
                onClick={() => {
                  setStatusFilter(draftStatusFilter);
                  setSearchQuery(draftSearchQuery);
                  setShowFilterDrawer(false);
                }}
              >
                Terapkan
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <Input
            label="Kata Kunci Pencarian"
            value={draftSearchQuery}
            onChange={(e) => setDraftSearchQuery(e.target.value)}
            placeholder="No. transaksi, periode, atau keterangan..."
            prefixIcon={<Search size={15} className="text-slate-400" />}
          />
          <Select
            label="Status Pemetaan / Transaksi"
            value={draftStatusFilter}
            onChange={(v: any) =>
              setDraftStatusFilter((typeof v === 'object' && v?.target ? v.target.value : String(v)) as RiwayatFilter)
            }
            options={filterPills.map((p) => ({
              value: p.key,
              label: `${p.label} (${p.count})`,
            }))}
          />
        </div>
      </Drawer>
    </div>
  );
}

export default function StudentRiwayatPage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-500">Memuat riwayat pembayaran...</div>}>
      <RiwayatContent />
    </Suspense>
  );
}
