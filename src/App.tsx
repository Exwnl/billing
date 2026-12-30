import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Menu,
  MessageCircle,
  Package,
  ReceiptText,
  Settings,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import {
  AppTab,
  BillingDatabase,
  BusinessSettings,
  Customer,
  InternetPackage,
  Invoice,
  PaymentMethod,
  ReminderRuleId,
} from './types/billing';
import { createSeedDatabase } from './data/seed';
import {
  buildDueDate,
  formatPeriodLabel,
  generateId,
  getCurrentMonthKey,
  getMonthKeyOffset,
} from './utils/format';
import {
  computeAutoReminderQueue,
  loadDatabase,
  reconcileUnpaidInvoices,
  saveDatabase,
} from './utils/storage';
import { DashboardView } from './components/DashboardView';
import { InvoicesView } from './components/InvoicesView';
import { CustomersView } from './components/CustomersView';
import { PackagesView } from './components/PackagesView';
import { RemindersView } from './components/RemindersView';
import { SettingsView } from './components/SettingsView';
import { ReceiptModal } from './components/ReceiptModal';
import { PaymentModal } from './components/PaymentModal';
import { ConfirmModal } from './components/ConfirmModal';
import { Toast, ToastMessage } from './components/Toast';

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'invoices', label: 'Tagihan & Struk', icon: ReceiptText },
  { id: 'reminders', label: 'Pengingat WA', icon: MessageCircle },
  { id: 'customers', label: 'Pelanggan', icon: Users },
  { id: 'packages', label: 'Paket Internet', icon: Package },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
];

const PAGE_TITLES: Record<AppTab, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Ringkasan Keuangan',
    subtitle: 'Pantau pemasukan, piutang, dan penagihan harian dalam satu layar.',
  },
  invoices: {
    title: 'Tagihan & Cetak Struk',
    subtitle: 'Kelola pembayaran bulanan, buat tagihan otomatis, dan cetak struk pelanggan.',
  },
  reminders: {
    title: 'Pengingat Otomatis WhatsApp',
    subtitle: 'Antrean pengingat jatuh tempo harian dengan template pesan yang bisa diubah.',
  },
  customers: {
    title: 'Data Pelanggan',
    subtitle: 'Kelola alamat, nomor WhatsApp, jadwal jatuh tempo, dan riwayat bayar.',
  },
  packages: {
    title: 'Paket Internet',
    subtitle: 'Daftar kecepatan dan harga langganan bulanan layanan internet Anda.',
  },
  settings: {
    title: 'Pengaturan Usaha',
    subtitle: 'Profil usaha untuk kop struk, daftar rekening, dan backup data lokal.',
  },
};

