'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Eye,
  Filter,
  ScrollText,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { sikeuService } from '@/services/sikeu.service';
import { DataTable, ColumnDef } from '@/components/ui/DataTable';
import { Drawer } from '@/components/ui/Drawer';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import type { PaginationMeta } from '@/types/api.types';

export interface H2hRequestLogItem {
  id: number;
  action: string | null;
  kode_bank: string | null;
  kode_biller: string | null;
  kode_channel: string | null;
  kode_terminal: string | null;
  nomor_pembayaran: string | null;
  id_tagihan: string | null;
  id_transaksi: string | null;
  nomor_jurnal_pembukuan: string | null;
  tagihan_id: number | null;
  http_status: number;
  rc: string | null;
  msg: string | null;
  outcome: 'success' | 'validation_error' | 'auth_error' | 'bank_error' | 'server_error' | string;
  ip_address: string | null;
  duration_ms: number | null;
  request_payload: Record<string, unknown> | null;
  response_payload: Record<string, unknown> | null;
  created_at: string;
}

interface LogsResponse {
  status: string;
  message?: string;
  data?: H2hRequestLogItem[];
  meta?: PaginationMeta;
}

const OUTCOME_BADGE: Record<
  string,
  { label: string; className: string; icon: React.ComponentType<{ size?: number }> }
> = {
  success: {
    label: 'Sukses',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: CheckCircle2,
  },
  validation_error: {
    label: 'Validasi 422',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: AlertTriangle,
  },
  auth_error: {
    label: 'Checksum/Auth',
    className: 'bg-orange-50 text-orange-800 border-orange-200',
    icon: AlertTriangle,
  },
  bank_error: {
    label: 'Ditolak (RC)',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: XCircle,
  },
  server_error: {
    label: 'Server Error',
    className: 'bg-rose-100 text-rose-900 border-rose-300',
    icon: XCircle,
  },
};

const ACTION_OPTIONS = [
  { value: '', label: 'Semua Aksi' },
  { value: 'inquiry', label: 'Inquiry' },
  { value: 'payment', label: 'Payment' },
  { value: 'reversal', label: 'Reversal' },
];

const OUTCOME_OPTIONS = [
  { value: '', label: 'Semua Status' },
  { value: 'success', label: 'Sukses (RC 00)' },
  { value: 'validation_error', label: 'Validasi 422' },
  { value: 'auth_error', label: 'Checksum / Auth' },
  { value: 'bank_error', label: 'Ditolak (RC)' },
  { value: 'server_error', label: 'Server Error' },
];

