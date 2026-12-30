import { FormEvent, useState } from 'react';
import { X } from 'lucide-react';
import { Customer, Invoice, PaymentMethod } from '../types/billing';
import { formatPeriodLabel, formatRupiah, getTodayISO } from '../utils/format';

interface PaymentModalProps {
  invoice: Invoice;
  customer: Customer;
  defaultCashier: string;
  onClose: () => void;
  onConfirmPayment: (payload: {
    invoiceId: string;
    paymentMethod: PaymentMethod;
    paidDate: string;
    discount: number;
    extraFee: number;
    collectorName: string;
    paymentNote: string;
    openReceiptAfter: boolean;
  }) => void;
}

const METHODS: PaymentMethod[] = ['Tunai', 'Transfer Bank', 'QRIS', 'E-Wallet'];

export function PaymentModal({
  invoice,
  customer,
  defaultCashier,
  onClose,
  onConfirmPayment,
}: PaymentModalProps) {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Transfer Bank');
  const [paidDate, setPaidDate] = useState<string>(getTodayISO());
  const [discount, setDiscount] = useState<number>(invoice.discount || 0);
  const [extraFee, setExtraFee] = useState<number>(invoice.extraFee || 0);
  const [collectorName, setCollectorName] = useState<string>(defaultCashier);
  const [paymentNote, setPaymentNote] = useState<string>(invoice.paymentNote || '');
  const [openReceiptAfter, setOpenReceiptAfter] = useState<boolean>(true);

  const computedTotal = Math.max(0, invoice.baseAmount + (extraFee || 0) - (discount || 0));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onConfirmPayment({
      invoiceId: invoice.id,
      paymentMethod,
      paidDate,
      discount: Math.max(0, Number(discount) || 0),
      extraFee: Math.max(0, Number(extraFee) || 0),
      collectorName: collectorName.trim() || defaultCashier,
      paymentNote: paymentNote.trim(),
      openReceiptAfter,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-xl border border-slate-200">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Catat Pembayaran</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {invoice.invoiceNumber} · {formatPeriodLabel(invoice.period)}
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
            aria-label="Tutup dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Customer summary */}
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <div className="text-sm font-semibold text-slate-900">{customer.name}</div>
              <div className="text-xs text-slate-500 mt-0.5">
                {customer.code} · {invoice.packageNameSnapshot}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500">Tagihan Pokok</div>
              <div className="text-sm font-semibold text-slate-900 tabular-nums">
                {formatRupiah(invoice.baseAmount)}
              </div>
            </div>
          </div>

          {/* Payment method */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-2">
              Metode Pembayaran
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {METHODS.map((m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => setPaymentMethod(m)}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    paymentMethod === m
                      ? 'border-teal-700 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Tanggal Bayar
              </label>
              <input
                type="date"
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Kasir / Penerima
              </label>
              <input
                type="text"
                value={collectorName}
                onChange={(e) => setCollectorName(e.target.value)}
                placeholder="Nama admin/kasir"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Diskon (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Biaya Tambahan / Admin (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                value={extraFee}
                onChange={(e) => setExtraFee(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-teal-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Catatan (Opsional)
            </label>
            <input
              type="text"
              value={paymentNote}
              onChange={(e) => setPaymentNote(e.target.value)}
              placeholder="Misal: titip tetangga, transfer dari rek istri"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-700"
            />
          </div>

          {/* Total summary */}
          <div className="flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200 px-4 py-3">
            <span className="text-sm font-medium text-slate-700">Total Diterima</span>
            <span className="text-xl font-bold text-slate-950 tabular-nums">
              {formatRupiah(computedTotal)}
            </span>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={openReceiptAfter}
              onChange={(e) => setOpenReceiptAfter(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-teal-700"
            />
            Buka pratinjau cetak struk setelah pembayaran disimpan
          </label>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-700 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors cursor-pointer"
            >
              Simpan & Tandai Lunas
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
