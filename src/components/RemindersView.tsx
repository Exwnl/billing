import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  BusinessSettings,
  Customer,
  Invoice,
  ReminderLog,
  ReminderRule,
  ReminderRuleId,
} from '../types/billing';
import {
  buildDueDate,
  buildWhatsAppUrl,
  formatDateID,
  formatDateTimeID,
  formatPeriodLabel,
  formatPhoneDisplay,
  formatRupiah,
  interpolateMessage,
} from '../utils/format';
import { AutoReminderItem } from '../utils/storage';

interface RemindersViewProps {
  selectedPeriod: string;
  queue: AutoReminderItem[];
  customers: Customer[];
  invoices: Invoice[];
  logs: ReminderLog[];
  settings: BusinessSettings;
  onGeneratePeriodInvoices: (period: string) => void;
  onLogReminder: (
    invoice: Invoice,
    customer: Customer,
    ruleId: ReminderRuleId | 'manual' | 'receipt',
    ruleLabel: string,
    message: string
  ) => void;
  onUpdateSettings: (next: BusinessSettings) => void;
  onClearLogs: () => void;
}

const TEMPLATE_TOKENS = [
  '{nama}',
  '{id_pelanggan}',
  '{paket}',
  '{nominal}',
  '{periode}',
  '{jatuh_tempo}',
  '{no_invoice}',
  '{rekening}',
  '{nama_usaha}',
  '{no_wa_admin}',
];

type SubTab = 'queue' | 'rules' | 'history';