export default function App() {
  const [db, setDb] = useState<BillingDatabase>(() => loadDatabase());
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [selectedPeriod, setSelectedPeriod] = useState<string>(() => getCurrentMonthKey());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [receiptInvoice, setReceiptInvoice] = useState<Invoice | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    saveDatabase(db);
  }, [db]);

  const showToast = (text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = generateId('toast');
    setToast({ id, text, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 3200);
  };

  const customerMap = useMemo(
    () => new Map(db.customers.map((c) => [c.id, c])),
    [db.customers]
  );

  const reminderQueue = useMemo(
    () =>
      computeAutoReminderQueue(
        db.invoices,
        db.customers,
        db.settings.autoReminderRules,
        db.reminderLogs,
        selectedPeriod
      ),
    [db.invoices, db.customers, db.settings.autoReminderRules, db.reminderLogs, selectedPeriod]
  );

  const pendingWaCount = reminderQueue.filter((q) => !q.alreadySentToday).length;

  const logReminder = (
    invoice: Invoice,
    customer: Customer,
    ruleId: ReminderRuleId | 'manual' | 'receipt',
    ruleLabel: string,
    message: string
  ) => {
    const entry = {
      id: generateId('log'),
      invoiceId: invoice.id,
      customerId: customer.id,
      customerName: customer.name,
      phone: customer.phone,
      period: invoice.period,
      ruleId,
      ruleLabel,
      messagePreview: message.replace(/\n+/g, ' ').slice(0, 120),
      sentAt: new Date().toISOString(),
    };
    setDb((prev) => ({
      ...prev,
      reminderLogs: [entry, ...prev.reminderLogs],
    }));
    showToast(`Membuka WhatsApp untuk ${customer.name}.`);
  };

  const handleConfirmPayment = (payload: {
    invoiceId: string;
    paymentMethod: PaymentMethod;
    paidDate: string;
    discount: number;
    extraFee: number;
    collectorName: string;
    paymentNote: string;
    openReceiptAfter: boolean;
  }) => {
    const nowTime = new Date();
    const hh = String(nowTime.getHours()).padStart(2, '0');
    const mm = String(nowTime.getMinutes()).padStart(2, '0');
    const paidAtIso = `${payload.paidDate}T${hh}:${mm}:00`;

    let updatedTarget: Invoice | null = null;
    setDb((prev) => ({
      ...prev,
      invoices: prev.invoices.map((inv) => {
        if (inv.id !== payload.invoiceId) return inv;
        const totalAmount = Math.max(0, inv.baseAmount + payload.extraFee - payload.discount);
        updatedTarget = {
          ...inv,
          discount: payload.discount,
          extraFee: payload.extraFee,
          totalAmount,
          status: 'paid',
          paidAt: paidAtIso,
          paymentMethod: payload.paymentMethod,
          collectorName: payload.collectorName,
          paymentNote: payload.paymentNote || undefined,
        };
        return updatedTarget;
      }),
    }));

    setPayingInvoice(null);
    showToast('Pembayaran berhasil dicatat dan ditandai lunas.');

    if (payload.openReceiptAfter && updatedTarget) {
      setReceiptInvoice(updatedTarget);
    }
  };

  const handleRevertPayment = (invoice: Invoice) => {
    const customer = customerMap.get(invoice.customerId);
    setConfirmState({
      title: 'Batalkan status lunas?',
      description: `Tagihan ${invoice.invoiceNumber} milik ${
        customer?.name || 'pelanggan'
      } akan dikembalikan ke status belum lunas.`,
      confirmLabel: 'Ya, Batalkan Lunas',
      danger: true,
      onConfirm: () => {
        setDb((prev) => ({
          ...prev,
          invoices: prev.invoices.map((inv) =>
            inv.id === invoice.id
              ? {
                  ...inv,
                  status: 'unpaid',
                  paidAt: undefined,
                  paymentMethod: undefined,
                  collectorName: undefined,
                }
              : inv
          ),
        }));
        setConfirmState(null);
        showToast('Status tagihan dikembalikan ke belum lunas.', 'info');
      },
    });
  };

  const handleGeneratePeriodInvoices = (period: string) => {
    const pkgMap = new Map(db.packages.map((p) => [p.id, p]));
    const existingCustomerIds = new Set(
      db.invoices.filter((inv) => inv.period === period).map((inv) => inv.customerId)
    );
    const compactPeriod = period.replace('-', '');

    const newInvoices: Invoice[] = [];
    let seq = db.invoices.filter((inv) => inv.period === period).length + 1;

    for (const cust of db.customers) {
      if (cust.status !== 'aktif') continue;
      if (existingCustomerIds.has(cust.id)) continue;
      const pkg = pkgMap.get(cust.packageId);
      if (!pkg) continue;

      newInvoices.push({
        id: `inv-${compactPeriod}-${cust.id}-${Date.now().toString(36)}`,
        invoiceNumber: `INV-${compactPeriod}-${String(seq).padStart(3, '0')}`,
        customerId: cust.id,
        packageId: pkg.id,
        packageNameSnapshot: `${pkg.name} (${pkg.speedMbps} Mbps)`,
        period,
        dueDate: buildDueDate(period, cust.dueDay),
        baseAmount: pkg.price,
        discount: 0,
        extraFee: 0,
        totalAmount: pkg.price,
        status: 'unpaid',
      });
      seq++;
    }

    if (newInvoices.length === 0) {
      showToast(`Semua pelanggan aktif sudah memiliki tagihan untuk ${formatPeriodLabel(period)}.`, 'info');
      return;
    }

    setDb((prev) => ({
      ...prev,
      invoices: [...prev.invoices, ...newInvoices],
    }));
    showToast(`${newInvoices.length} tagihan baru dibuat untuk ${formatPeriodLabel(period)}.`);
  };

  const handleSaveCustomer = (
    payload: Omit<Customer, 'id' | 'code'>,
    existingId?: string
  ) => {
    if (existingId) {
      let syncedCount = 0;
      setDb((prev) => {
        const nextCustomers = prev.customers.map((c) =>
          c.id === existingId ? { ...c, ...payload } : c
        );
        const reconciled = reconcileUnpaidInvoices(prev.invoices, nextCustomers, prev.packages);
        syncedCount = reconciled.updatedCount;
        return {
          ...prev,
          customers: nextCustomers,
          invoices: reconciled.invoices,
        };
      });
      showToast(
        syncedCount > 0
          ? `Data pelanggan diperbarui & disinkronkan ke ${syncedCount} tagihan belum lunas.`
          : 'Data pelanggan berhasil diperbarui.'
      );
      return;
    }

    const maxNum = db.customers.reduce((max, c) => {
      const m = c.code.match(/(\d+)$/);
      const num = m ? Number(m[1]) : 0;
      return Math.max(max, num);
    }, 0);

    const newCustomer: Customer = {
      id: generateId('cust'),
      code: `NET-${String(maxNum + 1).padStart(3, '0')}`,
      ...payload,
    };

    setDb((prev) => ({
      ...prev,
      customers: [...prev.customers, newCustomer],
    }));
    showToast(`Pelanggan baru ${newCustomer.name} (${newCustomer.code}) ditambahkan.`);
  };

  const handleDeleteCustomer = (customer: Customer) => {
    setConfirmState({
      title: `Hapus pelanggan ${customer.name}?`,
      description:
        'Pelanggan ini akan dihapus dari daftar. Riwayat tagihan terkait pelanggan ini juga akan dihapus secara permanen dari data lokal.',
      confirmLabel: 'Hapus Pelanggan',
      danger: true,
      onConfirm: () => {
        setDb((prev) => ({
          ...prev,
          customers: prev.customers.filter((c) => c.id !== customer.id),
          invoices: prev.invoices.filter((i) => i.customerId !== customer.id),
        }));
        setConfirmState(null);
        showToast(`Pelanggan ${customer.name} dihapus.`, 'info');
      },
    });
  };

  const handleSavePackage = (
    payload: Omit<InternetPackage, 'id'>,
    existingId?: string
  ) => {
    if (existingId) {
      let syncedCount = 0;
      setDb((prev) => {
        const nextPackages = prev.packages.map((p) =>
          p.id === existingId ? { ...p, ...payload } : p
        );
        const reconciled = reconcileUnpaidInvoices(prev.invoices, prev.customers, nextPackages);
        syncedCount = reconciled.updatedCount;
        return {
          ...prev,
          packages: nextPackages,
          invoices: reconciled.invoices,
        };
      });
      showToast(
        syncedCount > 0
          ? `Paket diperbarui & disinkronkan ke ${syncedCount} tagihan belum lunas.`
          : 'Paket internet berhasil diperbarui.'
      );
      return;
    }

    const newPkg: InternetPackage = {
      id: generateId('pkg'),
      ...payload,
    };
    setDb((prev) => ({
      ...prev,
      packages: [...prev.packages, newPkg],
    }));
    showToast(`Paket "${newPkg.name}" berhasil ditambahkan.`);
  };

  const handleDeletePackage = (pkg: InternetPackage) => {
    const usedByCount = db.customers.filter((c) => c.packageId === pkg.id).length;
    if (usedByCount > 0) {
      showToast(
        `Paket "${pkg.name}" masih digunakan oleh ${usedByCount} pelanggan. Pindahkan pelanggan terlebih dahulu.`,
        'warning'
      );
      return;
    }
    setConfirmState({
      title: `Hapus paket ${pkg.name}?`,
      description: 'Paket internet ini akan dihapus dari pilihan langganan.',
      confirmLabel: 'Hapus Paket',
      danger: true,
      onConfirm: () => {
        setDb((prev) => ({
          ...prev,
          packages: prev.packages.filter((p) => p.id !== pkg.id),
        }));
        setConfirmState(null);
        showToast(`Paket "${pkg.name}" dihapus.`, 'info');
      },
    });
  };

  const handleUpdateSettings = (next: BusinessSettings) => {
    setDb((prev) => ({ ...prev, settings: next }));
  };

  const handleImportDatabase = (imported: BillingDatabase) => {
    setDb(imported);
    showToast('Data backup berhasil dipulihkan.');
  };

  const handleClearLogs = () => {
    setConfirmState({
      title: 'Bersihkan riwayat pengiriman?',
      description: 'Semua catatan riwayat pesan WhatsApp akan dihapus dari browser lokal.',
      confirmLabel: 'Bersihkan',
      danger: true,
      onConfirm: () => {
        setDb((prev) => ({ ...prev, reminderLogs: [] }));
        setConfirmState(null);
        showToast('Riwayat pengiriman dibersihkan.', 'info');
      },
    });
  };

  const handleResetDemo = () => {
    setConfirmState({
      title: 'Reset ke data contoh awal?',
      description:
        'Semua perubahan lokal Anda akan diganti kembali dengan data contoh bawaan aplikasi. Pastikan Anda sudah mengunduh backup JSON jika perlu.',
      confirmLabel: 'Ya, Reset Data',
      danger: true,
      onConfirm: () => {
        const fresh = createSeedDatabase();
        setDb(fresh);
        setSelectedPeriod(getCurrentMonthKey());
        setConfirmState(null);
        showToast('Data berhasil dikembalikan ke data contoh awal.');
      },
    });
  };

  const pageMeta = PAGE_TITLES[activeTab];
  const payingCustomer = payingInvoice ? customerMap.get(payingInvoice.customerId) : undefined;
  const receiptCustomer = receiptInvoice ? customerMap.get(receiptInvoice.customerId) : undefined;

  const navigateTo = (tab: AppTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[248px] lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white no-print">
        <div className="flex h-16 items-center gap-2.5 px-6 border-b border-slate-200">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white shrink-0">
            <Wifi className="h-4 w-4" />
          </div>
          <span className="text-base font-bold tracking-tight text-slate-950 truncate">
            {db.settings.businessName}
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${active ? 'text-teal-700' : 'text-slate-400'}`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'reminders' && pendingWaCount > 0 && (
                  <span className="text-xs font-semibold tabular-nums text-amber-700">
                    {pendingWaCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 px-5 py-4 text-xs text-slate-500">
          <div className="font-medium text-slate-700">Mode Localhost</div>
          <div className="mt-0.5 tabular-nums">
            {db.customers.filter((c) => c.status === 'aktif').length} pelanggan aktif
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-slate-900/40 no-print"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-64 max-w-[80vw] h-full bg-white border-r border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-14 items-center justify-between px-4 border-b border-slate-200">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-teal-700 text-white shrink-0">
                  <Wifi className="h-3.5 w-3.5" />
                </div>
                <span className="text-sm font-bold text-slate-950 truncate">
                  {db.settings.businessName}
                </span>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                aria-label="Tutup menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-teal-50 text-teal-800'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`h-4 w-4 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
                      {item.label}
                    </span>
                    {item.id === 'reminders' && pendingWaCount > 0 && (
                      <span className="text-xs font-semibold tabular-nums text-amber-700">
                        {pendingWaCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[248px] flex flex-col min-w-0">
        {/* Top Bar (compact single row) */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 shrink-0"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-950 truncate">
              {pageMeta.title}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(activeTab === 'dashboard' ||
              activeTab === 'invoices' ||
              activeTab === 'reminders') && (
              <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  onClick={() => setSelectedPeriod((p) => getMonthKeyOffset(p, -1))}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-white hover:text-slate-900 transition-colors cursor-pointer"
                  aria-label="Bulan sebelumnya"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="px-2 sm:px-3 text-xs font-semibold text-slate-800 whitespace-nowrap tabular-nums">
                  {formatPeriodLabel(selectedPeriod, true)}
                </span>
                <button
                  onClick={() => setSelectedPeriod((p) => getMonthKeyOffset(p, 1))}
                  className="flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-white hover:text-slate-900 transition-colors cursor-pointer"
                  aria-label="Bulan berikutnya"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Viewport Body */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1320px] w-full mx-auto no-print">
          <p className="text-xs text-slate-500 mb-5">{pageMeta.subtitle}</p>

          {activeTab === 'dashboard' && (
            <DashboardView
              selectedPeriod={selectedPeriod}
              customers={db.customers}
              invoices={db.invoices}
              settings={db.settings}
              pendingReminderQueue={reminderQueue}
              onNavigate={navigateTo}
              onPayInvoice={(inv) => setPayingInvoice(inv)}
              onPrintInvoice={(inv) => setReceiptInvoice(inv)}
              onLogWaReminder={(inv, cust, label, msg) =>
                logReminder(inv, cust, 'manual', label, msg)
              }
            />
          )}

          {activeTab === 'invoices' && (
            <InvoicesView
              selectedPeriod={selectedPeriod}
              customers={db.customers}
              invoices={db.invoices}
              settings={db.settings}
              onGeneratePeriodInvoices={handleGeneratePeriodInvoices}
              onPayInvoice={(inv) => setPayingInvoice(inv)}
              onRevertPayment={handleRevertPayment}
              onPrintInvoice={(inv) => setReceiptInvoice(inv)}
              onLogWaSent={(inv, cust, label, msg) =>
                logReminder(
                  inv,
                  cust,
                  inv.status === 'paid' ? 'receipt' : 'manual',
                  label,
                  msg
                )
              }
            />
          )}

          {activeTab === 'reminders' && (
            <RemindersView
              selectedPeriod={selectedPeriod}
              queue={reminderQueue}
              customers={db.customers}
              invoices={db.invoices}
              logs={db.reminderLogs}
              settings={db.settings}
              onGeneratePeriodInvoices={handleGeneratePeriodInvoices}
              onLogReminder={logReminder}
              onUpdateSettings={handleUpdateSettings}
              onClearLogs={handleClearLogs}
            />
          )}

          {activeTab === 'customers' && (
            <CustomersView
              customers={db.customers}
              packages={db.packages}
              invoices={db.invoices}
              onSaveCustomer={handleSaveCustomer}
              onDeleteCustomer={handleDeleteCustomer}
              onPayInvoice={(inv) => setPayingInvoice(inv)}
              onPrintInvoice={(inv) => setReceiptInvoice(inv)}
            />
          )}

          {activeTab === 'packages' && (
            <PackagesView
              packages={db.packages}
              customers={db.customers}
              onSavePackage={handleSavePackage}
              onDeletePackage={handleDeletePackage}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              db={db}
              onUpdateSettings={handleUpdateSettings}
              onImportDatabase={handleImportDatabase}
              onRequestResetDemo={handleResetDemo}
              onNotify={(text) => showToast(text)}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {payingInvoice && payingCustomer && (
        <PaymentModal
          invoice={payingInvoice}
          customer={payingCustomer}
          defaultCashier={db.settings.defaultCashier}
          onClose={() => setPayingInvoice(null)}
          onConfirmPayment={handleConfirmPayment}
        />
      )}

      {receiptInvoice && receiptCustomer && (
        <ReceiptModal
          invoice={receiptInvoice}
          customer={receiptCustomer}
          settings={db.settings}
          onClose={() => setReceiptInvoice(null)}
          onLogWaSent={(msg) =>
            logReminder(
              receiptInvoice,
              receiptCustomer,
              receiptInvoice.status === 'paid' ? 'receipt' : 'manual',
              receiptInvoice.status === 'paid' ? 'Struk Pembayaran' : 'Tagihan',
              msg
            )
          }
        />
      )}

      {confirmState && (
        <ConfirmModal
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          danger={confirmState.danger}
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
