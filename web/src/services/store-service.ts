/**
 * Store & inventory: products, stock (always the sum of its movements), sales and their receipts.
 * Store money is reported separately from membership fees. TODO: /store endpoints.
 */
import * as remote from '@/data/remote-writes';
import { markSnapshotStale, ready } from '@/data/snapshot';
import { isSupabase } from '@/data/source';
import type { GymId } from '@shared/config/gym-config.types';
import { hashString } from '@shared/lib/hash';
import { createRng } from '@shared/services/mock/rng';
import { latency } from '@shared/services/network';

import { addDaysISO } from '@/lib/dates';
import type { QuoteLine } from '@/lib/payment-quote';

import { getOwnerProfile } from './owner';
import {
  getStore,
  nextReceiptNumber,
  onStoreBuilt,
  type PayMethod,
  type Product,
  type ProductCategory,
  type Receipt,
  type Sale,
  type SaleLine,
  type StockMove,
  type WebStore,
} from './store';

export const PRODUCT_CATEGORIES: ProductCategory[] = ['Supplements', 'Snacks', 'Drinks', 'Merchandise', 'Other'];

const SEED: Omit<Product, 'id' | 'active' | 'createdOn'>[] = [
  { name: 'Whey protein', category: 'Supplements', unit: '1 kg tub', price: 3299, cost: 2450, lowAt: 5 },
  { name: 'Creatine monohydrate', category: 'Supplements', unit: '250 g', price: 899, cost: 560, lowAt: 4 },
  { name: 'Peanut butter', category: 'Snacks', unit: '1 kg jar', price: 449, cost: 300, lowAt: 6 },
  { name: 'Protein bar', category: 'Snacks', unit: 'single bar', price: 120, cost: 70, lowAt: 15 },
  { name: 'Electrolyte drink', category: 'Drinks', unit: '500 ml', price: 60, cost: 32, lowAt: 20 },
  { name: 'Black coffee', category: 'Drinks', unit: 'cup', price: 50, cost: 15, lowAt: 0 },
  { name: 'Shaker bottle', category: 'Merchandise', unit: '700 ml', price: 349, cost: 150, lowAt: 5 },
  { name: 'Gym T-shirt', category: 'Merchandise', unit: 'any size', price: 699, cost: 320, lowAt: 5 },
];

const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export function stockOf(s: WebStore, productId: string) {
  return s.stockMoves.reduce((t, m) => (m.productId === productId ? t + m.qty : t), 0);
}

/** Records a sale: stock moves out, a receipt is issued, and an on-account sale goes onto the member's balance. */
function recordSale(
  s: WebStore,
  gymId: string,
  input: { on: string; at: string | null; lines: SaleLine[]; memberId: string | null; name: string; phone: string; discount: number; method: PayMethod; onAccount: boolean },
): Sale {
  const gross = input.lines.reduce((t, l) => t + l.price * l.qty, 0);
  const discount = Math.min(gross, Math.max(0, Math.round(input.discount)));
  const total = gross - discount;
  const saleId = `sl${s.sales.length + 1}-${input.on.replace(/-/g, '')}`;
  const receiptId = `rs-${saleId}`;
  for (const l of input.lines) s.stockMoves.push({ id: `mv${s.stockMoves.length + 1}`, productId: l.productId, kind: 'sale', qty: -l.qty, on: input.on, saleId });
  let balanceAfter: number | null = null;
  if (input.memberId) {
    // Read the ledger on `s` directly: this also runs while the store is being seeded.
    const before = s.carried.get(input.memberId) ?? 0;
    if (input.onAccount) {
      s.carried.set(input.memberId, before + total);
      balanceAfter = before + total;
    }
  }
  const lines: QuoteLine[] = input.lines.map((l) => ({ kind: 'product', label: `${l.name} (${l.unit}) × ${l.qty}`, amount: l.price * l.qty }));
  if (discount) lines.push({ kind: 'discount', label: 'Discount', amount: -discount });
  const receipt: Receipt = {
    id: receiptId,
    number: nextReceiptNumber(s, input.on),
    issuedOn: input.on,
    issuedAt: input.at,
    kind: 'store',
    purpose: 'sale',
    memberId: input.memberId,
    customerName: input.name || 'Walk-in customer',
    customerPhone: input.phone,
    lines,
    total,
    paid: input.onAccount ? 0 : total,
    method: input.method,
    balanceAfter,
    note: input.onAccount ? 'Added to member’s balance' : '',
    receivedBy: getOwnerProfile(gymId as GymId).name,
    paymentId: null,
    voided: false,
    imported: false,
    taxLines: [],
    saleId,
    onAccount: input.onAccount,
  };
  s.receipts.push(receipt);
  const sale: Sale = { id: saleId, on: input.on, at: input.at, lines: input.lines, memberId: input.memberId, customerName: receipt.customerName, customerPhone: input.phone, discount, total, method: input.method, onAccount: input.onAccount, receiptId };
  s.sales.push(sale);
  return sale;
}

