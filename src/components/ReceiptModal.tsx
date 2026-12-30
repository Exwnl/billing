import { useState } from 'react';
import { Check, Copy, ExternalLink, Printer, X } from 'lucide-react';
import { BusinessSettings, Customer, Invoice, ReceiptFormat } from '../types/billing';
import {
  buildWhatsAppUrl,
  formatDateID,
  formatDateTimeID,
  formatPeriodLabel,
  formatPhoneDisplay,
  formatRupiah,
  interpolateMessage,
} from '../utils/format';

interface ReceiptModalProps {
  invoice: Invoice;
  customer: Customer;
  settings: BusinessSettings;
  onClose: () => void;
  onLogWaSent: (message: string) => void;
}

export function ReceiptModal({
  invoice,
  customer,
  settings,
  onClose,
  onLogWaSent,
}: ReceiptModalProps) {
  const [format, setFormat] = useState<ReceiptFormat>(settings.defaultReceiptFormat || '58mm');
  const [copied, setCopied] = useState(false);

  const waMessage = interpolateMessage(
    invoice.status === 'paid'
      ? settings.receiptWaTemplate
      : settings.autoReminderRules.find((r) => r.id === 'start_billing_15')?.template ||
          settings.autoReminderRules[0]?.template ||
          settings.receiptWaTemplate,
    { customer, invoice, settings }
  );

  const waUrl = buildWhatsAppUrl(customer.phone, waMessage);

  const handlePrint = () => {
    window.print();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(waMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors in restricted frames
    }
  };

  const isThermal = format === '58mm' || format === '80mm';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 no-print-bg">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-xl border border-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4 no-print">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {invoice.status === 'paid' ? 'Pratinjau Struk Pembayaran' : 'Pratinjau Tagihan'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {invoice.invoiceNumber} · {customer.name}
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
            aria-label="Tutup pratinjau struk"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Format switcher toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-3 no-print">
          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            {(
              [
                { id: '58mm', label: 'Thermal 58mm' },
                { id: '80mm', label: 'Thermal 80mm' },
                { id: 'a4', label: 'Invoice A4' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => setFormat(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  format === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="text-xs text-slate-500">
            Format kertas printer akan disesuaikan otomatis saat dicetak.
          </div>
        </div>

        {/* Scrollable receipt preview canvas */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-6 flex justify-center items-start">
          <div
            id="printable-receipt"
            className={`bg-white text-slate-900 shadow-sm border border-slate-200 ${
              format === '58mm'
                ? 'receipt-58mm w-[260px] p-4 font-mono text-[11px] leading-relaxed'
                : format === '80mm'
                ? 'receipt-80mm w-[340px] p-5 font-mono text-[12px] leading-relaxed'
                : 'receipt-a4 w-full max-w-[660px] p-8 font-sans text-sm'
            }`}
          >
            {isThermal ? (
              <div>
                <div className="text-center pb-3 border-b border-dashed border-slate-400">
                  <div className="font-semibold text-[14px] tracking-tight text-slate-950">
                    {settings.businessName}
                  </div>
                  <div className="text-[10px] text-slate-700 mt-0.5">{settings.address}</div>
                  <div className="text-[10px] text-slate-700 tabular-nums">
                    WA: {formatPhoneDisplay(settings.adminPhone)}
                  </div>
                </div>

                <div className="py-3 border-b border-dashed border-slate-400 space-y-1">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">No. Struk</span>
                    <span className="font-medium tabular-nums text-right">
                      {invoice.invoiceNumber}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Tanggal</span>
                    <span className="tabular-nums text-right">
                      {invoice.paidAt
                        ? formatDateTimeID(invoice.paidAt)
                        : formatDateID(invoice.dueDate)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Kasir</span>
                    <span className="text-right">
                      {invoice.collectorName || settings.defaultCashier}
                    </span>
                  </div>
                </div>

                <div className="py-3 border-b border-dashed border-slate-400 space-y-1">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">ID Plg</span>
                    <span className="tabular-nums font-medium">{customer.code}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Nama</span>
                    <span className="font-medium text-right">{customer.name}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Periode</span>
                    <span className="text-right">{formatPeriodLabel(invoice.period)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Paket</span>
                    <span className="text-right">{invoice.packageNameSnapshot}</span>
                  </div>
                </div>

                <div className="py-3 border-b border-dashed border-slate-400 space-y-1">
                  <div className="flex justify-between gap-2">
                    <span>Biaya Langganan</span>
                    <span className="tabular-nums">{formatRupiah(invoice.baseAmount)}</span>
                  </div>
                  {invoice.extraFee > 0 && (
                    <div className="flex justify-between gap-2">
                      <span>Biaya Tambahan</span>
                      <span className="tabular-nums">{formatRupiah(invoice.extraFee)}</span>
                    </div>
                  )}
                  {invoice.discount > 0 && (
                    <div className="flex justify-between gap-2">
                      <span>Diskon</span>
                      <span className="tabular-nums">-{formatRupiah(invoice.discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2 pt-2 border-t border-dotted border-slate-400 font-semibold text-[13px]">
                    <span>TOTAL</span>
                    <span className="tabular-nums">{formatRupiah(invoice.totalAmount)}</span>
                  </div>
                </div>

                <div className="py-3 border-b border-dashed border-slate-400 space-y-1">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-600">Status</span>
                    <span className="font-semibold">
                      {invoice.status === 'paid' ? 'LUNAS' : 'BELUM LUNAS'}
                    </span>
                  </div>
                  {invoice.status === 'paid' && (
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-600">Metode</span>
                      <span>{invoice.paymentMethod || 'Tunai'}</span>
                    </div>
                  )}
                  {invoice.paymentNote && (
                    <div className="text-[10px] text-slate-600 pt-1">
                      Catatan: {invoice.paymentNote}
                    </div>
                  )}
                </div>

                <div className="pt-3 text-center text-[10px] text-slate-700 whitespace-pre-line">
                  {settings.receiptFooter}
                </div>
              </div>
            ) : (
              <div>
                {/* A4 Invoice Layout */}
                <div className="flex items-start justify-between gap-6 pb-6 border-b border-slate-200">
                  <div>
                    <h3 className="text-xl font-bold text-slate-950">{settings.businessName}</h3>
                    <p className="text-xs text-slate-600 mt-1">{settings.tagline}</p>
                    <p className="text-xs text-slate-600 mt-1">{settings.address}</p>
                    <p className="text-xs text-slate-600 tabular-nums">
                      WhatsApp Admin: {formatPhoneDisplay(settings.adminPhone)}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-medium text-slate-500">
                      {invoice.status === 'paid' ? 'Kwitansi Pembayaran' : 'Faktur Tagihan'}
                    </div>
                    <div className="font-mono text-sm font-semibold text-slate-900 mt-1 tabular-nums">
                      {invoice.invoiceNumber}
                    </div>
                    <div
                      className={`mt-2 text-xs font-semibold ${
                        invoice.status === 'paid' ? 'text-green-700' : 'text-amber-700'
                      }`}
                    >
                      Status: {invoice.status === 'paid' ? 'LUNAS' : 'BELUM LUNAS'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-6 py-6 border-b border-slate-200 text-xs">
                  <div>
                    <div className="text-slate-500 mb-1">Ditagihkan Kepada</div>
                    <div className="text-sm font-semibold text-slate-900">{customer.name}</div>
                    <div className="text-slate-600 tabular-nums mt-0.5">
                      ID Pelanggan: {customer.code}
                    </div>
                    <div className="text-slate-600 mt-0.5">{customer.address}</div>
                    <div className="text-slate-600 tabular-nums mt-0.5">
                      {formatPhoneDisplay(customer.phone)}
                    </div>
                  </div>
                  <div className="text-right space-y-1">
                    <div>
                      <span className="text-slate-500">Periode Tagihan: </span>
                      <span className="font-medium text-slate-900">
                        {formatPeriodLabel(invoice.period)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Jatuh Tempo: </span>
                      <span className="font-medium text-slate-900 tabular-nums">
                        {formatDateID(invoice.dueDate)}
                      </span>
                    </div>
                    {invoice.status === 'paid' && (
                      <>
                        <div>
                          <span className="text-slate-500">Tanggal Bayar: </span>
                          <span className="font-medium text-slate-900 tabular-nums">
                            {formatDateTimeID(invoice.paidAt)}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500">Metode Bayar: </span>
                          <span className="font-medium text-slate-900">
                            {invoice.paymentMethod}
                          </span>
                        </div>
                      </>
                    )}
                    <div>
                      <span className="text-slate-500">Kasir / Admin: </span>
                      <span className="font-medium text-slate-900">
                        {invoice.collectorName || settings.defaultCashier}
                      </span>
                    </div>
                  </div>
                </div>

                <table className="w-full text-xs my-6">
                  <thead>
                    <tr className="border-b border-slate-300 text-left text-slate-500">
                      <th className="pb-2 font-medium">Keterangan Layanan</th>
                      <th className="pb-2 font-medium text-center">Periode</th>
                      <th className="pb-2 font-medium text-right">Jumlah</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    <tr>
                      <td className="py-3 font-medium text-slate-900">
                        Langganan Internet — {invoice.packageNameSnapshot}
                      </td>
                      <td className="py-3 text-center text-slate-600">
                        {formatPeriodLabel(invoice.period)}
                      </td>
                      <td className="py-3 text-right tabular-nums font-medium">
                        {formatRupiah(invoice.baseAmount)}
                      </td>
                    </tr>
                    {invoice.extraFee > 0 && (
                      <tr>
                        <td className="py-3 text-slate-700">Biaya Tambahan / Admin</td>
                        <td className="py-3 text-center text-slate-400">—</td>
                        <td className="py-3 text-right tabular-nums">
                          {formatRupiah(invoice.extraFee)}
                        </td>
                      </tr>
                    )}
                    {invoice.discount > 0 && (
                      <tr>
                        <td className="py-3 text-slate-700">Potongan / Diskon</td>
                        <td className="py-3 text-center text-slate-400">—</td>
                        <td className="py-3 text-right tabular-nums text-green-700">
                          -{formatRupiah(invoice.discount)}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                <div className="flex justify-end border-t border-slate-300 pt-4">
                  <div className="w-64 space-y-2 text-sm">
                    <div className="flex justify-between items-baseline">
                      <span className="font-semibold text-slate-900">Total Bayar</span>
                      <span className="text-lg font-bold text-slate-950 tabular-nums">
                        {formatRupiah(invoice.totalAmount)}
                      </span>
                    </div>
                  </div>
                </div>

                {settings.bankAccounts.length > 0 && invoice.status === 'unpaid' && (
                  <div className="mt-6 pt-4 border-t border-slate-200 text-xs text-slate-600">
                    <div className="font-medium text-slate-900 mb-1">Informasi Transfer</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {settings.bankAccounts.map((acc) => (
                        <div key={acc.id} className="tabular-nums">
                          {acc.bankName}: <span className="font-medium">{acc.accountNumber}</span>{' '}
                          a.n. {acc.accountHolder}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-8 pt-4 border-t border-dashed border-slate-300 text-xs text-slate-500 flex items-end justify-between gap-6">
                  <p className="max-w-sm leading-relaxed">{settings.receiptFooter}</p>
                  <div className="text-center shrink-0">
                    <div className="text-slate-400 mb-8">Petugas</div>
                    <div className="font-medium text-slate-900 border-t border-slate-300 pt-1 px-4">
                      {invoice.collectorName || settings.defaultCashier}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-6 py-4 no-print">
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              {copied ? <Check className="h-4 w-4 text-green-700" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Teks Disalin' : 'Salin Pesan WA'}
            </button>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => onLogWaSent(waMessage)}
              className="inline-flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-medium text-teal-800 hover:bg-teal-100 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="h-4 w-4" />
              {invoice.status === 'paid' ? 'Kirim Struk via WA' : 'Kirim Tagihan via WA'}
            </a>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Tutup
            </button>
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Cetak Struk
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
