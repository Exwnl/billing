import { BillingDatabase, BusinessSettings, Customer, InternetPackage, Invoice, ReminderLog } from '../types/billing';
import { buildDueDate, getCurrentMonthKey, getMonthKeyOffset, getTodayISO } from '../utils/format';

export const CURRENT_WA_TEMPLATE_REVISION = 4;

export function buildSndhygrReminderTemplate(headerText: string, warningText: string): string {
  return `📢 *${headerText}*
━━━━━━━━━━━━━━━━━━━━
🌐 *SNDHYGR.CO*
*INTERNET SERVICE*
━━━━━━━━━━━━━━━━━━━━

Yth. Bapak/Ibu *{nama}*

Kami informasikan tagihan layanan internet Anda untuk periode:

📅 *Periode:* {periode}

👤 *ID Pelanggan:* {id_pelanggan}
📦 *Paket Internet:* {paket}
💰 *Total Tagihan:* *{nominal}*

⏰ *Jatuh Tempo:* {jatuh_tempo}

━━━━━━━━━━━━━━━━━━━━
💳 *INFORMASI PEMBAYARAN*

Silakan lakukan pembayaran melalui:

{rekening}

Setelah melakukan pembayaran, mohon konfirmasi dengan mengirimkan bukti transfer.

⚠️ *${warningText}*

Terima kasih atas kepercayaan Anda menggunakan layanan:

🌐 *SNDHYGR.CO*
*Lebih Cepat • Lebih Stabil • Lebih Dekat*

📞 Customer Service:
{no_wa_admin}

━━━━━━━━━━━━━━━━━━━━`;
}

export const DEFAULT_SETTINGS: BusinessSettings = {
  businessName: 'SNDHYGR.CO',
  tagline: 'Lebih Cepat • Lebih Stabil • Lebih Dekat',
  address: 'Jl. Melati Raya No. 18, RT 04 / RW 02, Sukamaju',
  adminPhone: '6281234567890',
  defaultCashier: 'Admin Kasir',
  defaultReceiptFormat: '58mm',
  receiptFooter: 'Terima kasih atas pembayaran Anda. Simpan struk ini sebagai bukti pembayaran sah.',
  bankAccounts: [
    {
      id: 'bank-bni',
      bankName: 'BNI',
      accountNumber: '0844675688',
      accountHolder: 'Exwan Catur Girindra',
    },
    {
      id: 'bank-bri',
      bankName: 'BRI',
      accountNumber: '696301021259535',
      accountHolder: 'Exwan Catur Girindra',
    },
    {
      id: 'bank-bca',
      bankName: 'BCA',
      accountNumber: '1490726990',
      accountHolder: 'Exwan Catur Girindra',
    },
    {
      id: 'bank-jateng',
      bankName: 'Bank Jateng',
      accountNumber: '2079038876',
      accountHolder: 'Exwan Catur Girindra',
    },
    {
      id: 'bank-seabank',
      bankName: 'SeaBank',
      accountNumber: '901119232839',
      accountHolder: 'Exwan Catur Girindra',
    },
    {
      id: 'ewallet-dana',
      bankName: 'DANA',
      accountNumber: '082242441393',
      accountHolder: 'Exwan Catur Girindra',
    },
  ],
  waTemplateRevision: CURRENT_WA_TEMPLATE_REVISION,
  receiptWaTemplate: `✅ *BUKTI PEMBAYARAN LUNAS*
━━━━━━━━━━━━━━━━━━━━
🌐 *SNDHYGR.CO*
*INTERNET SERVICE*
━━━━━━━━━━━━━━━━━━━━

Yth. Bapak/Ibu *{nama}*

Terima kasih, pembayaran layanan internet Anda telah kami terima dengan rincian:

📅 *Periode:* {periode}
🧾 *No. Struk:* {no_invoice}

👤 *ID Pelanggan:* {id_pelanggan}
📦 *Paket Internet:* {paket}
💰 *Total Bayar:* *{nominal}*
💳 *Metode:* {metode_bayar}
🗓️ *Tanggal Bayar:* {tanggal_bayar}

Status: *LUNAS*

Terima kasih atas kepercayaan Anda menggunakan layanan:

🌐 *SNDHYGR.CO*
*Lebih Cepat • Lebih Stabil • Lebih Dekat*

📞 Customer Service:
{no_wa_admin}

━━━━━━━━━━━━━━━━━━━━`,
  autoReminderRules: [
    {
      id: 'start_billing_15',
      label: 'Mulai Pembayaran (Tgl 15)',
      description: 'Aktif mulai tanggal 15 setiap bulan untuk pengingat awal pembayaran.',
      offsetDays: 15,
      enabled: true,
      template: buildSndhygrReminderTemplate(
        'TAGIHAN INTERNET BULANAN',
        'Mohon lakukan pembayaran sebelum jatuh tempo pada akhir bulan untuk menjaga kelancaran layanan internet Anda.'
      ),
    },
    {
      id: 'end_of_month_isolir',
      label: 'Jatuh Tempo & Isolasi (Akhir Bulan)',
      description: 'Aktif pada akhir bulan atau tagihan bulan lalu jika belum ada konfirmasi lanjutan.',
      offsetDays: 31,
      enabled: true,
      template: buildSndhygrReminderTemplate(
        'JATUH TEMPO & MASA ISOLASI',
        'Hari ini adalah batas akhir bulan / jatuh tempo. Apabila tidak ada konfirmasi pembayaran lanjutan, layanan akan memasuki masa isolasi sementara.'
      ),
    },
  ],
};

