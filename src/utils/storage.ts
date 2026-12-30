import { BillingDatabase, Customer, InternetPackage, Invoice, ReminderLog, ReminderRule } from '../types/billing';
import { createSeedDatabase, CURRENT_WA_TEMPLATE_REVISION, DEFAULT_SETTINGS } from '../data/seed';
import { buildDueDate, getCurrentMonthKey, getDaysDifferenceFromToday, getLastDayOfMonth } from './format';

const STORAGE_KEY = 'netkas_billing_db_v1';

export function loadDatabase(): BillingDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDatabase();
      saveDatabase(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<BillingDatabase>;
    if (!parsed || !Array.isArray(parsed.customers) || !Array.isArray(parsed.packages)) {
      const seed = createSeedDatabase();
      saveDatabase(seed);
      return seed;
    }
    const prevRevision = parsed.settings?.waTemplateRevision ?? 1;
    const savedBanks = parsed.settings?.bankAccounts ?? [];
    const hasOldPlaceholderBank =
      savedBanks.length === 0 ||
      savedBanks.some((b) => b.accountNumber.replace(/\s+/g, '') === '1234567890');
    const existingRules = parsed.settings?.autoReminderRules ?? [];
    const hasOldRuleIds = existingRules.some(
      (r) => r.id !== 'start_billing_15' && r.id !== 'end_of_month_isolir'
    );
    const needsTemplateMigration = prevRevision < 4 || hasOldRuleIds || existingRules.length !== 2;
    const needsBankMigration = prevRevision < 3 || hasOldPlaceholderBank;
    const needsSave =
      prevRevision < CURRENT_WA_TEMPLATE_REVISION || hasOldPlaceholderBank || hasOldRuleIds;

    const migratedRules = needsTemplateMigration
      ? DEFAULT_SETTINGS.autoReminderRules
      : existingRules.length
      ? existingRules
      : DEFAULT_SETTINGS.autoReminderRules;

    const rawInvoices = Array.isArray(parsed.invoices) ? parsed.invoices : [];
    const reconciled = reconcileUnpaidInvoices(rawInvoices, parsed.customers, parsed.packages);

    const db: BillingDatabase = {
      version: 1,
      packages: parsed.packages,
      customers: parsed.customers,
      invoices: reconciled.invoices,
      reminderLogs: Array.isArray(parsed.reminderLogs) ? parsed.reminderLogs : [],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {}),
        bankAccounts: needsBankMigration
          ? DEFAULT_SETTINGS.bankAccounts
          : parsed.settings?.bankAccounts ?? DEFAULT_SETTINGS.bankAccounts,
        autoReminderRules: migratedRules,
        receiptWaTemplate: needsTemplateMigration
          ? DEFAULT_SETTINGS.receiptWaTemplate
          : parsed.settings?.receiptWaTemplate || DEFAULT_SETTINGS.receiptWaTemplate,
        waTemplateRevision: CURRENT_WA_TEMPLATE_REVISION,
      },
      lastUpdated: parsed.lastUpdated || new Date().toISOString(),
    };

    if (needsSave || reconciled.changed) {
      saveDatabase(db);
    }
    return db;
  } catch {
    return createSeedDatabase();
  }
}

