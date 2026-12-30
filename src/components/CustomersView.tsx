import { FormEvent, useMemo, useState } from 'react';
import {
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { Customer, CustomerStatus, InternetPackage, Invoice } from '../types/billing';
import {
  formatDateID,
  formatDueDayLabel,
  formatPeriodLabel,
  formatPhoneDisplay,
  formatRupiah,
  getInvoiceDerivedState,
  getTodayISO,
  normalizePhoneWA,
} from '../utils/format';

interface CustomersViewProps {
  customers: Customer[];
  packages: InternetPackage[];
  invoices: Invoice[];
  onSaveCustomer: (customer: Omit<Customer, 'id' | 'code'>, existingId?: string) => void;
  onDeleteCustomer: (customer: Customer) => void;
  onPayInvoice: (invoice: Invoice) => void;
  onPrintInvoice: (invoice: Invoice) => void;
}

export function CustomersView({
  customers,
  packages,
  invoices,
  onSaveCustomer,
  onDeleteCustomer,
  onPayInvoice,
  onPrintInvoice,
}: CustomersViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'semua' | CustomerStatus>('semua');
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [detailCustomerId, setDetailCustomerId] = useState<string | null>(null);
  const detailCustomer = useMemo(
    () => (detailCustomerId ? customers.find((c) => c.id === detailCustomerId) || null : null),
    [customers, detailCustomerId]
  );

  // Form states
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [packageId, setPackageId] = useState(packages[0]?.id || '');
  const [dueDay, setDueDay] = useState(10);
  const [installDate, setInstallDate] = useState(getTodayISO());
  const [status, setStatus] = useState<CustomerStatus>('aktif');
  const [pppoeUser, setPppoeUser] = useState('');
  const [notes, setNotes] = useState('');

  const pkgMap = useMemo(() => new Map(packages.map((p) => [p.id, p])), [packages]);

  const openCreateForm = () => {
    setEditingCustomer(null);
    setName('');
    setPhone('');
    setAddress('');
    setPackageId(packages[0]?.id || '');
    setDueDay(31);
    setInstallDate(getTodayISO());
    setStatus('aktif');
    setPppoeUser('');
    setNotes('');
    setIsFormOpen(true);
  };

  const openEditForm = (cust: Customer) => {
    setEditingCustomer(cust);
    setName(cust.name);
    setPhone(formatPhoneDisplay(cust.phone).replace(/-/g, ''));
    setAddress(cust.address);
    setPackageId(cust.packageId);
    setDueDay(cust.dueDay);
    setInstallDate(cust.installDate);
    setStatus(cust.status);
    setPppoeUser(cust.pppoeUser || '');
    setNotes(cust.notes || '');
    setIsFormOpen(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !packageId) return;
    onSaveCustomer(
      {
        name: name.trim(),
        phone: normalizePhoneWA(phone),
        address: address.trim(),
        packageId,
        dueDay: Math.min(31, Math.max(1, Number(dueDay) || 1)),
        installDate,
        status,
        pppoeUser: pppoeUser.trim() || undefined,
        notes: notes.trim() || undefined,
      },
      editingCustomer?.id
    );
    setIsFormOpen(false);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (statusFilter !== 'semua' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.pppoeUser || '').toLowerCase().includes(q)
      );
    });
  }, [customers, search, statusFilter]);

  const unpaidCountByCustomer = useMemo(() => {
    const counts = new Map<string, number>();
    for (const inv of invoices) {
      if (inv.status === 'unpaid') {
        counts.set(inv.customerId, (counts.get(inv.customerId) || 0) + 1);
      }
    }
    return counts;
  }, [invoices]);

  const detailInvoices = useMemo(() => {
    if (!detailCustomer) return [];
    return invoices
      .filter((i) => i.customerId === detailCustomer.id)
      .sort((a, b) => b.period.localeCompare(a.period));
  }, [detailCustomer, invoices]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-white border border-slate-200 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, alamat, WA, PPPoE..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-700"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { id: 'semua', label: 'Semua' },
                { id: 'aktif', label: 'Aktif' },
                { id: 'isolir', label: 'Isolir' },
                { id: 'nonaktif', label: 'Nonaktif' },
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

        <button
          onClick={openCreateForm}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Tambah Pelanggan
        </button>
      </div>

      {/* Table */}
      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-semibold text-slate-900">Belum ada pelanggan yang cocok</p>
            <p className="text-xs text-slate-500 mt-1">
              Tambahkan pelanggan baru atau ubah kata kunci pencarian.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Pelanggan</th>
                  <th className="px-4 py-3">No. WhatsApp</th>
                  <th className="px-4 py-3">Paket</th>
                  <th className="px-4 py-3 text-center">Jatuh Tempo</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((cust) => {
                  const pkg = pkgMap.get(cust.packageId);
                  const unpaidCount = unpaidCountByCustomer.get(cust.id) || 0;
                  return (
                    <tr
                      key={cust.id}
                      onClick={() => setDetailCustomerId(cust.id)}
                      className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                    >
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-slate-900">{cust.name}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          <span className="tabular-nums">{cust.code}</span> · {cust.address}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {formatPhoneDisplay(cust.phone)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="text-xs font-medium text-slate-900">
                          {pkg ? `${pkg.name} (${pkg.speedMbps} Mbps)` : '-'}
                        </div>
                        {pkg && (
                          <div className="text-xs text-slate-500 tabular-nums">
                            {formatRupiah(pkg.price)}/bln
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-center text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {formatDueDayLabel(cust.dueDay)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div
                          className={`text-xs font-medium ${
                            cust.status === 'aktif'
                              ? 'text-green-700'
                              : cust.status === 'isolir'
                              ? 'text-amber-700'
                              : 'text-slate-500'
                          }`}
                        >
                          {cust.status === 'aktif'
                            ? 'Aktif'
                            : cust.status === 'isolir'
                            ? 'Isolir'
                            : 'Nonaktif'}
                        </div>
                        {unpaidCount > 0 && (
                          <div className="text-[11px] text-red-700 mt-0.5 tabular-nums">
                            {unpaidCount} tagihan belum bayar
                          </div>
                        )}
                      </td>
                      <td
                        className="px-5 py-3.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => openEditForm(cust)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                            title="Edit pelanggan"
                            aria-label="Edit pelanggan"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => onDeleteCustomer(cust)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors cursor-pointer"
                            title="Hapus pelanggan"
                            aria-label="Hapus pelanggan"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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

      {/* Add / Edit Customer Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-xl bg-white shadow-xl border border-slate-200">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4 sticky top-0 bg-white">
              <h2 className="text-base font-semibold text-slate-900">
                {editingCustomer ? `Edit Pelanggan (${editingCustomer.code})` : 'Tambah Pelanggan Baru'}
              </h2>
              <button
                onClick={() => setIsFormOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup form"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Nama Lengkap *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Nomor WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0812xxxxxxxx"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Alamat / Blok Rumah *
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Jl. Melati Blok A No. 12"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Paket Internet *
                  </label>
                  <select
                    value={packageId}
                    onChange={(e) => setPackageId(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-700"
                  >
                    {packages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {p.speedMbps} Mbps ({formatRupiah(p.price)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="block text-xs font-medium text-slate-700">
                      Tanggal Jatuh Tempo (1–31)
                    </label>
                    <button
                      type="button"
                      onClick={() => setDueDay(31)}
                      className={`text-[11px] font-medium px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                        dueDay === 31
                          ? 'border-teal-700 bg-teal-50 text-teal-800'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      Akhir Bulan
                    </button>
                  </div>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={dueDay}
                    onChange={(e) => setDueDay(Math.min(31, Math.max(1, Number(e.target.value) || 1)))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Status Layanan
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as CustomerStatus)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-700"
                  >
                    <option value="aktif">Aktif</option>
                    <option value="isolir">Isolir Sementara</option>
                    <option value="nonaktif">Nonaktif</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Tanggal Pasang
                  </label>
                  <input
                    type="date"
                    value={installDate}
                    onChange={(e) => setInstallDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  User PPPoE / IP (Opsional)
                </label>
                <input
                  type="text"
                  value={pppoeUser}
                  onChange={(e) => setPppoeUser(e.target.value)}
                  placeholder="Misal: budi_a12"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Catatan Teknis / Lokasi (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Misal: ODP Tiang 3, router ruang tamu"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
                >
                  {editingCustomer ? 'Simpan Perubahan' : 'Simpan Pelanggan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Slide-over Customer Detail Drawer */}
      {detailCustomer && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40"
          onClick={() => setDetailCustomerId(null)}
        >
          <div
            className="w-full max-w-md h-full bg-white shadow-xl border-l border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">{detailCustomer.name}</h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {detailCustomer.code} · {formatPhoneDisplay(detailCustomer.phone)}
                </p>
              </div>
              <button
                onClick={() => setDetailCustomerId(null)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup detail pelanggan"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Alamat</dt>
                  <dd className="text-slate-900 text-right font-medium">{detailCustomer.address}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Paket</dt>
                  <dd className="text-slate-900 text-right font-medium">
                    {pkgMap.get(detailCustomer.packageId)?.name || '-'}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Jatuh Tempo</dt>
                  <dd className="text-slate-900 tabular-nums">
                    Setiap {formatDueDayLabel(detailCustomer.dueDay).toLowerCase()}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Tanggal Pasang</dt>
                  <dd className="text-slate-900 tabular-nums">
                    {formatDateID(detailCustomer.installDate)}
                  </dd>
                </div>
                {detailCustomer.pppoeUser && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">User PPPoE</dt>
                    <dd className="text-slate-900 font-mono">{detailCustomer.pppoeUser}</dd>
                  </div>
                )}
                {detailCustomer.notes && (
                  <div className="pt-2 border-t border-slate-100 text-slate-600">
                    <span className="text-slate-500">Catatan: </span>
                    {detailCustomer.notes}
                  </div>
                )}
              </dl>

              <div className="border-t border-slate-200 pt-5">
                <h3 className="text-xs font-semibold text-slate-900 mb-3">
                  Riwayat Tagihan ({detailInvoices.length})
                </h3>
                {detailInvoices.length === 0 ? (
                  <p className="text-xs text-slate-500">Belum ada tagihan untuk pelanggan ini.</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {detailInvoices.map((inv) => {
                      const derived = getInvoiceDerivedState(inv);
                      return (
                        <li key={inv.id} className="py-3 flex items-center justify-between gap-3">
                          <div>
                            <div className="text-xs font-semibold text-slate-900">
                              {formatPeriodLabel(inv.period)}
                            </div>
                            <div
                              className={`text-[11px] mt-0.5 ${
                                derived.state === 'lunas'
                                  ? 'text-green-700'
                                  : derived.state === 'terlambat'
                                  ? 'text-red-700'
                                  : 'text-amber-700'
                              }`}
                            >
                              {derived.label}
                              {inv.paidAt ? ` · ${formatDateID(inv.paidAt)}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-slate-900 tabular-nums">
                              {formatRupiah(inv.totalAmount)}
                            </span>
                            {inv.status === 'unpaid' && (
                              <button
                                onClick={() => onPayInvoice(inv)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-teal-700 text-white hover:bg-teal-800 cursor-pointer"
                                title="Bayar tagihan"
                              >
                                <Wallet className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => onPrintInvoice(inv)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              title="Cetak struk"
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

            <div className="border-t border-slate-200 px-6 py-4 flex items-center justify-between gap-2">
              <button
                onClick={() => {
                  const target = detailCustomer;
                  setDetailCustomerId(null);
                  openEditForm(target);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Data
              </button>
              <button
                onClick={() => setDetailCustomerId(null)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