onStoreBuilt((s, gymId) => {
  const rng = createRng(hashString(`${gymId}:store`));
  const t = s.db.today;
  SEED.forEach((p, i) => {
    const id = `pr${i + 1}`;
    s.products.push({ ...p, id, active: true, createdOn: addDaysISO(t, -90) });
    // Opening stock, then a top-up a month ago. Coffee is made to order: a large standing stock.
    s.stockMoves.push({ id: `mv${s.stockMoves.length + 1}`, productId: id, kind: 'restock', qty: p.category === 'Drinks' ? 120 : 24, on: addDaysISO(t, -60), unitCost: p.cost, supplier: 'Opening stock' });
    s.stockMoves.push({ id: `mv${s.stockMoves.length + 1}`, productId: id, kind: 'restock', qty: p.category === 'Drinks' ? 60 : 10, on: addDaysISO(t, -28), unitCost: p.cost, supplier: 'City Wholesale' });
  });
  // A month of sales (most cash/UPI, a few on a member's account).
  const members = s.db.members.filter((m) => m.endOn >= t);
  for (let back = 30; back >= 1; back--) {
    const on = addDaysISO(t, -back);
    const count = rng.int(1, 4);
    for (let k = 0; k < count; k++) {
      const p = s.products[rng.int(0, s.products.length - 1)];
      const left = stockOf(s, p.id);
      const qty = Math.min(left, p.category === 'Supplements' || p.category === 'Merchandise' ? 1 : rng.int(1, 3));
      if (qty <= 0) continue;
      const member = rng.chance(0.6) ? members[rng.int(0, members.length - 1)] : null;
      recordSale(s, gymId, {
        on,
        at: `${String(rng.pick([7, 8, 18, 19, 20])).padStart(2, '0')}:${rng.pick(['05', '20', '40'])}`,
        lines: [{ productId: p.id, name: p.name, unit: p.unit, qty, price: p.price, cost: p.cost }],
        memberId: member?.id ?? null,
        name: member ? `${member.firstName} ${member.lastName}` : '',
        phone: member?.phone ?? '',
        discount: 0,
        method: rng.pick(['UPI', 'UPI', 'Cash', 'Card'] as const),
        onAccount: false,
      });
    }
  }
  // Make the low-stock states visible: whey runs low, the T-shirt sells out.
  const drain = (id: string, keep: number) => {
    const q = stockOf(s, id) - keep;
    if (q > 0) s.stockMoves.push({ id: `mv${s.stockMoves.length + 1}`, productId: id, kind: 'adjust', qty: -q, on: addDaysISO(t, -2), reason: 'Stock count correction' });
  };
  drain('pr1', 3);
  drain('pr8', 0);
});

export type StockState = 'in' | 'low' | 'out';
export type ProductItem = Product & { stock: number; state: StockState; sold30: number; revenue30: number; margin: number | null };

