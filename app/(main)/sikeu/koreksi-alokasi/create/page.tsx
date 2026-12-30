'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Trash2, Calculator, Send, CheckCircle2, ListChecks, Layers } from 'lucide-react';
import toast from 'react-hot-toast';
import { sikeuService } from '@/services/sikeu.service';
import type {
  KoreksiAlokasiDetailInput,
  KoreksiAlokasiKonsolidasi,
  KoreksiAlokasiSimulasi,
} from '@/types/sikeu.types';
import { formatRupiah } from '@/lib/utils';
import { PageHeader } from '@/components/layout/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { AsyncSelect } from '@/components/ui/AsyncSelect';
import { Checkbox } from '@/components/ui/Checkbox';

interface ChecklistKomponenTarif {
  setting_tarif_id: number;
  master_biaya_id: number;
  kode: string;
  nama: string;
  nominal: number;
  semester?: number | null;
  cakupan: string;
  is_sudah_terbayar?: boolean;
  status_bayar?: 'lunas' | 'sebagian' | 'belum_bayar';
  nominal_terbayar?: number;
  nomor_tagihan_terbayar?: string | null;
  checked: boolean;
  nominalTagihan: number;
  nominalDialihkan: number;
}

interface ChecklistExistingTarget {
  tagihan_id: number;
  nomor_tagihan: string;
  semester?: number | null;
  status: string;
  sisa: number;
  rincianLabel: string;
  checked: boolean;
  nominalDialihkan: number;
}

const rencanaItemSchema = z
  .object({
    from_tagihan_id: z.number({ error: 'Tagihan asal wajib dipilih' }).int().positive(),
    to_tagihan_id: z.number({ error: 'Tagihan tujuan wajib dipilih' }).int().positive(),
    nominal_dialihkan: z.number({ error: 'Nominal wajib diisi' }).positive('Nominal harus lebih dari 0'),
  })
  .refine((v) => v.from_tagihan_id !== v.to_tagihan_id, {
    message: 'Tagihan asal dan tujuan tidak boleh sama',
    path: ['to_tagihan_id'],
  });

const createKoreksiSchema = z.object({
  mahasiswa_id: z.number({ error: 'Mahasiswa wajib dipilih' }).int().positive('Pilih mahasiswa terlebih dahulu'),
  alasan: z.string().min(10, 'Alasan wajib diisi minimal 10 karakter'),
  referensi: z.string().optional(),
  buat_tagihan_kekurangan: z.boolean(),
  details: z.array(rencanaItemSchema),
});

type CreateKoreksiValues = z.infer<typeof createKoreksiSchema>;

