import { BusinessSettings, Customer, Invoice } from '../types/billing';

export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount || 0);
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(rounded);
}

export function formatCompactRupiah(amount: number): string {
  if (amount >= 1_000_000) {
    const val = amount / 1_000_000;
    return `Rp ${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace('.', ',')} jt`;
  }
  if (amount >= 1_000) {
    return `Rp ${Math.round(amount / 1_000)} rb`;
  }
  return `Rp ${amount}`;
}

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getLastDayOfMonth(year: number, month1Based: number): number {
  return new Date(year, month1Based, 0).getDate();
}

export function getEndOfMonthISO(periodKey: string): string {
  const [yStr, mStr] = periodKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = getLastDayOfMonth(y, m);
  return `${yStr}-${mStr}-${String(lastDay).padStart(2, '0')}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthKeyOffset(baseKey: string, offsetMonths: number): string {
  const [yStr, mStr] = baseKey.split('-');
  const date = new Date(Number(yStr), Number(mStr) - 1 + offsetMonths, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function formatPeriodLabel(periodKey: string, short = false): string {
  const [yStr, mStr] = periodKey.split('-');
  const idx = Number(mStr) - 1;
  const names = short ? MONTH_SHORT_ID : MONTH_NAMES_ID;
  if (idx < 0 || idx > 11) return periodKey;
  return `${names[idx]} ${yStr}`;
}

export function formatDateID(isoDate?: string): string {
  if (!isoDate) return '-';
  const datePart = isoDate.slice(0, 10);
  const [y, m, d] = datePart.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return `${d} ${MONTH_SHORT_ID[m - 1]} ${y}`;
}

export function formatDateTimeID(isoDateTime?: string): string {
  if (!isoDateTime) return '-';
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return isoDateTime;
  const day = date.getDate();
  const mon = MONTH_SHORT_ID[date.getMonth()];
  const yr = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${mon} ${yr}, ${hh}:${mm}`;
}

export function buildDueDate(periodKey: string, dueDay: number): string {
  const [yStr, mStr] = periodKey.split('-');
  const maxDay = getLastDayOfMonth(Number(yStr), Number(mStr));
  const safeDay = Math.min(Math.max(1, Math.round(dueDay)), maxDay);
  return `${yStr}-${mStr}-${String(safeDay).padStart(2, '0')}`;
}

export function formatDueDayLabel(dueDay: number): string {
  if (dueDay >= 31) return 'Akhir bulan (tgl 31)';
  return `Tgl ${dueDay}`;
}

export function getDaysDifferenceFromToday(isoDueDate: string): number {
  const todayStr = getTodayISO();
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [dy, dm, dd] = isoDueDate.slice(0, 10).split('-').map(Number);
  const todayMs = Date.UTC(ty, tm - 1, td);
  const dueMs = Date.UTC(dy, dm - 1, dd);
  // Positive = overdue days (e.g. +3 means 3 days past due)
  // Zero = due today
  // Negative = upcoming days (e.g. -3 means 3 days before due)
  return Math.round((todayMs - dueMs) / (1000 * 60 * 60 * 24));
}

export type DerivedInvoiceState = 'lunas' | 'terlambat' | 'jatuh_tempo' | 'belum_lunas';

export function getInvoiceDerivedState(invoice: Invoice): {
  state: DerivedInvoiceState;
  label: string;
  diffDays: number;
} {
  if (invoice.status === 'paid') {
    return { state: 'lunas', label: 'Lunas', diffDays: 0 };
  }
  const diffDays = getDaysDifferenceFromToday(invoice.dueDate);
  if (diffDays > 0) {
    return { state: 'terlambat', label: `Terlambat ${diffDays} hr`, diffDays };
  }
  if (diffDays === 0) {
    return { state: 'jatuh_tempo', label: 'Jatuh tempo hari ini', diffDays };
  }
  if (diffDays >= -3) {
    return { state: 'jatuh_tempo', label: `Jatuh tempo ${Math.abs(diffDays)} hr lagi`, diffDays };
  }
  return { state: 'belum_lunas', label: 'Belum lunas', diffDays };
}

export function normalizePhoneWA(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function formatPhoneDisplay(phone: string): string {
  const normalized = normalizePhoneWA(phone);
  if (normalized.startsWith('62') && normalized.length >= 10) {
    const rest = `0${normalized.slice(2)}`;
    return rest.replace(/(\d{4})(\d{4})(\d+)/, '$1-$2-$3');
  }
  return phone;
}

export function formatBankAccountsText(settings: BusinessSettings): string {
  if (!settings.bankAccounts.length) return 'Pembayaran tunai di lokasi / hubungi admin.';
  return settings.bankAccounts
    .map(
      (acc) =>
        `${acc.bankName}\nNo. Rekening: ${acc.accountNumber}\nAtas Nama: ${acc.accountHolder}`
    )
    .join('\n\n');
}

export function interpolateMessage(
  template: string,
  params: {
    customer: Customer;
    invoice: Invoice;
    settings: BusinessSettings;
  }
): string {
  const { customer, invoice, settings } = params;
  const replacements: Record<string, string> = {
    '{nama}': customer.name,
    '{id_pelanggan}': customer.code,
    '{paket}': invoice.packageNameSnapshot,
    '{nominal}': formatRupiah(invoice.totalAmount),
    '{periode}': formatPeriodLabel(invoice.period),
    '{jatuh_tempo}': formatDateID(invoice.dueDate),
    '{no_invoice}': invoice.invoiceNumber,
    '{tanggal_bayar}': invoice.paidAt ? formatDateID(invoice.paidAt) : formatDateID(getTodayISO()),
    '{metode_bayar}': invoice.paymentMethod || '-',
    '{rekening}': formatBankAccountsText(settings),
    '{nama_usaha}': settings.businessName,
    '{no_wa_admin}': formatPhoneDisplay(settings.adminPhone),
  };

  let output = template;
  for (const [token, value] of Object.entries(replacements)) {
    output = output.split(token).join(value);
  }
  return output;
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const cleanPhone = normalizePhoneWA(phone);
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
