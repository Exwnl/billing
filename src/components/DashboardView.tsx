import { useMemo } from 'react';
import {
  ArrowRight,
  ClockAlert,
  ExternalLink,
  MessageCircle,
  Printer,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppTab, BusinessSettings, Customer, Invoice } from '../types/billing';
import {
  buildWhatsAppUrl,
  formatCompactRupiah,
  formatDateID,
  formatPeriodLabel,
  formatRupiah,
  getInvoiceDerivedState,
  getMonthKeyOffset,
  interpolateMessage,
} from '../utils/format';
import { AutoReminderItem } from '../utils/storage';

interface DashboardViewProps {
  selectedPeriod: string;
  customers: Customer[];
  invoices: Invoice[];
  settings: BusinessSettings;
  pendingReminderQueue: AutoReminderItem[];
  onNavigate: (tab: AppTab) => void;
  onPayInvoice: (invoice: Invoice) => void;
  onPrintInvoice: (invoice: Invoice) => void;
  onLogWaReminder: (invoice: Invoice, customer: Customer, ruleLabel: string, message: string) => void;
}

export function DashboardView({
  selectedPeriod,
  customers,
  invoices,
  settings,
  pendingReminderQueue,
  onNavigate,
  onPayInvoice,
  onPrintInvoice,
  onLogWaReminder,
}: DashboardViewProps) {
  const customerMap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);

  const stats = useMemo(() => {
    const periodInvoices = invoices.filter((inv) => inv.period === selectedPeriod);
    const prevPeriod = getMonthKeyOffset(selectedPeriod, -1);
    const prevInvoices = invoices.filter((inv) => inv.period === prevPeriod);

    const paidInvoices = periodInvoices.filter((inv) => inv.status === 'paid');
    const unpaidInvoices = periodInvoices.filter((inv) => inv.status === 'unpaid');

    const totalRevenue = paidInvoices.reduce((s, i) => s + i.totalAmount, 0);
    const prevRevenue = prevInvoices
      .filter((i) => i.status === 'paid')
      .reduce((s, i) => s + i.totalAmount, 0);
    const revenueDeltaPct =
      prevRevenue > 0 ? Math.round(((totalRevenue - prevRevenue) / prevRevenue) * 100) : null;

    const totalUnpaidPeriod = unpaidInvoices.reduce((s, i) => s + i.totalAmount, 0);
    const totalExpected = totalRevenue + totalUnpaidPeriod;
    const collectionRate = totalExpected > 0 ? Math.round((totalRevenue / totalExpected) * 100) : 0;

    // Total all-time unpaid arrears across all months
    const allUnpaid = invoices.filter((i) => i.status === 'unpaid');
    const totalArrearsAll = allUnpaid.reduce((s, i) => s + i.totalAmount, 0);

    const overdueCount = periodInvoices.filter(
      (i) => getInvoiceDerivedState(i).state === 'terlambat'
    ).length;
    const dueSoonCount = periodInvoices.filter(
      (i) => getInvoiceDerivedState(i).state === 'jatuh_tempo'
    ).length;
    const waitingCount = periodInvoices.filter(
      (i) => getInvoiceDerivedState(i).state === 'belum_lunas'
    ).length;

    const activeCustomers = customers.filter((c) => c.status === 'aktif').length;
    const isolirCustomers = customers.filter((c) => c.status === 'isolir').length;

    // Breakdown by payment method for current period
    const methodTotals: Record<string, number> = {};
    for (const inv of paidInvoices) {
      const m = inv.paymentMethod || 'Tunai';
      methodTotals[m] = (methodTotals[m] || 0) + inv.totalAmount;
    }

    return {
      periodInvoices,
      paidCount: paidInvoices.length,
      unpaidCount: unpaidInvoices.length,
      overdueCount,
      dueSoonCount,
      waitingCount,
      totalRevenue,
      prevRevenue,
      revenueDeltaPct,
      totalUnpaidPeriod,
      totalArrearsAll,
      allUnpaidCount: allUnpaid.length,
      totalExpected,
      collectionRate,
      activeCustomers,
      isolirCustomers,
      methodTotals,
    };
  }, [customers, invoices, selectedPeriod]);

  const chartData = useMemo(() => {
    const months: string[] = [];
    for (let i = -5; i <= 0; i++) {
      months.push(getMonthKeyOffset(selectedPeriod, i));
    }
    return months.map((mKey) => {
      const mInvs = invoices.filter((inv) => inv.period === mKey);
      const lunas = mInvs
        .filter((inv) => inv.status === 'paid')
        .reduce((s, inv) => s + inv.totalAmount, 0);
      const belum = mInvs
        .filter((inv) => inv.status === 'unpaid')
        .reduce((s, inv) => s + inv.totalAmount, 0);
      return {
        name: formatPeriodLabel(mKey, true).split(' ')[0],
        fullLabel: formatPeriodLabel(mKey),
        Lunas: lunas,
        'Belum Bayar': belum,
      };
    });
  }, [invoices, selectedPeriod]);

  const priorityInvoices = useMemo(() => {
    return invoices
      .filter((inv) => inv.status === 'unpaid')
      .map((inv) => ({
        invoice: inv,
        derived: getInvoiceDerivedState(inv),
        customer: customerMap.get(inv.customerId),
      }))
      .filter((x) => Boolean(x.customer))
      .sort((a, b) => b.derived.diffDays - a.derived.diffDays)
      .slice(0, 6);
  }, [invoices, customerMap]);

  const recentPayments = useMemo(() => {
    return invoices
      .filter((inv) => inv.status === 'paid' && inv.paidAt)
      .sort((a, b) => (b.paidAt || '').localeCompare(a.paidAt || ''))
      .slice(0, 5);
  }, [invoices]);

  const totalPendingWa = pendingReminderQueue.filter((q) => !q.alreadySentToday).length;

  const totalPeriodCount = Math.max(1, stats.periodInvoices.length);
  const pctPaid = (stats.paidCount / totalPeriodCount) * 100;
  const pctDueSoon = (stats.dueSoonCount / totalPeriodCount) * 100;
  const pctOverdue = (stats.overdueCount / totalPeriodCount) * 100;
  const pctWaiting = (stats.waitingCount / totalPeriodCount) * 100;

  return (
    <div className="space-y-6">
      {/* Actionable WhatsApp Auto-Reminder Strip */}
      {totalPendingWa > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl bg-gradient-to-r from-teal-50 via-emerald-50/80 to-cyan-50/70 border border-teal-200/80 px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-600/10 text-teal-700">
              <MessageCircle className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-teal-950">
                {totalPendingWa} pengingat WhatsApp siap dikirim ({formatPeriodLabel(selectedPeriod)})
              </div>
              <p className="text-xs text-teal-800 mt-0.5">
                Jadwal aktif: pengingat mulai pembayaran tanggal 15 &amp; jatuh tempo / masa isolasi akhir bulan.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('reminders')}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Buka Antrean WA
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 4-Column Soft Pastel KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-gradient-to-br from-emerald-50/90 to-white border border-emerald-200/80 p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs font-medium text-emerald-900/75">
              Pendapatan {formatPeriodLabel(selectedPeriod, true)}
            </div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl font-bold tracking-tight text-slate-950 tabular-nums">
            {formatRupiah(stats.totalRevenue)}
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            {stats.paidCount} tagihan lunas
            {stats.revenueDeltaPct !== null && (
              <>
                <span aria-hidden="true"> · </span>
                <span
                  className={
                    stats.revenueDeltaPct >= 0
                      ? 'text-emerald-700 font-semibold'
                      : 'text-rose-700 font-semibold'
                  }
                >
                  {stats.revenueDeltaPct >= 0 ? '+' : ''}
                  {stats.revenueDeltaPct}% dr bln lalu
                </span>
              </>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-gradient-to-br from-amber-50/90 to-white border border-amber-200/80 p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs font-medium text-amber-900/75">
              Belum Terbayar (Piutang)
            </div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <ClockAlert className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl font-bold tracking-tight text-slate-950 tabular-nums">
            {formatRupiah(stats.totalArrearsAll)}
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            {stats.allUnpaidCount} tagihan belum lunas
            {stats.overdueCount > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="text-rose-700 font-semibold">{stats.overdueCount} terlambat</span>
              </>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-gradient-to-br from-sky-50/90 to-white border border-sky-200/80 p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs font-medium text-sky-900/75">Tingkat Penagihan</div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-slate-950 tabular-nums">
              {stats.collectionRate}%
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              dr {formatCompactRupiah(stats.totalExpected)}
            </span>
          </div>
          <div className="mt-3 h-2 w-full rounded-full bg-sky-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-teal-600 transition-all"
              style={{ width: `${Math.min(100, stats.collectionRate)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl bg-gradient-to-br from-indigo-50/90 to-white border border-indigo-200/80 p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs font-medium text-indigo-900/75">Pelanggan Aktif</div>
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-700">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2.5 text-2xl font-bold tracking-tight text-slate-950 tabular-nums">
            {stats.activeCustomers}
          </div>
          <div className="mt-2 text-xs text-slate-600 tabular-nums">
            {stats.isolirCustomers > 0 ? (
              <span className="text-amber-700 font-semibold">{stats.isolirCustomers} isolir sementara</span>
            ) : (
              'Semua pelanggan berjalan lancar'
            )}
          </div>
        </div>
      </div>

      {/* Main Chart + Financial Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl bg-white border border-slate-200 p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Arus Kas 6 Bulan Terakhir</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan uang masuk (lunas) dengan tagihan yang belum dibayar.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-teal-700 inline-block" />
                Lunas
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-amber-500 inline-block" />
                Belum Bayar
              </span>
            </div>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={6}>
                <defs>
                  <linearGradient id="paidGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#14b8a6" />
                    <stop offset="100%" stopColor="#0f766e" />
                  </linearGradient>
                  <linearGradient id="unpaidGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fbbf24" />
                    <stop offset="100%" stopColor="#d97706" />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748b', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={68}
                  tickFormatter={(v) => formatCompactRupiah(Number(v))}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: '#f0fdfa' }}
                  formatter={(value) => formatRupiah(Number(value))}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullLabel || ''
                  }
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                    boxShadow: '0 6px 18px rgba(15, 23, 42, 0.08)',
                  }}
                />
                <Bar dataKey="Lunas" fill="url(#paidGrad)" radius={[5, 5, 0, 0]} maxBarSize={34} />
                <Bar dataKey="Belum Bayar" fill="url(#unpaidGrad)" radius={[5, 5, 0, 0]} maxBarSize={34} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Status Distribution & Payment Methods */}
        <div className="rounded-xl bg-white border border-slate-200 p-6 flex flex-col justify-between gap-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Status Tagihan Bulan Ini</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {formatPeriodLabel(selectedPeriod)} · {stats.periodInvoices.length} total tagihan
            </p>

            {/* Stacked bar */}
            <div className="mt-4 flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
              {pctPaid > 0 && (
                <div className="bg-emerald-500 h-full transition-all" style={{ width: `${pctPaid}%` }} />
              )}
              {pctDueSoon > 0 && (
                <div className="bg-amber-400 h-full transition-all" style={{ width: `${pctDueSoon}%` }} />
              )}
              {pctOverdue > 0 && (
                <div className="bg-rose-500 h-full transition-all" style={{ width: `${pctOverdue}%` }} />
              )}
              {pctWaiting > 0 && (
                <div className="bg-sky-200 h-full transition-all" style={{ width: `${pctWaiting}%` }} />
              )}
            </div>

            <dl className="mt-4 divide-y divide-slate-100 text-xs">
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-700 flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
                  Lunas
                </dt>
                <dd className="font-semibold text-emerald-700 tabular-nums">{stats.paidCount} org</dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-700 flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-xs bg-amber-400" />
                  Jatuh tempo segera
                </dt>
                <dd className="font-semibold text-amber-700 tabular-nums">{stats.dueSoonCount} org</dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-700 flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
                  Terlambat bayar
                </dt>
                <dd className="font-semibold text-rose-700 tabular-nums">{stats.overdueCount} org</dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-700 flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-xs bg-sky-200" />
                  Belum jatuh tempo
                </dt>
                <dd className="font-semibold text-slate-700 tabular-nums">{stats.waitingCount} org</dd>
              </div>
            </dl>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <div className="text-xs font-medium text-slate-500 mb-2.5">Metode Pembayaran Masuk</div>
            {Object.keys(stats.methodTotals).length === 0 ? (
              <p className="text-xs text-slate-400">Belum ada pembayaran di periode ini.</p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {Object.entries(stats.methodTotals)
                  .sort((a, b) => b[1] - a[1])
                  .map(([method, total]) => {
                    const share = stats.totalRevenue > 0 ? Math.round((total / stats.totalRevenue) * 100) : 0;
                    const barColor =
                      method === 'Transfer Bank'
                        ? 'bg-sky-500'
                        : method === 'Tunai'
                        ? 'bg-emerald-500'
                        : method === 'QRIS'
                        ? 'bg-violet-500'
                        : 'bg-amber-500';
                    return (
                      <div key={method} className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-700">{method}</span>
                          <span className="font-semibold text-slate-900 tabular-nums">
                            {formatRupiah(total)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${share}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Split: Priority Collection & Recent Payments */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 rounded-xl bg-white border border-slate-200 overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Prioritas Penagihan</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Urutan dari tagihan paling mendesak untuk segera ditagih atau diingatkan.
              </p>
            </div>
            <button
              onClick={() => onNavigate('invoices')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap cursor-pointer"
            >
              Lihat semua tagihan
            </button>
          </div>

          {priorityInvoices.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-900">Semua tagihan sudah lunas</p>
              <p className="text-xs text-slate-500 mt-1">
                Tidak ada tunggakan aktif saat ini.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Pelanggan</th>
                    <th className="px-4 py-3">Jatuh Tempo</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Tagihan</th>
                    <th className="px-6 py-3 text-right">Aksi Cepat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {priorityInvoices.map(({ invoice, derived, customer }) => {
                    if (!customer) return null;
                    const currentMonth = new Date().toISOString().slice(0, 7);
                    const isEndOrPast =
                      invoice.period < currentMonth || derived.diffDays >= 0;
                    const ruleTemplate = isEndOrPast
                      ? settings.autoReminderRules.find((r) => r.id === 'end_of_month_isolir')
                          ?.template
                      : settings.autoReminderRules.find((r) => r.id === 'start_billing_15')
                          ?.template;
                    const waMsg = interpolateMessage(
                      ruleTemplate || settings.autoReminderRules[0].template,
                      { customer, invoice, settings }
                    );
                    const waHref = buildWhatsAppUrl(customer.phone, waMsg);

                    return (
                      <tr key={invoice.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="px-6 py-3.5">
                          <div className="font-medium text-slate-900">{customer.name}</div>
                          <div className="text-xs text-slate-500">
                            {customer.code} · {formatPeriodLabel(invoice.period, true)}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {formatDateID(invoice.dueDate)}
                        </td>
                        <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                          <span
                            className={
                              derived.state === 'terlambat'
                                ? 'font-medium text-red-700'
                                : derived.state === 'jatuh_tempo'
                                ? 'font-medium text-amber-700'
                                : 'text-slate-600'
                            }
                          >
                            {derived.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatRupiah(invoice.totalAmount)}
                        </td>
                        <td className="px-6 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() =>
                                onLogWaReminder(invoice, customer, 'Pengingat Cepat', waMsg)
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                              title="Kirim pengingat WhatsApp"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              WA
                            </a>
                            <button
                              onClick={() => onPayInvoice(invoice)}
                              className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800 transition-colors cursor-pointer"
                            >
                              <Wallet className="h-3.5 w-3.5" />
                              Bayar
                            </button>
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

        {/* Recent Paid Receipts */}
        <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Pembayaran Terbaru</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Klik ikon cetak untuk mencetak ulang struk.
            </p>
          </div>
          {recentPayments.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-slate-500">
              Belum ada pembayaran tercatat.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentPayments.map((inv) => {
                const cust = customerMap.get(inv.customerId);
                return (
                  <li
                    key={inv.id}
                    className="flex items-center justify-between gap-3 px-6 py-3.5 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-slate-900">
                        {cust?.name || 'Pelanggan'}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {inv.paymentMethod} · {formatDateID(inv.paidAt)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-sm font-semibold text-green-700 tabular-nums">
                        {formatRupiah(inv.totalAmount)}
                      </span>
                      <button
                        onClick={() => onPrintInvoice(inv)}
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                        title="Cetak struk"
                        aria-label="Cetak struk"
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