export default function CreateKoreksiPage() {
  const router = useRouter();
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('sikeu.tagihan.create');

  const [mode, setMode] = useState<'checklist' | 'manual'>('checklist');
  const [konsolidasi, setKonsolidasi] = useState<KoreksiAlokasiKonsolidasi | null>(null);
  const [loadingKonsolidasi, setLoadingKonsolidasi] = useState(false);

  // Mode Checklist
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [existingTargets, setExistingTargets] = useState<ChecklistExistingTarget[]>([]);
  const [tarifTargets, setTarifTargets] = useState<ChecklistKomponenTarif[]>([]);

  // Mode Manual (multi-sumber)
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [nominal, setNominal] = useState('');
  const [rencanaError, setRencanaError] = useState<string | null>(null);

  const [simulasi, setSimulasi] = useState<KoreksiAlokasiSimulasi | null>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    control,
    formState: { errors },
  } = useForm<CreateKoreksiValues>({
    resolver: zodResolver(createKoreksiSchema),
    defaultValues: { mahasiswa_id: 0, alasan: '', referensi: '', buat_tagihan_kekurangan: true, details: [] },
  });

  const { fields, append, remove, replace } = useFieldArray({ control, name: 'details' });

  const loadMahasiswaOptions = async (q: string) => {
    if (!q || q.length < 2) return [];
    try {
      const res = await sikeuService.searchMahasiswa(q);
      const list = Array.isArray(res?.data) ? res.data : [];
      return list.map((m: any) => ({
        value: m.mahasiswa_id ?? m.id,
        label: `${m.nim ?? '-'} — ${m.nama_mahasiswa ?? m.nama ?? '-'}`,
      }));
    } catch {
      return [];
    }
  };

  const muatKonsolidasi = async (id: number) => {
    setLoadingKonsolidasi(true);
    try {
      const [resKons, resTarif] = await Promise.all([
        sikeuService.getKoreksiAlokasiKonsolidasi({ mahasiswa_id: id }),
        sikeuService.getPembayaranMahasiswaTarifMahasiswa({ mahasiswa_id: id }),
      ]);
      const dataKons = resKons?.data ?? null;
      setKonsolidasi(dataKons);
      replace([]);
      setSimulasi(null);

      const tagihanList = dataKons?.tagihan ?? [];
      const sources = tagihanList.filter((t: any) => Number(t.tersedia_dialihkan) > 0 && t.status !== 'batal');
      setSelectedSourceId(sources.length > 0 ? String(sources[0].id) : '');

      setExistingTargets(
        tagihanList
          .filter((t: any) => Number(t.sisa) > 0 && t.status !== 'batal')
          .map((t: any) => ({
            tagihan_id: t.id,
            nomor_tagihan: t.nomor_tagihan,
            semester: t.semester,
            status: t.status,
            sisa: Number(t.sisa),
            rincianLabel: (t.rincian ?? []).map((r: any) => r.nama_biaya).join(', '),
            checked: false,
            nominalDialihkan: Number(t.sisa),
          }))
      );

      const tarifItems = Array.isArray(resTarif?.data?.komponen_tarif) ? resTarif.data.komponen_tarif : [];
      setTarifTargets(
        tarifItems.map((it: any) => ({
          ...it,
          checked: false,
          nominalTagihan: Number(it.nominal || 0),
          nominalDialihkan: Number(it.nominal || 0),
        }))
      );
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'Gagal memuat tagihan & tarif mahasiswa');
    } finally {
      setLoadingKonsolidasi(false);
    }
  };

  const selectedSource = useMemo(() => {
    if (!selectedSourceId) return null;
    return (konsolidasi?.tagihan ?? []).find((t) => String(t.id) === String(selectedSourceId)) ?? null;
  }, [konsolidasi, selectedSourceId]);

  const danaTersedia = Number(selectedSource?.tersedia_dialihkan || 0);

  const checklistDetails = useMemo<KoreksiAlokasiDetailInput[]>(() => {
    const srcId = Number(selectedSourceId);
    if (!srcId) return [];

    const fromExisting: KoreksiAlokasiDetailInput[] = existingTargets
      .filter((t) => t.checked && t.tagihan_id !== srcId && t.nominalDialihkan > 0)
      .map((t) => ({
        from_tagihan_id: srcId,
        to_tagihan_id: t.tagihan_id,
        nominal_dialihkan: Number(t.nominalDialihkan),
      }));

    const fromTarif: KoreksiAlokasiDetailInput[] = tarifTargets
      .filter((t) => t.checked && !t.is_sudah_terbayar && t.nominalDialihkan > 0)
      .map((t) => ({
        from_tagihan_id: srcId,
        to_tagihan_id: null,
        to_master_biaya_id: t.master_biaya_id,
        to_nominal_tagihan: Number(t.nominalTagihan || t.nominalDialihkan),
        to_semester: t.semester ?? null,
        nominal_dialihkan: Number(t.nominalDialihkan),
      }));

    return [...fromExisting, ...fromTarif];
  }, [selectedSourceId, existingTargets, tarifTargets]);

  const totalChecklistDialihkan = useMemo(
    () => checklistDetails.reduce((s, d) => s + Number(d.nominal_dialihkan || 0), 0),
    [checklistDetails]
  );

  const totalChecklistTagihanTujuan = useMemo(() => {
    const srcId = Number(selectedSourceId);
    const existingSum = existingTargets
      .filter((t) => t.checked && t.tagihan_id !== srcId)
      .reduce((s, t) => s + Number(t.sisa || 0), 0);
    const newSum = tarifTargets
      .filter((t) => t.checked && !t.is_sudah_terbayar)
      .reduce((s, t) => s + Number(t.nominalTagihan || 0), 0);
    return existingSum + newSum;
  }, [selectedSourceId, existingTargets, tarifTargets]);

  const sisaDiAsal = Math.max(0, danaTersedia - totalChecklistDialihkan);
  const melebihiDanaAsal = totalChecklistDialihkan > danaTersedia + 0.01;
  const kekuranganTujuan = Math.max(0, totalChecklistTagihanTujuan - totalChecklistDialihkan);

  const sisaDanaSekarang = () => Math.max(0, danaTersedia - totalChecklistDialihkan);

  const toggleExistingTarget = (tagihanId: number) => {
    setSimulasi(null);
    setExistingTargets((prev) => {
      const target = prev.find((x) => x.tagihan_id === tagihanId);
      if (!target) return prev;
      const willCheck = !target.checked;
      const sisaDana = sisaDanaSekarang();
      const autoNominal = sisaDana > 0 ? Math.min(target.sisa, sisaDana) : target.sisa;
      return prev.map((x) =>
        x.tagihan_id === tagihanId
          ? { ...x, checked: willCheck, nominalDialihkan: willCheck ? autoNominal : x.nominalDialihkan }
          : x
      );
    });
  };

  const toggleTarifTarget = (idx: number) => {
    setSimulasi(null);
    setTarifTargets((prev) => {
      const item = prev[idx];
      if (!item || item.is_sudah_terbayar) return prev;
      const willCheck = !item.checked;
      const sisaDana = sisaDanaSekarang();
      const autoNominal = sisaDana > 0 ? Math.min(item.nominalTagihan, sisaDana) : item.nominalTagihan;
      return prev.map((x, i) =>
        i === idx
          ? { ...x, checked: willCheck, nominalDialihkan: willCheck ? autoNominal : x.nominalDialihkan }
          : x
      );
    });
  };

  const tambahRencana = () => {
    const parsed = rencanaItemSchema.safeParse({
      from_tagihan_id: Number(fromId),
      to_tagihan_id: Number(toId),
      nominal_dialihkan: Number(nominal),
    });
    if (!parsed.success) {
      setRencanaError(parsed.error.issues[0]?.message ?? 'Rencana tidak valid');
      return;
    }
    setRencanaError(null);
    append(parsed.data);
    setNominal('');
    setSimulasi(null);
  };

  const getActiveDetails = (): KoreksiAlokasiDetailInput[] =>
    mode === 'checklist' ? checklistDetails : getValues('details');

  const hitungSimulasi = async () => {
    const details = getActiveDetails();
    if (details.length === 0) {
      toast.error('Pilih minimal 1 tagihan atau komponen tujuan terlebih dahulu');
      return;
    }
    setSimLoading(true);
    try {
      const res = await sikeuService.simulateKoreksiAlokasi({ details });
      setSimulasi(res?.data ?? null);
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'Simulasi gagal dihitung');
    } finally {
      setSimLoading(false);
    }
  };

  const onSubmit = async (values: CreateKoreksiValues) => {
    const details = getActiveDetails();
    if (details.length === 0) {
      toast.error('Pilih minimal 1 tagihan atau komponen tujuan terlebih dahulu');
      return;
    }
    if (mode === 'checklist' && melebihiDanaAsal) {
      toast.error('Total nominal dialihkan melebihi dana tersedia di tagihan asal');
      return;
    }

    setSubmitting(true);
    try {
      const res = await sikeuService.createKoreksiAlokasiDraft({
        alasan: values.alasan,
        referensi: values.referensi || undefined,
        buat_tagihan_kekurangan: values.buat_tagihan_kekurangan,
        details,
      });
      toast.success('Draft koreksi berhasil dibuat dan menunggu persetujuan');
      const id = (res?.data as any)?.id;
      router.push(id ? `/sikeu/koreksi-alokasi/${id}` : '/sikeu/koreksi-alokasi');
    } catch (e: any) {
      toast.error(e?.response?.data?.message || 'Gagal membuat draft koreksi');
    } finally {
      setSubmitting(false);
    }
  };

  const sourceOptions = (konsolidasi?.tagihan ?? [])
    .filter((t) => Number(t.tersedia_dialihkan) > 0 && t.status !== 'batal')
    .map((t) => ({
      value: String(t.id),
      label: `${t.nomor_tagihan} — tersedia ${formatRupiah(t.tersedia_dialihkan)} (${t.rincian?.map((r) => r.nama_biaya).join(', ') || t.status})`,
    }));

  const tagihanOptions = (konsolidasi?.tagihan ?? []).map((t) => ({
    value: String(t.id),
    label: `${t.nomor_tagihan} — sisa ${formatRupiah(t.sisa)} (${t.status})`,
  }));

  const filteredExistingTargets = existingTargets.filter((t) => String(t.tagihan_id) !== String(selectedSourceId));
  const paidTarifCount = tarifTargets.filter((t) => t.is_sudah_terbayar).length;

  return (
    <div className="w-full space-y-4 pb-12">
      <PageHeader
        title="Buat Koreksi Alokasi"
        description="Alihkan dana terbayar ke satu atau lebih tagihan/komponen tujuan melalui alur Draft → Setujui → Terapkan."
        backUrl="/sikeu/koreksi-alokasi"
      />

      <div className="card">
        <div className="card-body space-y-5">
          <div>
            <AsyncSelect
              label="Mahasiswa (cari NIM / nama)"
              placeholder="Ketik minimal 2 huruf..."
              loadOptions={loadMahasiswaOptions}
              error={errors.mahasiswa_id?.message}
              onChange={(opt: any) => {
                const id = Number(opt?.value);
                setValue('mahasiswa_id', Number.isFinite(id) && id > 0 ? id : 0);
                if (id > 0) {
                  muatKonsolidasi(id);
                } else {
                  setKonsolidasi(null);
                  setExistingTargets([]);
                  setTarifTargets([]);
                  setSelectedSourceId('');
                  replace([]);
                  setSimulasi(null);
                }
              }}
            />
          </div>

          {loadingKonsolidasi && <p className="text-xs text-slate-500">Memuat tagihan & komponen tarif mahasiswa...</p>}

          {konsolidasi && (
            <>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 grid grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <p className="font-bold text-slate-500">TOTAL BERSIH</p>
                  <p className="font-bold text-slate-900 tabular-nums">{formatRupiah(konsolidasi.ringkasan.total_tagihan_bersih)}</p>
                </div>
                <div>
                  <p className="font-bold text-slate-500">TERBAYAR</p>
                  <p className="font-bold text-emerald-700 tabular-nums">{formatRupiah(konsolidasi.ringkasan.total_terbayar)}</p>
                </div>
                <div>
                  <p className="font-bold text-slate-500">SISA</p>
                  <p className="font-bold text-rose-700 tabular-nums">{formatRupiah(konsolidasi.ringkasan.total_sisa)}</p>
                </div>
                <div>
                  <p className="font-bold text-slate-500">TAGIHAN</p>
                  <p className="font-bold text-slate-900">{konsolidasi.ringkasan.jumlah_tagihan} tagihan</p>
                </div>
              </div>

              <div className="flex border-b border-slate-200 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('checklist');
                    setSimulasi(null);
                  }}
                  className={`flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                    mode === 'checklist'
                      ? 'border-primary-600 text-primary-700 bg-primary-50/60 rounded-t-xl'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <ListChecks size={15} />
                  <span>Checklist Komponen & Tagihan (1 Sumber)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('manual');
                    setSimulasi(null);
                  }}
                  className={`flex items-center gap-2 px-4 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                    mode === 'manual'
                      ? 'border-primary-600 text-primary-700 bg-primary-50/60 rounded-t-xl'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Layers size={15} />
                  <span>Mode Manual (Multi-Sumber)</span>
                </button>
              </div>
            </>
          )}

          {/* MODE CHECKLIST */}
          {konsolidasi && mode === 'checklist' && (
            <div className="space-y-4">
              {sourceOptions.length === 0 ? (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  Mahasiswa ini belum memiliki tagihan dengan saldo terbayar yang tersedia untuk dialihkan.
                </div>
              ) : (
                <>
                  <Select
                    label="Tagihan Asal (dana yang dipindahkan) *"
                    value={selectedSourceId}
                    onChange={(v: any) => {
                      const val = typeof v === 'object' && v?.target ? v.target.value : v;
                      setSelectedSourceId(val);
                      setSimulasi(null);
                    }}
                    options={sourceOptions}
                  />

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 rounded-xl border border-slate-200 bg-white text-xs">
                    <div>
                      <p className="text-2xs font-bold text-slate-500 uppercase">Dana Tersedia di Asal</p>
                      <p className="text-sm font-extrabold font-mono text-slate-900">{formatRupiah(danaTersedia)}</p>
                    </div>
                    <div>
                      <p className="text-2xs font-bold text-slate-500 uppercase">Total Dialihkan</p>
                      <p className={`text-sm font-extrabold font-mono ${melebihiDanaAsal ? 'text-rose-700' : 'text-primary-700'}`}>
                        {formatRupiah(totalChecklistDialihkan)}
                      </p>
                    </div>
                    <div>
                      <p className="text-2xs font-bold text-slate-500 uppercase">
                        {melebihiDanaAsal ? 'Melebihi Dana Asal' : 'Sisa Tetap di Tagihan Asal'}
                      </p>
                      <p className={`text-sm font-extrabold font-mono ${melebihiDanaAsal ? 'text-rose-700' : 'text-emerald-700'}`}>
                        {melebihiDanaAsal ? formatRupiah(totalChecklistDialihkan - danaTersedia) : formatRupiah(sisaDiAsal)}
                      </p>
                    </div>
                    {kekuranganTujuan > 0 && (
                      <p className="md:col-span-3 text-2xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 font-semibold">
                        Kekurangan pada tagihan tujuan sebesar {formatRupiah(kekuranganTujuan)} akan tetap tercatat sebagai sisa tagihan mahasiswa (status sebagian / tagihan kekurangan).
                      </p>
                    )}
                  </div>

                  {/* A. Tagihan tujuan yang sudah ada */}
                  {filteredExistingTargets.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-extrabold text-slate-800">
                        A. Tagihan Belum Lunas yang Sudah Ada ({filteredExistingTargets.length})
                      </p>
                      <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden text-xs">
                        {filteredExistingTargets.map((item) => (
                          <div
                            key={item.tagihan_id}
                            className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                              item.checked ? 'bg-primary-50/30' : 'bg-white'
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <Checkbox
                                id={`existing-target-${item.tagihan_id}`}
                                checked={item.checked}
                                onChange={() => toggleExistingTarget(item.tagihan_id)}
                                className="mt-0.5"
                              />
                              <div>
                                <p className="font-mono font-bold text-slate-900">
                                  {item.nomor_tagihan}{' '}
                                  {item.semester ? <span className="text-2xs text-slate-500">• Smt {item.semester}</span> : null}
                                </p>
                                <p className="text-2xs text-slate-500">
                                  {item.rincianLabel || 'Tagihan'} • Sisa {formatRupiah(item.sisa)}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 pl-6 sm:pl-0">
                              <span className="text-2xs text-slate-500">Dialihkan:</span>
                              <Input
                                id={`existing-nominal-${item.tagihan_id}`}
                                type="number"
                                min={1}
                                max={item.sisa}
                                disabled={!item.checked}
                                value={item.nominalDialihkan}
                                onChange={(e) => {
                                  const val = Math.max(0, Number(e.target.value));
                                  setSimulasi(null);
                                  setExistingTargets((prev) =>
                                    prev.map((x) => (x.tagihan_id === item.tagihan_id ? { ...x, nominalDialihkan: val } : x))
                                  );
                                }}
                                className="w-32 px-2 py-1 font-mono font-bold text-xs disabled:bg-slate-100"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* B. Komponen tarif baru (otomatis diterbitkan saat apply) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-extrabold text-slate-800">
                        B. Komponen Tarif Baru — Otomatis Diterbitkan Saat Diterapkan ({tarifTargets.length})
                      </p>
                      {paidTarifCount > 0 && (
                        <span className="text-2xs text-emerald-700 font-semibold">
                          {paidTarifCount} sudah terbayar (dikunci)
                        </span>
                      )}
                    </div>
                    {tarifTargets.length === 0 ? (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                        Tidak ada komponen tarif aktif untuk angkatan/prodi mahasiswa ini.
                      </div>
                    ) : (
                      <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden text-xs max-h-96 overflow-y-auto">
                        {tarifTargets.map((item, idx) => {
                          const isPaid = Boolean(item.is_sudah_terbayar);
                          const isPartial = !isPaid && item.status_bayar === 'sebagian';
                          return (
                            <div
                              key={item.setting_tarif_id || idx}
                              className={`p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                                isPaid ? 'bg-emerald-50/40 opacity-75' : item.checked ? 'bg-primary-50/30' : 'bg-white'
                              }`}
                            >
                              <div className="flex items-start gap-2.5">
                                <Checkbox
                                  id={`tarif-target-${item.setting_tarif_id || idx}`}
                                  checked={!isPaid && item.checked}
                                  disabled={isPaid}
                                  onChange={() => toggleTarifTarget(idx)}
                                  className="mt-0.5 disabled:cursor-not-allowed disabled:opacity-50"
                                />
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className={`font-bold ${isPaid ? 'text-slate-600' : 'text-slate-900'}`}>
                                      {item.nama}
                                    </span>
                                    {isPaid && (
                                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                                        <CheckCircle2 size={10} />
                                        Sudah Terbayar
                                        {item.nomor_tagihan_terbayar ? ` • ${item.nomor_tagihan_terbayar}` : ''}
                                      </span>
                                    )}
                                    {isPartial && (
                                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                                        Sebagian ({formatRupiah(Number(item.nominal_terbayar || 0))})
                                      </span>
                                    )}
                                  </div>
                                  <p className="text-2xs font-mono text-slate-500">
                                    {item.kode} • {item.cakupan === 'spesifik_prodi' ? 'Khusus Prodi' : 'Global'}
                                    {item.semester !== null && item.semester !== undefined ? ` • Smt ${item.semester}` : ' • Semua Smt'}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-3 pl-6 lg:pl-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-2xs text-slate-500">Tagihan:</span>
                                  <Input
                                    id={`tarif-tagihan-${item.setting_tarif_id || idx}`}
                                    type="number"
                                    min={1}
                                    disabled={isPaid || !item.checked}
                                    value={item.nominalTagihan}
                                    onChange={(e) => {
                                      const val = Math.max(0, Number(e.target.value));
                                      setSimulasi(null);
                                      setTarifTargets((prev) =>
                                        prev.map((x, i) =>
                                          i === idx
                                            ? { ...x, nominalTagihan: val, nominalDialihkan: Math.min(x.nominalDialihkan, val) }
                                            : x
                                        )
                                      );
                                    }}
                                    className="w-28 px-2 py-1 font-mono font-bold text-xs disabled:bg-slate-100 disabled:text-slate-500"
                                  />
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-2xs text-slate-500">Dialihkan:</span>
                                  <Input
                                    id={`tarif-dialihkan-${item.setting_tarif_id || idx}`}
                                    type="number"
                                    min={1}
                                    max={item.nominalTagihan}
                                    disabled={isPaid || !item.checked}
                                    value={item.nominalDialihkan}
                                    onChange={(e) => {
                                      const val = Math.max(0, Number(e.target.value));
                                      setSimulasi(null);
                                      setTarifTargets((prev) =>
                                        prev.map((x, i) => (i === idx ? { ...x, nominalDialihkan: val } : x))
                                      );
                                    }}
                                    className="w-28 px-2 py-1 font-mono font-bold text-xs disabled:bg-slate-100 disabled:text-slate-500"
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {checklistDetails.length > 0 && (
                    <Button variant="outline" icon={<Calculator size={16} />} onClick={hitungSimulasi} disabled={simLoading} className="font-bold">
                      {simLoading ? 'Menghitung...' : 'Hitung Simulasi Dampak'}
                    </Button>
                  )}
                </>
              )}
            </div>
          )}

          {/* MODE MANUAL (MULTI-SUMBER) */}
          {konsolidasi && mode === 'manual' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
                <Select label="Dari Tagihan (sumber)" value={fromId} onChange={(v: any) => setFromId(typeof v === 'object' && v?.target ? v.target.value : v)} options={[{ value: '', label: 'Pilih sumber...' }, ...tagihanOptions]} />
                <Select label="Ke Tagihan (tujuan)" value={toId} onChange={(v: any) => setToId(typeof v === 'object' && v?.target ? v.target.value : v)} options={[{ value: '', label: 'Pilih tujuan...' }, ...tagihanOptions]} />
                <Input label="Nominal Dialihkan (Rp)" type="number" min={1} placeholder="cth. 1500000" value={nominal} onChange={(e) => setNominal(e.target.value)} />
                <div>
                  <Button variant="outline" icon={<Plus size={16} />} onClick={tambahRencana} className="w-full font-bold">
                    Tambah
                  </Button>
                </div>
              </div>
              {rencanaError && <span className="form-error">{rencanaError}</span>}

              {fields.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-700">Rencana Perpindahan ({fields.length})</p>
                  {fields.map((r, i) => (
                    <div key={r.id} className="flex items-center justify-between gap-3 p-2.5 bg-white border border-slate-200 rounded-xl text-xs">
                      <span className="font-semibold text-slate-700">
                        #{r.from_tagihan_id} → #{r.to_tagihan_id} — <span className="font-bold tabular-nums">{formatRupiah(r.nominal_dialihkan)}</span>
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        icon={<Trash2 size={14} />}
                        onClick={() => {
                          remove(i);
                          setSimulasi(null);
                        }}
                        className="text-rose-600 hover:text-rose-800 hover:bg-rose-50 text-xs font-bold h-7 px-2"
                      >
                        Hapus
                      </Button>
                    </div>
                  ))}
                  <Button variant="outline" icon={<Calculator size={16} />} onClick={hitungSimulasi} disabled={simLoading} className="font-bold">
                    {simLoading ? 'Menghitung...' : 'Hitung Simulasi Dampak'}
                  </Button>
                </div>
              )}
            </>
          )}

          {simulasi && (
            <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-xl text-xs space-y-2">
              <p className="font-bold text-blue-900">Total dialihkan: {formatRupiah(simulasi.total_dialihkan)}</p>
              {simulasi.dampak_target.map((d, idx) => (
                <p key={d.to_tagihan_id ?? `new-${d.to_master_biaya_id ?? idx}`} className="text-slate-700">
                  {d.nomor_tagihan}: sisa {formatRupiah(d.sisa_sebelum)} → <strong>{formatRupiah(d.sisa_setelah)}</strong>{' '}
                  {d.akan_lunas ? '(lunas)' : '(masih kurang)'}
                </p>
              ))}
              {Number(simulasi.total_sisa_di_asal || 0) > 0 && (
                <p className="text-emerald-700 font-semibold">
                  Sisa dana tetap tersimpan di tagihan asal: {formatRupiah(Number(simulasi.total_sisa_di_asal))}
                </p>
              )}
              {simulasi.ada_kekurangan && (
                <p className="font-bold text-amber-800">{simulasi.usulan_tagihan_kekurangan}</p>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4 pt-2 border-t border-slate-100">
            <div>
              <Textarea label="Alasan Koreksi *" {...register('alasan')} placeholder="cth. Pembayaran seragam dialihkan ke biaya UKT & UAS sesuai pengajuan mahasiswa" error={errors.alasan?.message} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input label="Referensi Surat" {...register('referensi')} placeholder="No. SK / nota dinas (opsional)" />
              <div className="flex items-end pb-2">
                <Checkbox
                  label="Otomatis buatkan tagihan kekurangan untuk tagihan lama yang masih bersisa"
                  checked={watch('buat_tagihan_kekurangan')}
                  onChange={(e: any) => setValue('buat_tagihan_kekurangan', !!(e?.target ? e.target.checked : e))}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => router.back()} className="font-bold">
                Batal
              </Button>
              {canCreate ? (
                <Button type="submit" variant="primary" icon={<Send size={16} />} loading={submitting} className="font-bold">
                  Ajukan Draft
                </Button>
              ) : (
                <p className="text-xs text-amber-700 font-semibold self-center">Anda tidak memiliki izin membuat koreksi.</p>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