export const H2hLogsSection: React.FC = () => {
  const [logs, setLogs] = useState<H2hRequestLogItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    current_page: 1,
    per_page: 10,
    total: 0,
    last_page: 1,
  });
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filter state (diterapkan lewat Drawer)
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftSearch, setDraftSearch] = useState('');
  const [draftAction, setDraftAction] = useState('');
  const [draftOutcome, setDraftOutcome] = useState('');
  const [appliedFilter, setAppliedFilter] = useState({ search: '', action: '', outcome: '' });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [selected, setSelected] = useState<H2hRequestLogItem | null>(null);

  useEffect(() => {
    let active = true;
    const run = async () => {
      setLoading(true);
      try {
        const res = (await sikeuService.getH2hLogs({
          page,
          per_page: limit,
          search: appliedFilter.search || undefined,
          action: appliedFilter.action || undefined,
          outcome: appliedFilter.outcome || undefined,
        })) as LogsResponse;
        if (!active) return;
        setLogs(Array.isArray(res?.data) ? res.data : []);
        if (res?.meta) {
          setMeta(res.meta);
        }
        setErrorMsg(null);
      } catch (err) {
        if (!active) return;
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal memuat riwayat request/response H2H.'
        );
      } finally {
        if (active) setLoading(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [page, limit, appliedFilter]);

  const handleApplyFilter = () => {
    setPage(1);
    setAppliedFilter({
      search: draftSearch.trim(),
      action: draftAction,
      outcome: draftOutcome,
    });
    setFilterOpen(false);
  };

  const handleResetFilter = () => {
    setDraftSearch('');
    setDraftAction('');
    setDraftOutcome('');
    setPage(1);
    setAppliedFilter({ search: '', action: '', outcome: '' });
    setFilterOpen(false);
  };

  const handleCopyJson = (label: string, payload: Record<string, unknown> | null) => {
    const text = JSON.stringify(payload ?? {}, null, 2);
    navigator.clipboard?.writeText(text);
    toast.success(`${label} berhasil disalin.`);
  };

  const columns: ColumnDef<H2hRequestLogItem>[] = [
    {
      key: 'created_at',
      label: 'Waktu',
      render: (item) => (
        <div className="font-mono text-xs text-slate-700 whitespace-nowrap">
          <div>{new Date(item.created_at).toLocaleString('id-ID')}</div>
          <div className="text-2xs text-slate-400">
            {item.ip_address || '-'}
            {item.duration_ms !== null ? ` • ${item.duration_ms}ms` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'action',
      label: 'Aksi / Channel',
      render: (item) => (
        <div className="whitespace-nowrap">
          <div className="font-bold uppercase text-slate-800">{item.action || '-'}</div>
          <div className="text-2xs text-slate-500 font-mono">{item.kode_channel || '-'}</div>
        </div>
      ),
    },
    {
      key: 'nomor_pembayaran',
      label: 'No. Bayar / Tagihan',
      render: (item) => (
        <div className="font-mono text-xs text-slate-800">
          <div className="font-semibold">{item.nomor_pembayaran || '-'}</div>
          <div className="text-2xs text-slate-500">{item.id_tagihan || '-'}</div>
        </div>
      ),
    },
    {
      key: 'outcome',
      label: 'Status / RC',
      render: (item) => {
        const badge = OUTCOME_BADGE[item.outcome] ?? {
          label: item.outcome || '-',
          className: 'bg-slate-100 text-slate-700 border-slate-200',
          icon: AlertTriangle,
        };
        const BadgeIcon = badge.icon;
        return (
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-2xs font-bold whitespace-nowrap ${badge.className}`}
          >
            <BadgeIcon size={12} />
            {item.http_status} • RC {item.rc || '-'}
          </span>
        );
      },
    },
    {
      key: 'msg',
      label: 'Pesan',
      render: (item) => (
        <span className="text-slate-600 block max-w-[240px] truncate" title={item.msg || ''}>
          {item.msg || '-'}
        </span>
      ),
    },
    {
      key: 'preview',
      label: 'JSON',
      align: 'right',
      render: (item) => (
        <Button
          type="button"
          variant="outline"
          size="sm"
          icon={<Eye size={13} />}
          onClick={() => setSelected(item)}
          className="font-bold"
        >
          Preview
        </Button>
      ),
    },
  ];

  return (
    <div className="p-4 sm:p-5 bg-white border border-slate-200/90 rounded-xl space-y-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
            <ScrollText size={14} style={{ color: 'var(--module-primary)' }} /> Log Request &amp; Response H2H (MAJA / BTN Syariah)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Merekam setiap panggilan masuk dari bank beserta validasi 422, checksum, status RC, dan preview JSON penuh untuk penelusuran.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          icon={<Filter size={14} />}
          onClick={() => {
            setDraftSearch(appliedFilter.search);
            setDraftAction(appliedFilter.action);
            setDraftOutcome(appliedFilter.outcome);
            setFilterOpen(true);
          }}
          style={{
            borderColor: 'var(--module-primary)',
            color: 'var(--module-primary)',
          }}
          className="font-bold bg-white"
        >
          Filter
        </Button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-700 font-medium">
          {errorMsg}
        </div>
      )}

      <DataTable
        columns={columns}
        data={logs}
        isLoading={loading}
        meta={meta}
        onPageChange={(nextPage) => setPage(nextPage)}
        onLimitChange={(nextLimit) => {
          setLimit(nextLimit);
          setPage(1);
        }}
        limitOptions={[10, 15, 25, 50]}
        emptyMessage="Belum ada trafik masuk dari MAJA / BTN Syariah."
      />

      {/* Filter Drawer */}
      <Drawer
        isOpen={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Filter Log H2H"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <Button type="button" variant="outline" size="sm" onClick={handleResetFilter}>
              Reset
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={handleApplyFilter}>
              Terapkan Filter
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input
            label="Pencarian"
            value={draftSearch}
            onChange={(e) => setDraftSearch(e.target.value)}
            placeholder="CUSTID / ID Tagihan / ID Transaksi / Pesan..."
          />
          <Select
            label="Aksi"
            options={ACTION_OPTIONS}
            value={draftAction}
            onChange={(val) => setDraftAction(String(val ?? ''))}
            placeholder="Semua Aksi"
          />
          <Select
            label="Status"
            options={OUTCOME_OPTIONS}
            value={draftOutcome}
            onChange={(val) => setDraftOutcome(String(val ?? ''))}
            placeholder="Semua Status"
          />
        </div>
      </Drawer>

      {/* JSON Preview Modal */}
      <Modal
        isOpen={!!selected}
        onClose={() => setSelected(null)}
        title={`Detail Trafik H2H #${selected?.id ?? ''}`}
        size="xl"
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Aksi / Channel</p>
                <p className="font-bold uppercase text-slate-900">
                  {selected.action || '-'} / {selected.kode_channel || '-'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">HTTP / RC</p>
                <p className="font-mono font-bold text-slate-900">
                  {selected.http_status} / {selected.rc || '-'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Durasi / IP</p>
                <p className="font-mono font-semibold text-slate-800">
                  {selected.duration_ms !== null ? `${selected.duration_ms}ms` : '-'} / {selected.ip_address || '-'}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Waktu</p>
                <p className="font-mono text-slate-800">
                  {new Date(selected.created_at).toLocaleString('id-ID')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-slate-700">Request dari Bank (MAJA/BTNS)</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    icon={<Copy size={12} />}
                    onClick={() => handleCopyJson('Request JSON', selected.request_payload)}
                  >
                    Salin
                  </Button>
                </div>
                <pre className="p-3 rounded-lg bg-slate-900 text-emerald-300 text-xs font-mono overflow-auto max-h-80">
                  {JSON.stringify(selected.request_payload ?? {}, null, 2)}
                </pre>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-slate-700">Response dari RAG</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    icon={<Copy size={12} />}
                    onClick={() => handleCopyJson('Response JSON', selected.response_payload)}
                  >
                    Salin
                  </Button>
                </div>
                <pre className="p-3 rounded-lg bg-slate-900 text-sky-300 text-xs font-mono overflow-auto max-h-80">
                  {JSON.stringify(selected.response_payload ?? {}, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
