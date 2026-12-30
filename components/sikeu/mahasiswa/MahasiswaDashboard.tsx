'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Upload,
  Landmark,
  Copy,
  ArrowRight,
  FileText,
  Receipt,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { formatDate, formatRupiah } from '@/lib/utils';
import { sikeuService } from '@/services/sikeu.service';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/Button';

export default function MahasiswaDashboard() {
  const { user, hasPermission } = useAuth();
  const canReadPengajuan = hasPermission('sikeu.pengajuan.read');
  const canCreatePengajuan = hasPermission('sikeu.pengajuan.create');
  const [loading, setLoading] = useState(true);
  const [bills, setBills] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [rekening, setRekening] = useState<any[]>([]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [resBills, resHistory, resKas] = await Promise.all([
          sikeuService.getMyBills(),
          sikeuService.getMyPaymentHistory().catch(() => ({ data: [] })),
          sikeuService.getUnitKasList().catch(() => ({ data: [] })),
        ]);
        if (Array.isArray((resBills as any)?.data)) setBills((resBills as any).data);
        if (Array.isArray((resHistory as any)?.data)) setPayments((resHistory as any).data);
        const kas = Array.isArray((resKas as any)?.data) ? (resKas as any).data : [];
        setRekening(kas.filter((u: any) => u.status !== false && ['tunai', 'bank_manual'].includes(u.kanal || 'bank_manual')));
      } catch {
        toast.error('Gagal memuat dashboard keuangan');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const stats = useMemo(() => {
    const berjalan = bills.filter((b) => b.status !== 'lunas' && b.status !== 'batal');
    return {
      sisa: berjalan.reduce((s, b) => s + (Number(b.sisa_bayar) || 0), 0),
      terbayar: bills.reduce((s, b) => s + (Number(b.total_bayar) || 0), 0),
      lunas: bills.filter((b) => b.status === 'lunas').length,
      pending: payments.filter((p) => p.status === 'pending').length,
      berjalan,
    };
  }, [bills, payments]);

  const nama = (user as any)?.nama_lengkap || (user as any)?.name || user?.username || 'Mahasiswa';
  const nim = (user as any)?.nim || user?.username || '-';

  const copyRek = (norek: string) => {
    navigator.clipboard.writeText(norek);
    toast.success('Nomor rekening disalin');
  };

  return (
    <div className="w-full space-y-5 animate-fade-in pb-8">
      {/* Header selaras desain Beranda */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[30px] font-bold text-[#17213a] tracking-tight leading-tight">
            Keuangan Saya
          </h1>
          <p className="text-xs sm:text-sm text-[#5b677c] mt-1">
            {nama} · NIM <span className="font-mono font-semibold">{nim}</span>
          </p>
        </div>
        <Link href="/sikeu/mahasiswa/tagihan">
          <Button
            variant="primary"
            icon={<CreditCard size={16} />}
            className="min-h-[44px] px-5 rounded-xl bg-[var(--module-primary)] hover:opacity-90 border-none text-white font-bold text-sm shadow-xs"
          >
            Bayar Tagihan
          </Button>
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="p-6 rounded-3xl bg-white border border-[#e1e6ee] animate-pulse space-y-3">
              <div className="h-3 bg-slate-100 rounded w-1/2" />
              <div className="h-8 bg-slate-100 rounded w-3/4" />
              <div className="h-3 bg-slate-100 rounded w-2/3" />
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* 3 KPI Cards sesuai mockup */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <section className="bg-white border border-[#e1e6ee] rounded-3xl px-6 py-5 flex flex-col gap-2">
              <span className="text-xs font-bold text-[#5b677c] uppercase tracking-wide">
                Sisa Tagihan Berjalan
              </span>
              <span className="text-[28px] font-bold text-[#c8093f] tabular-nums leading-tight">
                {formatRupiah(stats.sisa)}
              </span>
              <span className="text-xs text-[#5b677c]">
                {stats.berjalan.length} tagihan belum lunas
              </span>
            </section>

            <section className="bg-white border border-[#e1e6ee] rounded-3xl px-6 py-5 flex flex-col gap-2">
              <span className="text-xs font-bold text-[#5b677c] uppercase tracking-wide">
                Total Telah Dibayar
              </span>
              <span className="text-[28px] font-bold text-[var(--module-primary)] tabular-nums leading-tight">
                {formatRupiah(stats.terbayar)}
              </span>
              <span className="text-xs text-[#5b677c]">
                {stats.lunas} tagihan lunas
              </span>
            </section>

            <section className="bg-white border border-[#e1e6ee] rounded-3xl px-6 py-5 flex flex-col gap-2">
              <span className="text-xs font-bold text-[#5b677c] uppercase tracking-wide">
                Menunggu Verifikasi
              </span>
              <span className="text-[28px] font-bold text-[#a85400] tabular-nums leading-tight">
                {stats.pending} bukti
              </span>
              <span className="text-xs text-[#5b677c]">
                Transfer manual belum divalidasi
              </span>
            </section>
          </div>

          {/* Tagihan Berjalan */}
          <section className="bg-white border border-[#e1e6ee] rounded-3xl px-6 py-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#17213a] flex items-center gap-2">
                <FileText size={18} className="text-[var(--module-primary)]" />
                Tagihan Berjalan
              </h2>
              <Link
                href="/sikeu/mahasiswa/tagihan"
                className="text-xs font-semibold text-[var(--module-primary)] hover:opacity-80 flex items-center gap-1"
              >
                Kelola tagihan <ArrowRight size={13} />
              </Link>
            </div>

            {stats.berjalan.length === 0 ? (
              <p className="text-sm text-[var(--module-primary)] font-semibold flex items-center gap-2 py-2">
                <CheckCircle2 size={16} /> Semua tagihan lunas. Terima kasih!
              </p>
            ) : (
              <div className="space-y-2.5">
                {stats.berjalan.slice(0, 5).map((b: any) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 rounded-2xl px-4 py-3.5 hover:border-slate-300 transition"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-[#17213a]">
                        {b.periode_label || b.nomor_tagihan}{' '}
                        <span className="text-[#5b677c] font-normal">·</span>{' '}
                        <span className="text-[#5b677c] font-normal">Sisa </span>
                        <strong className="text-[#c8093f] tabular-nums">{formatRupiah(b.sisa_bayar || 0)}</strong>
                      </p>
                      <p className="text-xs text-[#5b677c] font-mono">
                        {b.nomor_tagihan}
                        {b.jatuh_tempo ? ` · Batas ${b.jatuh_tempo}` : ''}
                      </p>
                    </div>
                    <Link href="/sikeu/mahasiswa/tagihan">
                      <Button
                        variant="primary"
                        size="sm"
                        className="min-h-[40px] px-5 rounded-xl bg-[var(--module-primary)] hover:opacity-90 border-none text-white font-bold text-xs"
                      >
                        Bayar
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Pembayaran Terakhir */}
          <section className="bg-white border border-[#e1e6ee] rounded-3xl px-6 py-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#17213a] flex items-center gap-2">
                <Receipt size={18} className="text-[var(--module-primary)]" />
                Pembayaran Terakhir
              </h2>
              <Link
                href="/sikeu/mahasiswa/riwayat"
                className="text-xs font-semibold text-[var(--module-primary)] hover:opacity-80 flex items-center gap-1"
              >
                Semua riwayat <ArrowRight size={13} />
              </Link>
            </div>

            {payments.length === 0 ? (
              <p className="text-sm text-[#5b677c] py-2">Belum ada pembayaran tercatat.</p>
            ) : (
              <div className="space-y-2.5">
                {payments.slice(0, 5).map((p: any) => {
                  const statusLabel =
                    p.status === 'pending'
                      ? 'Menunggu'
                      : p.status === 'rejected'
                      ? 'Ditolak'
                      : 'Lunas';
                  const statusColor =
                    p.status === 'pending'
                      ? 'text-[#a85400]'
                      : p.status === 'rejected'
                      ? 'text-[#c8093f]'
                      : 'text-[var(--module-primary)]';
                  const rawDate = p.waktu_bayar ? String(p.waktu_bayar).split(' ')[0] : '';
                  const dateLabel = rawDate ? formatDate(rawDate) : '-';
                  return (
                    <Link
                      key={p.id}
                      href="/sikeu/mahasiswa/riwayat"
                      className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 rounded-2xl px-4 py-3 hover:border-slate-300 transition"
                    >
                      <span className="text-sm text-[#17213a]">
                        {dateLabel} · <span className="text-[#5b677c]">{p.channel_bayar || p.unit_kas_nama || 'Nontunai'}</span>
                      </span>
                      <span className="text-sm font-semibold text-[#17213a] tabular-nums inline-flex items-center gap-2">
                        {formatRupiah(p.jumlah_bayar)}
                        <span className={`inline-flex items-center gap-1 text-xs font-bold ${statusColor}`}>
                          {p.status === 'pending' ? (
                            <Clock size={12} />
                          ) : p.status === 'rejected' ? null : (
                            <CheckCircle2 size={12} />
                          )}
                          · {statusLabel}
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {/* Rekening Transfer Manual (ringkas) */}
          {rekening.length > 0 && (
            <section className="bg-white border border-[#e1e6ee] rounded-3xl px-6 py-5 space-y-3">
              <h2 className="text-sm font-bold text-[#17213a] flex items-center gap-2">
                <Landmark size={16} className="text-indigo-600" />
                Rekening Transfer Manual
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {rekening.map((r: any) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-50 border border-[#e1e6ee] rounded-2xl"
                  >
                    <div>
                      <p className="font-bold text-[#17213a] text-xs">{r.nama_kas}</p>
                      <p className="font-mono text-xs text-[#5b677c]">
                        {r.bank_account_number || '-'} a.n. {r.bank_account_name || '-'}
                      </p>
                    </div>
                    {r.bank_account_number && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        icon={<Copy size={13} />}
                        onClick={() => copyRek(r.bank_account_number)}
                        className="text-xs font-bold"
                      >
                        Salin
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              <p className="text-2xs text-[#5b677c] flex items-center gap-1.5">
                <Upload size={12} /> Setelah transfer, unggah bukti melalui menu Tagihan &amp; Bayar.
              </p>
            </section>
          )}

          {/* Pengajuan Operasional (jika berwenang) */}
          {(canReadPengajuan || canCreatePengajuan) && (
            <section className="bg-white border border-[#e1e6ee] rounded-3xl px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-[#17213a]">Pengajuan Operasional</h2>
                <p className="text-xs text-[#5b677c] mt-0.5">
                  {canReadPengajuan
                    ? 'Pantau status pengajuan operasional milik Anda.'
                    : 'Ajukan kebutuhan operasional sesuai hak akses Anda.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {canReadPengajuan && (
                  <Link href="/sikeu/pengajuan">
                    <Button variant="outline" className="font-bold min-h-[38px] text-xs">
                      Pengajuan Saya
                    </Button>
                  </Link>
                )}
                {canCreatePengajuan && (
                  <Link href="/sikeu/pengajuan/create">
                    <Button variant="primary" className="font-bold min-h-[38px] text-xs">
                      Buat Pengajuan
                    </Button>
                  </Link>
                )}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