export function RemindersView({
  selectedPeriod,
  queue,
  customers,
  invoices,
  logs,
  settings,
  onGeneratePeriodInvoices,
  onLogReminder,
  onUpdateSettings,
  onClearLogs,
}: RemindersViewProps) {
  const [subTab, setSubTab] = useState<SubTab>('queue');
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedRuleId, setSelectedRuleId] = useState<ReminderRuleId | 'receipt'>('start_billing_15');

  useEffect(() => {
    setSkippedIds([]);
  }, [selectedPeriod]);

  const missingActiveCount = useMemo(() => {
    const existingIds = new Set(
      invoices.filter((i) => i.period === selectedPeriod).map((i) => i.customerId)
    );
    return customers.filter((c) => c.status === 'aktif' && !existingIds.has(c.id)).length;
  }, [customers, invoices, selectedPeriod]);

  const periodInvoiceCount = useMemo(
    () => invoices.filter((i) => i.period === selectedPeriod).length,
    [invoices, selectedPeriod]
  );

  const periodLogs = useMemo(
    () => logs.filter((l) => l.period === selectedPeriod),
    [logs, selectedPeriod]
  );

  const unsentQueue = useMemo(
    () => queue.filter((item) => !item.alreadySentToday && !skippedIds.includes(item.invoice.id)),
    [queue, skippedIds]
  );

  const sentTodayCount = queue.filter((q) => q.alreadySentToday).length;
  const currentNext = unsentQueue[0] || null;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const handleCopySummary = () => {
    const lines = queue.map(
      (item, idx) =>
        `${idx + 1}. ${item.customer.name} (${item.customer.code}) - ${formatRupiah(
          item.invoice.totalAmount
        )} - ${item.rule.label}${item.alreadySentToday ? ' [Sudah WA]' : ''}`
    );
    const text = `Daftar Pengingat Tagihan ${settings.businessName}\nPeriode: ${formatPeriodLabel(
      selectedPeriod
    )}\nTanggal Kirim: ${formatDateID(new Date().toISOString().slice(0, 10))}\n\n${lines.join('\n')}`;
    copyText('summary', text);
  };

  const handleToggleRule = (ruleId: ReminderRuleId) => {
    const updated = settings.autoReminderRules.map((r) =>
      r.id === ruleId ? { ...r, enabled: !r.enabled } : r
    );
    onUpdateSettings({ ...settings, autoReminderRules: updated });
  };

  const handleTemplateChange = (ruleId: ReminderRuleId | 'receipt', nextTemplate: string) => {
    if (ruleId === 'receipt') {
      onUpdateSettings({ ...settings, receiptWaTemplate: nextTemplate });
      return;
    }
    const updated = settings.autoReminderRules.map((r) =>
      r.id === ruleId ? { ...r, template: nextTemplate } : r
    );
    onUpdateSettings({ ...settings, autoReminderRules: updated });
  };

  const insertToken = (token: string) => {
    if (selectedRuleId === 'receipt') {
      handleTemplateChange('receipt', `${settings.receiptWaTemplate} ${token}`);
      return;
    }
    const current = settings.autoReminderRules.find((r) => r.id === selectedRuleId);
    if (!current) return;
    handleTemplateChange(selectedRuleId, `${current.template} ${token}`);
  };

  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);

  const sampleCustomer: Customer = currentNext?.customer ||
    customers[0] || {
      id: 'sample-cust',
      code: 'NET-001',
      name: 'Budi Santoso',
      phone: '6281234567890',
      address: 'Jl. Melati No. 1',
      packageId: 'sample-pkg',
      dueDay: 31,
      installDate: '2026-01-01',
      status: 'aktif',
    };
  const sampleCustomerInvoices = invoices
    .filter((i) => i.customerId === sampleCustomer.id && i.period === selectedPeriod)
    .sort((a, b) => (a.status !== b.status ? (a.status === 'unpaid' ? -1 : 1) : 0));
  const sampleInvoice: Invoice = currentNext?.invoice ||
    sampleCustomerInvoices[0] || {
      id: 'sample-inv',
      invoiceNumber: `INV-${selectedPeriod.replace('-', '')}-001`,
      customerId: sampleCustomer.id,
      packageId: sampleCustomer.packageId,
      packageNameSnapshot: 'Keluarga 20 (20 Mbps)',
      period: selectedPeriod,
      dueDate: buildDueDate(selectedPeriod, sampleCustomer.dueDay),
      baseAmount: 200000,
      discount: 0,
      extraFee: 0,
      totalAmount: 200000,
      status: 'unpaid',
    };

  const activeRule: ReminderRule | undefined =
    selectedRuleId === 'receipt'
      ? undefined
      : settings.autoReminderRules.find((r) => r.id === selectedRuleId);

  const activeTemplateText =
    selectedRuleId === 'receipt' ? settings.receiptWaTemplate : activeRule?.template || '';

  const livePreviewMessage = interpolateMessage(activeTemplateText, {
    customer: sampleCustomer,
    invoice: sampleInvoice,
    settings,
  });

  const handleExpandBankAccountsIntoTemplate = () => {
    const bankText = settings.bankAccounts.length
      ? settings.bankAccounts
          .map(
            (acc) =>
              `${acc.bankName}\nNo. Rekening: ${acc.accountNumber}\nAtas Nama: ${acc.accountHolder}`
          )
          .join('\n\n')
      : 'Pembayaran tunai di lokasi / hubungi admin.';
    if (activeTemplateText.includes('{rekening}')) {
      handleTemplateChange(
        selectedRuleId,
        activeTemplateText.split('{rekening}').join(bankText)
      );
    } else {
      handleTemplateChange(selectedRuleId, `${activeTemplateText}\n\n${bankText}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            onClick={() => setSubTab('queue')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'queue'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Antrean {formatPeriodLabel(selectedPeriod, true)} ({queue.length - sentTodayCount})
          </button>
          <button
            onClick={() => setSubTab('rules')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'rules'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Aturan &amp; Template Pesan
          </button>
          <button
            onClick={() => setSubTab('history')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              subTab === 'history'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Riwayat Kirim ({periodLogs.length})
          </button>
        </div>

        {subTab === 'queue' && queue.length > 0 && (
          <button
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            {copiedKey === 'summary' ? (
              <Check className="h-3.5 w-3.5 text-green-700" />
            ) : (
              <ClipboardList className="h-3.5 w-3.5" />
            )}
            {copiedKey === 'summary' ? 'Daftar Disalin' : 'Salin Daftar Hari Ini'}
          </button>
        )}
      </div>

      {/* TAB 1: AUTO QUEUE */}
      {subTab === 'queue' && (
        <div className="space-y-6">
          {/* Progress & Next Guided Send Card */}
          <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Kirim Cepat Berurutan — {formatPeriodLabel(selectedPeriod)}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Menampilkan tagihan belum lunas khusus periode <strong className="text-slate-700">{formatPeriodLabel(selectedPeriod)}</strong> sesuai jadwal tanggal 15 &amp; akhir bulan.
                </p>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-xs font-medium text-slate-500">Progres Hari Ini</div>
                <div className="text-sm font-bold text-slate-900">
                  {sentTodayCount} dari {queue.length} terkirim
                </div>
              </div>
            </div>

            <div className="px-6 pt-3">
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-teal-700 transition-all"
                  style={{
                    width: `${queue.length > 0 ? (sentTodayCount / queue.length) * 100 : 100}%`,
                  }}
                />
              </div>
            </div>

            {currentNext ? (
              (() => {
                const msg = interpolateMessage(currentNext.rule.template, {
                  customer: currentNext.customer,
                  invoice: currentNext.invoice,
                  settings,
                });
                const href = buildWhatsAppUrl(currentNext.customer.phone, msg);

                return (
                  <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                    <div className="space-y-4">
                      <div>
                        <div className="text-xs font-medium text-teal-700">
                          Berikutnya · {currentNext.rule.label}
                        </div>
                        <div className="text-xl font-bold text-slate-950 mt-1">
                          {currentNext.customer.name}
                        </div>
                        <div className="text-xs text-slate-600 mt-1 tabular-nums">
                          {currentNext.customer.code} · {formatPhoneDisplay(currentNext.customer.phone)} ·{' '}
                          {formatPeriodLabel(currentNext.invoice.period)}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4 py-3 border-y border-slate-200 text-xs">
                        <div>
                          <div className="text-slate-500">Total Tagihan</div>
                          <div className="text-base font-bold text-slate-950 tabular-nums mt-0.5">
                            {formatRupiah(currentNext.invoice.totalAmount)}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">Jatuh Tempo</div>
                          <div className="text-sm font-semibold text-slate-900 tabular-nums mt-1">
                            {formatDateID(currentNext.invoice.dueDate)}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() =>
                            onLogReminder(
                              currentNext.invoice,
                              currentNext.customer,
                              currentNext.rule.id,
                              currentNext.rule.label,
                              msg
                            )
                          }
                          className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
                        >
                          <ExternalLink className="h-4 w-4" />
                          Kirim via WhatsApp &amp; Lanjut
                        </a>
                        <button
                          onClick={() => copyText('current', msg)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                        >
                          {copiedKey === 'current' ? (
                            <Check className="h-3.5 w-3.5 text-green-700" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copiedKey === 'current' ? 'Disalin' : 'Salin Pesan'}
                        </button>
                        <button
                          onClick={() =>
                            setSkippedIds((prev) => [...prev, currentNext.invoice.id])
                          }
                          className="rounded-lg px-3 py-2.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                        >
                          Lewati
                        </button>
                      </div>
                    </div>

                    {/* Message Preview */}
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
                      <div className="text-xs font-medium text-slate-500 mb-2">
                        Pratinjau Pesan Otomatis
                      </div>
                      <div className="rounded-lg bg-white border border-slate-200 p-4 text-xs text-slate-800 whitespace-pre-line leading-relaxed">
                        {msg}
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="p-10 text-center">
                <CheckCircle2 className="h-8 w-8 text-green-600 mx-auto" />
                <div className="text-sm font-semibold text-slate-900 mt-3">
                  {periodInvoiceCount === 0
                    ? `Belum ada tagihan untuk ${formatPeriodLabel(selectedPeriod)}`
                    : queue.length === 0
                    ? `Tidak ada pengingat yang menunggu untuk ${formatPeriodLabel(selectedPeriod)}`
                    : 'Semua pengingat di antrean sudah diproses'}
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Pengingat aktif otomatis mulai tanggal 15 setiap bulan dan pada akhir bulan (jatuh tempo / masa isolasi).
                </p>
                {missingActiveCount > 0 && (
                  <button
                    onClick={() => onGeneratePeriodInvoices(selectedPeriod)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Buat Tagihan {formatPeriodLabel(selectedPeriod)} ({missingActiveCount})
                  </button>
                )}
                {skippedIds.length > 0 && (
                  <button
                    onClick={() => setSkippedIds([])}
                    className="mt-4 ml-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Tampilkan ulang yang dilewati ({skippedIds.length})
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Full Queue Table */}
          {queue.length > 0 && (
            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Daftar Lengkap Antrean</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <tr>
                      <th className="px-6 py-3">Pelanggan</th>
                      <th className="px-4 py-3">Aturan Otomatis</th>
                      <th className="px-4 py-3">Jatuh Tempo</th>
                      <th className="px-4 py-3 text-right">Tagihan</th>
                      <th className="px-4 py-3">Status Hari Ini</th>
                      <th className="px-6 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {queue.map((item) => {
                      const msg = interpolateMessage(item.rule.template, {
                        customer: item.customer,
                        invoice: item.invoice,
                        settings,
                      });
                      const href = buildWhatsAppUrl(item.customer.phone, msg);

                      return (
                        <tr key={item.invoice.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-6 py-3.5">
                            <div className="font-medium text-slate-900">{item.customer.name}</div>
                            <div className="text-xs text-slate-500 tabular-nums">
                              {formatPhoneDisplay(item.customer.phone)}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs">
                            <span
                              className={
                                item.diffDays > 0
                                  ? 'font-medium text-red-700'
                                  : item.diffDays === 0
                                  ? 'font-medium text-amber-700'
                                  : 'text-slate-700'
                              }
                            >
                              {item.rule.label}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                            {formatDateID(item.invoice.dueDate)}
                          </td>
                          <td className="px-4 py-3.5 text-right text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatRupiah(item.invoice.totalAmount)}
                          </td>
                          <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                            {item.alreadySentToday ? (
                              <span className="text-green-700 font-medium">Sudah dikirim</span>
                            ) : (
                              <span className="text-amber-700">Menunggu</span>
                            )}
                          </td>
                          <td className="px-6 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => copyText(item.invoice.id, msg)}
                                className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white h-8 w-8 text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                                title="Salin pesan"
                                aria-label="Salin pesan"
                              >
                                {copiedKey === item.invoice.id ? (
                                  <Check className="h-3.5 w-3.5 text-green-700" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() =>
                                  onLogReminder(
                                    item.invoice,
                                    item.customer,
                                    item.rule.id,
                                    item.rule.label,
                                    msg
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100 transition-colors"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                {item.alreadySentToday ? 'Kirim Ulang' : 'Kirim WA'}
                              </a>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: RULES & TEMPLATES */}
      {subTab === 'rules' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Rules list */}
          <div className="lg:col-span-5 rounded-xl bg-white border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Jadwal Otomatis &amp; Template</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Hanya 2 jadwal aktif: mulai pembayaran tanggal 15 &amp; jatuh tempo / isolasi akhir bulan.
              </p>
            </div>
            <div className="divide-y divide-slate-100">
              {settings.autoReminderRules.map((rule) => (
                <div
                  key={rule.id}
                  onClick={() => setSelectedRuleId(rule.id)}
                  className={`flex items-start justify-between gap-3 px-5 py-4 cursor-pointer transition-colors ${
                    selectedRuleId === rule.id ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{rule.label}</div>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                      {rule.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleRule(rule.id);
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                      rule.enabled ? 'bg-teal-700' : 'bg-slate-200'
                    }`}
                    role="switch"
                    aria-checked={rule.enabled}
                    aria-label={`Aktifkan ${rule.label}`}
                  >
                    <span
                      className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                        rule.enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              ))}

              {/* Receipt WA template selector */}
              <div
                onClick={() => setSelectedRuleId('receipt')}
                className={`flex items-start justify-between gap-3 px-5 py-4 cursor-pointer transition-colors ${
                  selectedRuleId === 'receipt' ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    Struk Pembayaran Lunas
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                    Digunakan saat mengirim bukti pembayaran dari tombol Kirim Struk via WA.
                  </p>
                </div>
                <span className="text-xs font-medium text-teal-700 shrink-0 pt-0.5">Aktif</span>
              </div>
            </div>
          </div>

          {/* Template Editor & Live Preview */}
          <div className="lg:col-span-7 rounded-xl bg-white border border-slate-200 p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {selectedRuleId === 'receipt'
                    ? 'Edit Template Struk Pembayaran'
                    : `Edit Template — ${activeRule?.label}`}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                  Variabel <code className="font-mono text-teal-800">{'{rekening}'}</code> otomatis terisi{' '}
                  <strong className="text-slate-700">{settings.bankAccounts.length} rekening &amp; e-wallet</strong>{' '}
                  Anda dari menu Pengaturan (lihat kolom Pratinjau Hasil Akhir).
                </p>
              </div>
              {activeTemplateText.includes('{rekening}') && settings.bankAccounts.length > 0 && (
                <button
                  type="button"
                  onClick={handleExpandBankAccountsIntoTemplate}
                  className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Tampilkan Nomor Langsung
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {TEMPLATE_TOKENS.map((tok) => (
                <button
                  key={tok}
                  type="button"
                  onClick={() => insertToken(tok)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-700 hover:bg-teal-50 hover:border-teal-200 hover:text-teal-800 transition-colors cursor-pointer"
                >
                  {tok}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
              <div>
                <div className="text-xs font-medium text-slate-500 mb-1.5">
                  Format Template (bisa diedit)
                </div>
                <textarea
                  rows={16}
                  value={activeTemplateText}
                  onChange={(e) => handleTemplateChange(selectedRuleId, e.target.value)}
                  className="w-full rounded-lg border border-slate-300 p-3.5 text-xs leading-relaxed text-slate-900 focus:border-teal-700 font-mono"
                />
              </div>

              <div>
                <div className="text-xs font-medium text-teal-700 mb-1.5">
                  Pratinjau Hasil Akhir ({sampleCustomer.name})
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-800 whitespace-pre-line leading-relaxed max-h-[348px] overflow-y-auto">
                  {livePreviewMessage}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: HISTORY LOG */}
      {subTab === 'history' && (
        <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Riwayat Pengiriman WhatsApp — {formatPeriodLabel(selectedPeriod)}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Mencatat setiap pengingat dan struk periode ini yang dibuka ke WhatsApp.
              </p>
            </div>
            {logs.length > 0 && (
              <button
                onClick={onClearLogs}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Bersihkan Riwayat
              </button>
            )}
          </div>

          {periodLogs.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-slate-500">
              Belum ada riwayat pengiriman WhatsApp untuk {formatPeriodLabel(selectedPeriod)}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Waktu</th>
                    <th className="px-4 py-3">Pelanggan</th>
                    <th className="px-4 py-3">Jenis Pesan</th>
                    <th className="px-6 py-3">Cuplikan Pesan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...periodLogs]
                    .sort((a, b) => b.sentAt.localeCompare(a.sentAt))
                    .map((log) => {
                      const liveCust = customerMap.get(log.customerId);
                      return (
                        <tr key={log.id} className="hover:bg-slate-50/70">
                          <td className="px-6 py-3 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                            {formatDateTimeID(log.sentAt)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-sm font-medium text-slate-900">
                              {liveCust?.name || log.customerName}
                            </div>
                            <div className="text-xs text-slate-500 tabular-nums">
                              {formatPhoneDisplay(liveCust?.phone || log.phone)}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                            {log.ruleLabel}
                          </td>
                          <td className="px-6 py-3 text-xs text-slate-600 max-w-md truncate">
                            {log.messagePreview}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