function toItem(s: WebStore, p: Product): ProductItem {
  const stock = stockOf(s, p.id);
  const since = addDaysISO(s.db.today, -29);
  const lines = s.sales.filter((x) => x.on >= since).flatMap((x) => x.lines.filter((l) => l.productId === p.id));
  return {
    ...p,
    stock,
    state: stock <= 0 ? 'out' : stock <= p.lowAt ? 'low' : 'in',
    sold30: lines.reduce((t, l) => t + l.qty, 0),
    revenue30: lines.reduce((t, l) => t + l.qty * l.price, 0),
    margin: p.cost !== null && p.price > 0 ? Math.round(((p.price - p.cost) / p.price) * 100) : null,
  };
}

export type StoreOverview = {
  today: string;
  products: ProductItem[];
  salesThisMonth: number;
  salesCount: number;
  grossProfit: number;
  onAccount: number;
  lowStock: number;
  top: { productId: string; name: string; qty: number; revenue: number }[];
};

export async function getStoreOverview(gymId: GymId): Promise<StoreOverview> {
  await ready(gymId);
  await latency(300);
  const s = getStore(gymId);
  const month = s.db.today.slice(0, 7);
  const thisMonth = s.sales.filter((x) => x.on.startsWith(month));
  const products = s.products.map((p) => toItem(s, p));
  const byProduct = new Map<string, { productId: string; name: string; qty: number; revenue: number }>();
  for (const sale of thisMonth)
    for (const l of sale.lines) {
      const e = byProduct.get(l.productId) ?? { productId: l.productId, name: l.name, qty: 0, revenue: 0 };
      e.qty += l.qty;
      e.revenue += l.qty * l.price;
      byProduct.set(l.productId, e);
    }
  return {
    today: s.db.today,
    products,
    salesThisMonth: thisMonth.reduce((t, x) => t + x.total, 0),
    salesCount: thisMonth.length,
    grossProfit: thisMonth.reduce((t, x) => t + x.lines.reduce((u, l) => u + (l.cost === null ? 0 : (l.price - l.cost) * l.qty), 0) - x.discount, 0),
    onAccount: thisMonth.filter((x) => x.onAccount).reduce((t, x) => t + x.total, 0),
    lowStock: products.filter((p) => p.active && p.state !== 'in').length,
    top: [...byProduct.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 5),
  };
}

export type ProductDetail = { product: ProductItem; moves: (StockMove & { balance: number })[] };

export async function getProduct(gymId: GymId, id: string): Promise<ProductDetail | null> {
  await ready(gymId);
  await latency(200);
  const s = getStore(gymId);
  const p = s.products.find((x) => x.id === id);
  if (!p) return null;
  let balance = 0;
  const moves = s.stockMoves
    .filter((m) => m.productId === id)
    .map((m) => {
      balance += m.qty;
      return { ...m, balance };
    })
    .reverse();
  return { product: toItem(s, p), moves };
}

export type ProductInput = Omit<Product, 'id' | 'createdOn' | 'active'> & { id?: string; active?: boolean; openingStock?: number };

export async function saveProduct(gymId: GymId, input: ProductInput): Promise<{ id: string }> {
  if (isSupabase()) {
    const id = await remote.saveProduct(gymId, { ...input, id: input.id ?? null });
    markSnapshotStale(gymId);
    return { id };
  }
  await latency(250);
  const s = getStore(gymId);
  if (!input.name.trim()) throw new Error('Add a name');
  if (!(input.price > 0)) throw new Error('Enter a selling price');
  const fields = { name: input.name.trim(), category: input.category, unit: input.unit.trim(), price: input.price, cost: input.cost, lowAt: Math.max(0, input.lowAt) };
  if (input.id) {
    const p = s.products.find((x) => x.id === input.id);
    if (!p) throw new Error('Product not found');
    Object.assign(p, fields, input.active === undefined ? {} : { active: input.active });
    return { id: p.id };
  }
  const id = `pr${s.products.length + 1}-${Date.now().toString(36)}`;
  s.products.push({ ...fields, id, active: true, createdOn: s.db.today });
  if (input.openingStock && input.openingStock > 0)
    s.stockMoves.push({ id: `mv${s.stockMoves.length + 1}`, productId: id, kind: 'restock', qty: input.openingStock, on: s.db.today, unitCost: input.cost, supplier: 'Opening stock' });
  return { id };
}