export function saveDatabase(db: BillingDatabase): void {
  try {
    const payload: BillingDatabase = {
      ...db,
      lastUpdated: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.error('Gagal menyimpan data lokal:', err);
  }
}

export function reconcileUnpaidInvoices(
  invoices: Invoice[],
  customers: Customer[],
  packages: InternetPackage[]
): { invoices: Invoice[]; changed: boolean; updatedCount: number } {
  const customerMap = new Map(customers.map((c) => [c.id, c]));
  const pkgMap = new Map(packages.map((p) => [p.id, p]));
  let updatedCount = 0;

  const nextInvoices = invoices.map((inv) => {
    if (inv.status === 'paid') return inv;
    const customer = customerMap.get(inv.customerId);
    if (!customer) return inv;

    const expectedDueDate = buildDueDate(inv.period, customer.dueDay);
    const pkg = pkgMap.get(customer.packageId);

    const expectedPackageId = pkg ? pkg.id : inv.packageId;
    const expectedPackageName = pkg ? `${pkg.name} (${pkg.speedMbps} Mbps)` : inv.packageNameSnapshot;
    const expectedBaseAmount = pkg ? pkg.price : inv.baseAmount;
    const expectedTotalAmount = Math.max(0, expectedBaseAmount + inv.extraFee - inv.discount);

    if (
      inv.dueDate !== expectedDueDate ||
      inv.packageId !== expectedPackageId ||
      inv.packageNameSnapshot !== expectedPackageName ||
      inv.baseAmount !== expectedBaseAmount ||
      inv.totalAmount !== expectedTotalAmount
    ) {
      updatedCount++;
      return {
        ...inv,
        dueDate: expectedDueDate,
        packageId: expectedPackageId,
        packageNameSnapshot: expectedPackageName,
        baseAmount: expectedBaseAmount,
        totalAmount: expectedTotalAmount,
      };
    }
    return inv;
  });

  return { invoices: nextInvoices, changed: updatedCount > 0, updatedCount };
}

export interface AutoReminderItem {
  invoice: Invoice;
  customer: Customer;
  rule: ReminderRule;
  diffDays: number;
  alreadySentToday: boolean;
}

/**
 * Compute unpaid invoices for the selected billing month matching the 2-stage schedule:
 * - Past month (< real current month): matches end_of_month_isolir (overdue / isolasi).
 * - Current month: day >= 15 and < last day matches start_billing_15; last day matches end_of_month_isolir.
 * - Future month (> real current month): matches start_billing_15 so operator can preview/prepare.
 */
export function computeAutoReminderQueue(
  invoices: Invoice[],
  customers: Customer[],
  rules: ReminderRule[],
  logs: ReminderLog[],
  selectedPeriod: string
): AutoReminderItem[] {
  const customerMap = new Map(customers.map((c) => [c.id, c]));
  const enabledRules = rules.filter((r) => r.enabled);
  const now = new Date();
  const todayDay = now.getDate();
  const lastDayOfMonth = getLastDayOfMonth(now.getFullYear(), now.getMonth() + 1);
  const realCurrentMonth = getCurrentMonthKey();
  const todayPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    todayDay
  ).padStart(2, '0')}`;

  const sentTodayKeys = new Set(
    logs
      .filter((l) => l.sentAt.slice(0, 10) === todayPrefix && l.ruleId !== 'receipt')
      .map((l) => `${l.invoiceId}__${l.ruleId}`)
  );

  const startRule = enabledRules.find((r) => r.id === 'start_billing_15');
  const endRule = enabledRules.find((r) => r.id === 'end_of_month_isolir');

  const results: AutoReminderItem[] = [];

  for (const invoice of invoices) {
    if (invoice.status === 'paid') continue;
    if (invoice.period !== selectedPeriod) continue;
    const customer = customerMap.get(invoice.customerId);
    if (!customer || customer.status === 'nonaktif') continue;

    const diffDays = getDaysDifferenceFromToday(invoice.dueDate);
    let matchedRule: ReminderRule | undefined;

    if (selectedPeriod < realCurrentMonth) {
      matchedRule = endRule || startRule;
    } else if (selectedPeriod > realCurrentMonth) {
      matchedRule = startRule || endRule;
    } else if (todayDay === lastDayOfMonth) {
      matchedRule = endRule || startRule;
    } else if (todayDay >= 15 && todayDay < lastDayOfMonth) {
      matchedRule = startRule;
    }

    if (matchedRule) {
      results.push({
        invoice,
        customer,
        rule: matchedRule,
        diffDays,
        alreadySentToday: sentTodayKeys.has(`${invoice.id}__${matchedRule.id}`),
      });
    }
  }

  return results.sort((a, b) => {
    if (a.rule.id !== b.rule.id) {
      return a.rule.id === 'end_of_month_isolir' ? -1 : 1;
    }
    return b.diffDays - a.diffDays;
  });
}
