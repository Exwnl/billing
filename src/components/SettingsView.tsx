import { ChangeEvent, FormEvent, useRef, useState } from 'react';
import { Download, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import { BankAccount, BillingDatabase, BusinessSettings, ReceiptFormat } from '../types/billing';
import { downloadFile, generateId } from '../utils/format';

interface SettingsViewProps {
  db: BillingDatabase;
  onUpdateSettings: (next: BusinessSettings) => void;
  onImportDatabase: (imported: BillingDatabase) => void;
  onRequestResetDemo: () => void;
  onNotify: (text: string) => void;
}

export function SettingsView({
  db,
  onUpdateSettings,
  onImportDatabase,
  onRequestResetDemo,
  onNotify,
}: SettingsViewProps) {
  const [form, setForm] = useState<BusinessSettings>(db.settings);
  const [newBankName, setNewBankName] = useState('');
  const [newAccountNumber, setNewAccountNumber] = useState('');
  const [newAccountHolder, setNewAccountHolder] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      ...db.settings,
      businessName: form.businessName.trim() || db.settings.businessName,
      tagline: form.tagline.trim(),
      address: form.address.trim(),
      adminPhone: form.adminPhone.trim(),
      defaultCashier: form.defaultCashier.trim() || 'Admin Kasir',
      defaultReceiptFormat: form.defaultReceiptFormat,
      receiptFooter: form.receiptFooter.trim(),
      bankAccounts: form.bankAccounts,
    });
    onNotify('Pengaturan usaha berhasil disimpan.');
  };

  const handleAddBank = () => {
    if (!newBankName.trim() || !newAccountNumber.trim()) return;
    const nextAcc: BankAccount = {
      id: generateId('bank'),
      bankName: newBankName.trim(),
      accountNumber: newAccountNumber.trim(),
      accountHolder: newAccountHolder.trim() || form.businessName,
    };
    const updatedBanks = [...form.bankAccounts, nextAcc];
    setForm((prev) => ({ ...prev, bankAccounts: updatedBanks }));
    onUpdateSettings({ ...db.settings, bankAccounts: updatedBanks });
    setNewBankName('');
    setNewAccountNumber('');
    setNewAccountHolder('');
    onNotify('Rekening pembayaran ditambahkan.');
  };

  const handleRemoveBank = (id: string) => {
    const updatedBanks = form.bankAccounts.filter((b) => b.id !== id);
    setForm((prev) => ({ ...prev, bankAccounts: updatedBanks }));
    onUpdateSettings({ ...db.settings, bankAccounts: updatedBanks });
  };

  const handleExportJson = () => {
    const filename = `backup-netkas-${new Date().toISOString().slice(0, 10)}.json`;
    downloadFile(JSON.stringify(db, null, 2), filename, 'application/json');
    onNotify('File backup JSON berhasil diunduh.');
  };

  const handleImportChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as BillingDatabase;
        if (!Array.isArray(parsed.customers) || !Array.isArray(parsed.packages)) {
          onNotify('Format file backup tidak valid.');
          return;
        }
        onImportDatabase(parsed);
        if (parsed.settings) {
          setForm(parsed.settings);
        }
      } catch {
        onNotify('Gagal membaca file JSON backup.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Business Profile & Receipt Preferences */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-xl bg-white border border-slate-200 p-6 space-y-5"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900">Profil Usaha &amp; Struk</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Informasi ini tampil pada kop struk cetak (thermal 58mm/80mm &amp; A4) serta pesan WhatsApp.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Nama Usaha / WiFi
            </label>
            <input
              type="text"
              value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Nomor WA Admin
            </label>
            <input
              type="text"
              value={form.adminPhone}
              onChange={(e) => setForm({ ...form, adminPhone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Subjudul / Slogan
            </label>
            <input
              type="text"
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Nama Kasir Default
            </label>
            <input
              type="text"
              value={form.defaultCashier}
              onChange={(e) => setForm({ ...form, defaultCashier: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">Alamat Usaha</label>
          <input
            type="text"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Ukuran Kertas Struk Default
            </label>
            <select
              value={form.defaultReceiptFormat}
              onChange={(e) =>
                setForm({ ...form, defaultReceiptFormat: e.target.value as ReceiptFormat })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-teal-700"
            >
              <option value="58mm">Thermal 58mm (Printer Bluetooth Kecil)</option>
              <option value="80mm">Thermal 80mm (Printer Kasir Standar)</option>
              <option value="a4">Invoice A4 (Printer Kantor)</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Pesan Footer Struk
          </label>
          <textarea
            rows={2}
            value={form.receiptFooter}
            onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700"
          />
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-200">
          <button
            type="submit"
            className="rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors cursor-pointer"
          >
            Simpan Pengaturan
          </button>
        </div>
      </form>

      {/* Bank Accounts */}
      <div className="rounded-xl bg-white border border-slate-200 p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Rekening &amp; E-Wallet</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Otomatis disisipkan ke variabel <code className="font-mono">{'{rekening}'}</code> pada pesan WhatsApp dan faktur A4.
          </p>
        </div>

        {form.bankAccounts.length > 0 && (
          <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
            {form.bankAccounts.map((acc) => (
              <li
                key={acc.id}
                className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div>
                  <span className="font-semibold text-slate-900">{acc.bankName}</span>
                  <span className="text-slate-400 mx-2">·</span>
                  <span className="font-mono text-slate-800 tabular-nums">{acc.accountNumber}</span>
                  <div className="text-xs text-slate-500 mt-0.5">a.n. {acc.accountHolder}</div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveBank(acc.id)}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                  aria-label="Hapus rekening"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1">
          <input
            type="text"
            value={newBankName}
            onChange={(e) => setNewBankName(e.target.value)}
            placeholder="Bank / E-Wallet"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-700"
          />
          <input
            type="text"
            value={newAccountNumber}
            onChange={(e) => setNewAccountNumber(e.target.value)}
            placeholder="Nomor Rekening"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums focus:border-teal-700"
          />
          <input
            type="text"
            value={newAccountHolder}
            onChange={(e) => setNewAccountHolder(e.target.value)}
            placeholder="Atas Nama"
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-teal-700"
          />
          <button
            type="button"
            onClick={handleAddBank}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah
          </button>
        </div>
      </div>

      {/* Localhost Data Backup & Restore */}
      <div className="rounded-xl bg-white border border-slate-200 p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Penyimpanan Lokal &amp; Backup</h2>
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
            Seluruh data pelanggan, tagihan, dan riwayat pembayaran tersimpan secara lokal di browser komputer ini (localhost) tanpa dikirim ke server luar. Disarankan mengunduh backup JSON secara rutin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Unduh Backup (.json)
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            Pulihkan dari Backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={onRequestResetDemo}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            Reset Data Contoh
          </button>
        </div>
      </div>
    </div>
  );
}