function offsetDateStr(daysOffset: number): string {
  const now = new Date();
  now.setDate(now.getDate() + daysOffset);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createSeedDatabase(): BillingDatabase {
  const currentMonth = getCurrentMonthKey();
  const todayDay = Math.min(Math.max(1, new Date().getDate()), 28);

  const dayOffsetClamped = (delta: number) => {
    const target = todayDay + delta;
    if (target < 1) return 1;
    if (target > 28) return 28;
    return target;
  };

  const packages: InternetPackage[] = [
    {
      id: 'pkg-10',
      name: 'Rumah Hemat 10',
      speedMbps: 10,
      price: 150000,
      description: 'Unlimited tanpa FUP, cocok untuk 2–3 perangkat.',
    },
    {
      id: 'pkg-20',
      name: 'Keluarga 20',
      speedMbps: 20,
      price: 200000,
      description: 'Streaming HD & belajar online lancar hingga 5 perangkat.',
    },
    {
      id: 'pkg-30',
      name: 'Cepat 30',
      speedMbps: 30,
      price: 275000,
      description: 'Work from home & meeting video stabil tanpa jeda.',
    },
    {
      id: 'pkg-50',
      name: 'Usaha Pro 50',
      speedMbps: 50,
      price: 400000,
      description: 'Prioritas koneksi untuk kafe, toko, atau kantor kecil.',
    },
  ];

  const pkgMap = new Map(packages.map((p) => [p.id, p]));

  const customers: Customer[] = [
    {
      id: 'cust-1',
      code: 'NET-001',
      name: 'Ahmad Hidayat',
      phone: '6281234001001',
      address: 'Jl. Melati Blok A No. 3',
      packageId: 'pkg-20',
      dueDay: dayOffsetClamped(-12),
      installDate: '2025-03-10',
      status: 'aktif',
      pppoeUser: 'ahmad_a3',
    },
    {
      id: 'cust-2',
      code: 'NET-002',
      name: 'Siti Rahmawati',
      phone: '6281234001002',
      address: 'Jl. Melati Blok A No. 8',
      packageId: 'pkg-10',
      dueDay: dayOffsetClamped(-10),
      installDate: '2025-04-02',
      status: 'aktif',
      pppoeUser: 'siti_a8',
    },
    {
      id: 'cust-3',
      code: 'NET-003',
      name: 'Dedi Kurniawan',
      phone: '6281234001003',
      address: 'Jl. Kenanga No. 12',
      packageId: 'pkg-30',
      dueDay: dayOffsetClamped(-5),
      installDate: '2025-02-15',
      status: 'aktif',
      pppoeUser: 'dedi_k12',
    },
    {
      id: 'cust-4',
      code: 'NET-004',
      name: 'Warung Kopi Barokah',
      phone: '6281234001004',
      address: 'Jl. Raya Pasar No. 5',
      packageId: 'pkg-50',
      dueDay: dayOffsetClamped(-3),
      installDate: '2024-11-20',
      status: 'aktif',
      pppoeUser: 'wkb_pasar',
      notes: 'Router dual band di meja kasir',
    },
    {
      id: 'cust-5',
      code: 'NET-005',
      name: 'Rina Lestari',
      phone: '6281234001005',
      address: 'Jl. Mawar Blok B No. 2',
      packageId: 'pkg-20',
      dueDay: dayOffsetClamped(-1),
      installDate: '2025-05-14',
      status: 'aktif',
      pppoeUser: 'rina_b2',
    },
    {
      id: 'cust-6',
      code: 'NET-006',
      name: 'Hendra Wijaya',
      phone: '6281234001006',
      address: 'Jl. Mawar Blok B No. 11',
      packageId: 'pkg-20',
      dueDay: todayDay,
      installDate: '2025-01-08',
      status: 'aktif',
      pppoeUser: 'hendra_b11',
    },
    {
      id: 'cust-7',
      code: 'NET-007',
      name: 'Dewi Anggraini',
      phone: '6281234001007',
      address: 'Gg. Anggrek No. 4',
      packageId: 'pkg-10',
      dueDay: dayOffsetClamped(2),
      installDate: '2025-06-21',
      status: 'aktif',
      pppoeUser: 'dewi_ang4',
    },
    {
      id: 'cust-8',
      code: 'NET-008',
      name: 'Fajar Nugroho',
      phone: '6281234001008',
      address: 'Gg. Anggrek No. 9',
      packageId: 'pkg-30',
      dueDay: dayOffsetClamped(3),
      installDate: '2025-03-29',
      status: 'aktif',
      pppoeUser: 'fajar_ang9',
    },
    {
      id: 'cust-9',
      code: 'NET-009',
      name: 'Bambang Sutrisno',
      phone: '6281234001009',
      address: 'Jl. Cempaka No. 14',
      packageId: 'pkg-10',
      dueDay: dayOffsetClamped(-8),
      installDate: '2024-09-12',
      status: 'aktif',
      pppoeUser: 'bambang_c14',
    },
    {
      id: 'cust-10',
      code: 'NET-010',
      name: 'Toko Sinar Terang',
      phone: '6281234001010',
      address: 'Jl. Raya Pasar No. 21',
      packageId: 'pkg-50',
      dueDay: dayOffsetClamped(-7),
      installDate: '2025-01-19',
      status: 'aktif',
      pppoeUser: 'sinar_21',
    },
    {
      id: 'cust-11',
      code: 'NET-011',
      name: 'Yulianti Saputri',
      phone: '6281234001011',
      address: 'Jl. Dahlia No. 7',
      packageId: 'pkg-20',
      dueDay: dayOffsetClamped(-4),
      installDate: '2025-07-05',
      status: 'isolir',
      pppoeUser: 'yuli_d7',
      notes: 'Isolir sementara menunggu konfirmasi transfer',
    },
    {
      id: 'cust-12',
      code: 'NET-012',
      name: 'Agus Setiawan',
      phone: '6281234001012',
      address: 'Jl. Dahlia No. 15',
      packageId: 'pkg-10',
      dueDay: 15,
      installDate: '2024-08-03',
      status: 'nonaktif',
      pppoeUser: 'agus_d15',
      notes: 'Pindah rumah per bulan lalu',
    },
  ];

  const invoices: Invoice[] = [];
  const methods = ['Transfer Bank', 'Tunai', 'QRIS', 'E-Wallet'] as const;

  // Generate 5 historical months
  for (let mOffset = -5; mOffset <= -1; mOffset++) {
    const period = getMonthKeyOffset(currentMonth, mOffset);
    const compactPeriod = period.replace('-', '');

    customers.forEach((cust, idx) => {
      if (cust.status === 'nonaktif' && mOffset >= -1) return;
      const pkg = pkgMap.get(cust.packageId)!;
      const invNum = `INV-${compactPeriod}-${String(idx + 1).padStart(3, '0')}`;
      const dueDate = buildDueDate(period, cust.dueDay);

      // Keep 1 historical unpaid invoice on cust-11 so arrears look realistic
      const isHistoricalUnpaid = mOffset === -1 && cust.id === 'cust-11';
      const paidDateStr = buildDueDate(period, Math.max(1, Math.min(28, cust.dueDay - (idx % 3))));

      invoices.push({
        id: `inv-${compactPeriod}-${cust.id}`,
        invoiceNumber: invNum,
        customerId: cust.id,
        packageId: pkg.id,
        packageNameSnapshot: `${pkg.name} (${pkg.speedMbps} Mbps)`,
        period,
        dueDate,
        baseAmount: pkg.price,
        discount: 0,
        extraFee: 0,
        totalAmount: pkg.price,
        status: isHistoricalUnpaid ? 'unpaid' : 'paid',
        paidAt: isHistoricalUnpaid ? undefined : `${paidDateStr}T10:${String(12 + (idx * 7) % 45).padStart(2, '0')}:00`,
        paymentMethod: isHistoricalUnpaid ? undefined : methods[(idx + Math.abs(mOffset)) % methods.length],
        collectorName: isHistoricalUnpaid ? undefined : DEFAULT_SETTINGS.defaultCashier,
      });
    });
  }

  // Current month invoices with explicit mix of Paid, Overdue, Due Today, H-3
  const compactCur = currentMonth.replace('-', '');
  const curOverrides: Record<
    string,
    { status: 'paid' | 'unpaid'; dueDelta: number; paidDelta?: number; method?: (typeof methods)[number] }
  > = {
    'cust-1': { status: 'paid', dueDelta: -10, paidDelta: -9, method: 'Transfer Bank' },
    'cust-2': { status: 'paid', dueDelta: -8, paidDelta: -7, method: 'Tunai' },
    'cust-3': { status: 'paid', dueDelta: -5, paidDelta: -4, method: 'QRIS' },
    'cust-4': { status: 'unpaid', dueDelta: -3 }, // Overdue H+3
    'cust-5': { status: 'unpaid', dueDelta: -1 }, // Overdue H+1
    'cust-6': { status: 'unpaid', dueDelta: 0 }, // Due Today
    'cust-7': { status: 'unpaid', dueDelta: 2 }, // H-2
    'cust-8': { status: 'unpaid', dueDelta: 3 }, // H-3
    'cust-9': { status: 'paid', dueDelta: -7, paidDelta: -6, method: 'E-Wallet' },
    'cust-10': { status: 'paid', dueDelta: -6, paidDelta: -2, method: 'Transfer Bank' },
    'cust-11': { status: 'unpaid', dueDelta: -7 }, // Overdue H+7 (Isolir)
  };

  customers.forEach((cust, idx) => {
    const ov = curOverrides[cust.id];
    if (!ov) return;
    const pkg = pkgMap.get(cust.packageId)!;
    const dueDate = buildDueDate(currentMonth, cust.dueDay);
    const invNum = `INV-${compactCur}-${String(idx + 1).padStart(3, '0')}`;

    invoices.push({
      id: `inv-${compactCur}-${cust.id}`,
      invoiceNumber: invNum,
      customerId: cust.id,
      packageId: pkg.id,
      packageNameSnapshot: `${pkg.name} (${pkg.speedMbps} Mbps)`,
      period: currentMonth,
      dueDate,
      baseAmount: pkg.price,
      discount: 0,
      extraFee: 0,
      totalAmount: pkg.price,
      status: ov.status,
      paidAt:
        ov.status === 'paid'
          ? `${offsetDateStr(ov.paidDelta ?? -1)}T${String(9 + (idx % 9)).padStart(2, '0')}:25:00`
          : undefined,
      paymentMethod: ov.method,
      collectorName: ov.status === 'paid' ? DEFAULT_SETTINGS.defaultCashier : undefined,
    });
  });

  const reminderLogs: ReminderLog[] = [
    {
      id: 'log-seed-1',
      invoiceId: `inv-${compactCur}-cust-10`,
      customerId: 'cust-10',
      customerName: 'Toko Sinar Terang',
      phone: '6281234001010',
      period: currentMonth,
      ruleId: 'receipt',
      ruleLabel: 'Struk Pembayaran',
      messagePreview: 'Terima kasih, pembayaran internet SNDHYGR.CO Anda telah kami terima...',
      sentAt: `${offsetDateStr(-2)}T14:18:00`,
    },
    {
      id: 'log-seed-2',
      invoiceId: `inv-${compactCur}-cust-4`,
      customerId: 'cust-4',
      customerName: 'Warung Kopi Barokah',
      phone: '6281234001004',
      period: currentMonth,
      ruleId: 'start_billing_15',
      ruleLabel: 'Mulai Pembayaran (Tgl 15)',
      messagePreview: 'Kami informasikan tagihan layanan internet SNDHYGR.CO sebesar Rp 400.000 sudah dapat dibayarkan mulai tanggal 15...',
      sentAt: `${offsetDateStr(-2)}T09:10:00`,
    },
  ];

  return {
    version: 1,
    packages,
    customers,
    invoices,
    reminderLogs,
    settings: DEFAULT_SETTINGS,
    lastUpdated: getTodayISO(),
  };
}