export async function restock(gymId: GymId, input: { productId: string; qty: number; unitCost: number | null; supplier: string }): Promise<void> {
  if (isSupabase()) {
    await remote.restock(input.productId, input.qty, input.unitCost, input.supplier);
    markSnapshotStale(gymId);
    return;
  }
  await latency(250);
  const s = getStore(gymId);
  if (!s.products.some((p) => p.id === input.productId)) throw new Error('Product not found');
  if (!(input.qty > 0)) throw new Error('Enter how many came in');
  s.stockMoves.push({ id: `mv${s.stockMoves.length + 1}`, productId: input.productId, kind: 'restock', qty: Math.round(input.qty), on: s.db.today, unitCost: input.unitCost, supplier: input.supplier.trim() || undefined });
}

export async function adjustStock(gymId: GymId, input: { productId: string; qty: number; reason: string }): Promise<void> {
  if (isSupabase()) {
    await remote.adjustStock(input.productId, input.qty, input.reason);
    markSnapshotStale(gymId);
    return;
  }
  await latency(250);
  const s = getStore(gymId);
  if (!s.products.some((p) => p.id === input.productId)) throw new Error('Product not found');
  if (!input.qty) throw new Error('Enter the change');
  if (stockOf(s, input.productId) + input.qty < 0) throw new Error('Stock can’t go below zero');
  s.stockMoves.push({ id: `mv${s.stockMoves.length + 1}`, productId: input.productId, kind: 'adjust', qty: Math.round(input.qty), on: s.db.today, reason: input.reason });
}

export type SaleInput = {
  items: { productId: string; qty: number }[];
  memberId: string | null;
  name: string;
  phone: string;
  discount: number;
  method: PayMethod;
  onAccount: boolean;
};

export async function createSale(gymId: GymId, input: SaleInput): Promise<Receipt> {
  if (isSupabase()) {
    // Prices, stock and totals are taken from the database under a lock (apply_sale), never from the cart.
    const receiptId = await remote.createSale(gymId, { ...input, items: input.items.map((i) => ({ productId: i.productId, qty: i.qty })) });
    markSnapshotStale(gymId);
    return remote.fetchReceipt(receiptId);
  }
  await latency(350);
  const s = getStore(gymId);
  if (!input.items.length) throw new Error('The cart is empty');
  if (input.onAccount && !input.memberId) throw new Error('Only members can add a sale to their balance');
  const lines: SaleLine[] = input.items.map((i) => {
    const p = s.products.find((x) => x.id === i.productId);
    if (!p || !p.active) throw new Error('A product in the cart is not available');
    if (!(i.qty > 0)) throw new Error(`Check the quantity of ${p.name}`);
    if (stockOf(s, p.id) < i.qty) throw new Error(`Only ${stockOf(s, p.id)} ${p.name} left`);
    return { productId: p.id, name: p.name, unit: p.unit, qty: Math.round(i.qty), price: p.price, cost: p.cost };
  });
  const member = input.memberId ? s.db.members.find((m) => m.id === input.memberId) : null;
  const sale = recordSale(s, gymId, {
    on: s.db.today,
    at: nowTime(),
    lines,
    memberId: member?.id ?? null,
    name: member ? `${member.firstName} ${member.lastName}` : input.name.trim(),
    phone: member?.phone ?? input.phone.trim(),
    discount: input.discount,
    method: input.method,
    onAccount: input.onAccount,
  });
  return s.receipts.find((r) => r.id === sale.receiptId)!;
}

export async function listSales(gymId: GymId): Promise<{ today: string; rows: Sale[] }> {
  await ready(gymId);
  await latency(250);
  const s = getStore(gymId);
  return { today: s.db.today, rows: [...s.sales].reverse() };
}
