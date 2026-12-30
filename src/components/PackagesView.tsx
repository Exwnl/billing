import { FormEvent, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { Customer, InternetPackage } from '../types/billing';
import { formatRupiah } from '../utils/format';

interface PackagesViewProps {
  packages: InternetPackage[];
  customers: Customer[];
  onSavePackage: (pkg: Omit<InternetPackage, 'id'>, existingId?: string) => void;
  onDeletePackage: (pkg: InternetPackage) => void;
}

export function PackagesView({
  packages,
  customers,
  onSavePackage,
  onDeletePackage,
}: PackagesViewProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<InternetPackage | null>(null);
  const [name, setName] = useState('');
  const [speedMbps, setSpeedMbps] = useState(20);
  const [price, setPrice] = useState(200000);
  const [description, setDescription] = useState('');

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSpeedMbps(20);
    setPrice(200000);
    setDescription('');
    setIsOpen(true);
  };

  const openEdit = (pkg: InternetPackage) => {
    setEditing(pkg);
    setName(pkg.name);
    setSpeedMbps(pkg.speedMbps);
    setPrice(pkg.price);
    setDescription(pkg.description);
    setIsOpen(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSavePackage(
      {
        name: name.trim(),
        speedMbps: Math.max(1, Number(speedMbps) || 1),
        price: Math.max(0, Number(price) || 0),
        description: description.trim(),
      },
      editing?.id
    );
    setIsOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-600">
          Atur pilihan kecepatan dan tarif bulanan. Perubahan tarif berlaku untuk tagihan baru yang dibuat berikutnya.
        </p>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Tambah Paket
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {packages.map((pkg) => {
          const activeUsers = customers.filter(
            (c) => c.packageId === pkg.id && c.status !== 'nonaktif'
          ).length;
          const monthlyPotential = activeUsers * pkg.price;

          return (
            <div
              key={pkg.id}
              className="rounded-xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{pkg.name}</h3>
                    <div className="text-xs font-medium text-teal-700 mt-0.5 tabular-nums">
                      Hingga {pkg.speedMbps} Mbps
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(pkg)}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                      title="Edit paket"
                      aria-label="Edit paket"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => onDeletePackage(pkg)}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
                      title="Hapus paket"
                      aria-label="Hapus paket"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-4 text-2xl font-bold text-slate-950 tabular-nums">
                  {formatRupiah(pkg.price)}
                  <span className="text-xs font-normal text-slate-500"> / bulan</span>
                </div>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                  {pkg.description || 'Layanan internet bulanan tanpa batas kuota.'}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs tabular-nums">
                <span className="text-slate-500">{activeUsers} pelanggan</span>
                <span className="font-medium text-slate-800">
                  {formatRupiah(monthlyPotential)}/bln
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">
                {editing ? 'Edit Paket Internet' : 'Tambah Paket Internet'}
              </h2>
              <button
                onClick={() => setIsOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Nama Paket *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Keluarga 20"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Kecepatan (Mbps) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={speedMbps}
                    onChange={(e) => setSpeedMbps(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Tarif / Bulan (Rp) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    required
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Keterangan
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Unlimited tanpa FUP, cocok untuk..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
                >
                  Simpan Paket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
