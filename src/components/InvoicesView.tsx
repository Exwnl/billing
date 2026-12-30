import { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { BusinessSettings, Customer, Invoice } from '../types/billing';
import {
  buildWhatsAppUrl,
  downloadFile,
  formatDateID,
  formatPeriodLabel,
  formatRupiah,
  getInvoiceDerivedState,
  interpolateMessage,
} from '../utils/format';

type StatusFilter = 'semua' | 'lunas' | 'belum_lunas' | 'terlambat' | 'jatuh_tempo';

interface InvoicesViewProps {
  selectedPeriod: string;
  customers: Customer[];
  invoices: Invoice[];
  settings: BusinessSettings;
  onGeneratePeriodInvoices: (period: string) => void;
  onPayInvoice: (invoice: Invoice) => void;
  onRevertPayment: (invoice: Invoice) => void;
  onPrintInvoice: (invoice: Invoice) => void;
  onLogWaSent: (invoice: Invoice, customer: Customer, ruleLabel: string, message: string) => void;
}

export function InvoicesView({
  selectedPeriod,
  customers,
  invoices,
  settings,
  onGeneratePeriodInvoices,
  onPayInvoice,
  onRevertPayment,
  onPrintInvoice,
  onLogWaSent,
}: InvoicesViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('semua');
  const [showAllMonths, setShowAllMonths] = useState(false);

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);

  const missingActiveCount = useMemo(() => {
    const existingIds = new Set(
      invoices.filter((i) => i.period === selectedPeriod).map((i) => i.customerId)
    );
    return customers.filter((c) => c.status === 'aktif' && !existingIds.has(c.id)).length;
  }, [customers, invoices, selectedPeriod]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices
      .filter((inv) => (showAllMonths ? true : inv.period === selectedPeriod))
      .map((inv) => ({
        invoice: inv,
        customer: customerMap.get(inv.customerId),
        derived: getInvoiceDerivedState(inv),
      }))
      .filter(({ invoice, customer, derived }) => {
        if (!customer) return false;
        if (statusFilter === 'lunas' && derived.state !== 'lunas') return false;
        if (statusFilter === 'belum_lunas' && invoice.status !== 'unpaid') return false;
        if (statusFilter === 'terlambat' && derived.state !== 'terlambat') return false;
        if (statusFilter === 'jatuh_tempo' && derived.state !== 'jatuh_tempo') return false;
        if (!q) return true;
        return (
          customer.name.toLowerCase().includes(q) ||
          customer.code.toLowerCase().includes(q) ||
          customer.phone.includes(q) ||
          invoice.invoiceNumber.toLowerCase().includes(q) ||
          invoice.packageNameSnapshot.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.invoice.status !== b.invoice.status) {
          return a.invoice.status === 'unpaid' ? -1 : 1;
        }
        return b.derived.diffDays - a.derived.diffDays;
      });
  }, [invoices, customerMap, selectedPeriod, showAllMonths, statusFilter, search]);

  const summary = useMemo(() => {
    const total = filtered.reduce((s, r) => s + r.invoice.totalAmount, 0);
    const paid = filtered
      .filter((r) => r.invoice.status === 'paid')
      .reduce((s, r) => s + r.invoice.totalAmount, 0);
    const unpaid = total - paid;
    return { total, paid, unpaid, count: filtered.length };
  }, [filtered]);

  const handleExportCsv = () => {
    const header = [
      'No Invoice',
      'Periode',
      'ID Pelanggan',
      'Nama Pelanggan',
      'Paket',
      'Jatuh Tempo',
      'Total (Rp)',
      'Status',
      'Tanggal Bayar',
      'Metode Bayar',
    ];
    const rows = filtered.map(({ invoice, customer, derived }) => [
      invoice.invoiceNumber,
      formatPeriodLabel(invoice.period),
      customer?.code || '',
      `"${(customer?.name || '').replace(/"/g, '""')}"`,
      `"${invoice.packageNameSnapshot.replace(/"/g, '""')}"`,
      invoice.dueDate,
      String(invoice.totalAmount),
      derived.label,
      invoice.paidAt ? invoice.paidAt.slice(0, 10) : '',
      invoice.paymentMethod || '',
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    downloadFile(
      csv,
      `laporan-tagihan-${showAllMonths ? 'semua' : selectedPeriod}.csv`,
      'text/csv;charset=utf-8;'
    );
  };

  return (
    <div className="space-y-5">
      {/* Generate missing invoices banner */}
      {missingActiveCount > 0 && !showAllMonths && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-amber-50 border border-amber-200 px-5 py-3.5">
          <div className="text-xs text-amber-900">
            Ada <span className="font-semibold tabular-nums">{missingActiveCount}</span> pelanggan aktif yang belum memiliki tagihan untuk periode{' '}
            <span className="font-semibold">{formatPeriodLabel(selectedPeriod)}</span>.
          </div>
          <button
            onClick={() => onGeneratePeriodInvoices(selectedPeriod)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Buat Tagihan Otomatis ({missingActiveCount})
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl bg-white border border-slate-200 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, ID, no. invoice..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-700"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 overflow-x-auto max-w-full">
            {(
              [
                { id: 'semua', label: 'Semua' },
                { id: 'belum_lunas', label: 'Belum Lunas' },
                { id: 'terlambat', label: 'Terlambat' },
                { id: 'jatuh_tempo', label: 'Jatuh Tempo' },
                { id: 'lunas', label: 'Lunas' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 px-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showAllMonths}
              onChange={(e) => setShowAllMonths(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-teal-700"
            />
            Semua bulan
          </label>
          <button
            onClick={() => onGeneratePeriodInvoices(selectedPeriod)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            Generate Bulan Ini
          </button>
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Ekspor CSV
          </button>
        </div>
      </div>

      {/* Totals Summary Strip */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-1 text-xs text-slate-600 tabular-nums">
        <span>
          Menampilkan <strong className="text-slate-900">{summary.count}</strong> tagihan
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Total Tagihan: <strong className="text-slate-900">{formatRupiah(summary.total)}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Lunas: <strong className="text-green-700">{formatRupiah(summary.paid)}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Belum Bayar: <strong className="text-amber-700">{formatRupiah(summary.unpaid)}</strong>
        </span>
      </div>

      {/* Invoices Data Table */}
      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-slate-900">Tidak ada tagihan ditemukan</p>
            <p className="text-xs text-slate-500 mt-1">
              Ubah filter pencarian atau klik tombol &quot;Generate Bulan Ini&quot; untuk membuat tagihan baru.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">No. Invoice / Periode</th>
                  <th className="px-4 py-3">Pelanggan</th>
                  <th className="px-4 py-3">Paket</th>
                  <th className="px-4 py-3">Jatuh Tempo</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(({ invoice, customer, derived }) => {
                  if (!customer) return null;
                  const currentMonth = new Date().toISOString().slice(0, 7);
                  const isEndOrPast = invoice.period < currentMonth || derived.diffDays >= 0;
                  const waTemplate =
                    invoice.status === 'paid'
                      ? settings.receiptWaTemplate
                      : settings.autoReminderRules.find((r) =>
                          isEndOrPast
                            ? r.id === 'end_of_month_isolir'
                            : r.id === 'start_billing_15'
                        )?.template || settings.autoReminderRules[0].template;
                  const waMessage = interpolateMessage(waTemplate, {
                    customer,
                    invoice,
                    settings,
                  });
                  const waHref = buildWhatsAppUrl(customer.phone, waMessage);

                  return (
                    <tr key={invoice.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                          {invoice.invoiceNumber}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {formatPeriodLabel(invoice.period, true)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-900">{customer.name}</div>
                        <div className="text-xs text-slate-500 tabular-nums">{customer.code}</div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                        {invoice.packageNameSnapshot}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateID(invoice.dueDate)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div
                          className={`text-xs font-medium ${
                            derived.state === 'lunas'
                              ? 'text-green-700'
                              : derived.state === 'terlambat'
                              ? 'text-red-700'
                              : derived.state === 'jatuh_tempo'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                          }`}
                        >
                          {derived.label}
                        </div>
                        {invoice.status === 'paid' && invoice.paidAt && (
                          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            {invoice.paymentMethod} · {formatDateID(invoice.paidAt)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatRupiah(invoice.totalAmount)}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {invoice.status === 'unpaid' ? (
                            <button
                              onClick={() => onPayInvoice(invoice)}
                              className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800 transition-colors cursor-pointer"
                            >
                              <Wallet className="h-3.5 w-3.5" />
                              Bayar
                            </button>
                          ) : (
                            <button
                              onClick={() => onRevertPayment(invoice)}
                              className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white h-8 w-8 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                              title="Batalkan status lunas"
                              aria-label="Batalkan status lunas"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => onPrintInvoice(invoice)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                            title="Cetak struk"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Struk
                          </button>
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() =>
                              onLogWaSent(
                                invoice,
                                customer,
                                invoice.status === 'paid' ? 'Struk Pembayaran' : 'Pengingat Manual',
                                waMessage
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-50 transition-colors"
                            title={
                              invoice.status === 'paid'
                                ? 'Kirim struk ke WhatsApp'
                                : 'Kirim pengingat ke WhatsApp'
                            }
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            WA
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
