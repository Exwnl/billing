export type CustomerStatus = 'aktif' | 'isolir' | 'nonaktif';

export type PaymentMethod = 'Tunai' | 'Transfer Bank' | 'QRIS' | 'E-Wallet';

export type ReceiptFormat = '58mm' | '80mm' | 'a4';

export type ReminderRuleId = 'start_billing_15' | 'end_of_month_isolir';

export type AppTab =
  | 'dashboard'
  | 'invoices'
  | 'customers'
  | 'packages'
  | 'reminders'
  | 'settings';

export interface InternetPackage {
  id: string;
  name: string;
  speedMbps: number;
  price: number;
  description: string;
}

export interface Customer {
  id: string;
  code: string; // e.g. NET-001
  name: string;
  phone: string; // normalized 628...
  address: string;
  packageId: string;
  dueDay: number; // 1 - 28
  installDate: string; // YYYY-MM-DD
  status: CustomerStatus;
  pppoeUser?: string;
  notes?: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string; // INV-202612-001
  customerId: string;
  packageId: string;
  packageNameSnapshot: string;
  period: string; // YYYY-MM
  dueDate: string; // YYYY-MM-DD
  baseAmount: number;
  discount: number;
  extraFee: number;
  totalAmount: number;
  status: 'paid' | 'unpaid';
  paidAt?: string; // YYYY-MM-DDTHH:mm:ss
  paymentMethod?: PaymentMethod;
  collectorName?: string;
  paymentNote?: string;
}

export interface ReminderRule {
  id: ReminderRuleId;
  label: string;
  description: string;
  offsetDays: number; // -3 means H-3, 0 means Hari H, +1 means H+1
  enabled: boolean;
  template: string;
}

export interface ReminderLog {
  id: string;
  invoiceId: string;
  customerId: string;
  customerName: string;
  phone: string;
  period: string;
  ruleId: ReminderRuleId | 'manual' | 'receipt';
  ruleLabel: string;
  messagePreview: string;
  sentAt: string; // ISO string
}

export interface BankAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
}

export interface BusinessSettings {
  businessName: string;
  tagline: string;
  address: string;
  adminPhone: string;
  defaultCashier: string;
  defaultReceiptFormat: ReceiptFormat;
  receiptFooter: string;
  bankAccounts: BankAccount[];
  receiptWaTemplate: string;
  autoReminderRules: ReminderRule[];
  waTemplateRevision?: number;
}

export interface BillingDatabase {
  version: number;
  packages: InternetPackage[];
  customers: Customer[];
  invoices: Invoice[];
  reminderLogs: ReminderLog[];
  settings: BusinessSettings;
  lastUpdated: string;
}
