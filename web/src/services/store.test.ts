import { describe, expect, it } from 'vitest';

import { setSlowNetwork } from '@shared/services/network';

import { getAdminDashboard } from './admin-service';
import { getFeesOverview } from './fees-service';
import { getMemberDetail, listMemberTable } from './members-service';
import { listReceipts } from './payments-service';
import { adjustStock, createSale, getProduct, getStoreOverview, restock, saveProduct } from './store-service';

setSlowNetwork(false);
const gym = 'pulse';

describe('store & inventory', () => {
  it('seeds products, a month of sales, and low / out-of-stock states', async () => {
    const o = await getStoreOverview(gym);
    expect(o.products).toHaveLength(8);
    expect(o.products.find((p) => p.id === 'pr1')?.state).toBe('low');
    expect(o.products.find((p) => p.id === 'pr8')?.state).toBe('out');
    expect(o.salesCount).toBeGreaterThan(0);
    expect((await getAdminDashboard(gym)).lowStock).toBe(o.lowStock);
  });

  it('stock is always the sum of its movements', async () => {
    const d = (await getProduct(gym, 'pr3'))!;
    const sum = d.moves.reduce((t, m) => t + m.qty, 0);
    expect(d.product.stock).toBe(sum);
    expect(d.moves[0].balance).toBe(sum);
  });

  it('a sale takes stock, issues a store receipt, and leaves fees untouched', async () => {
    const before = (await getProduct(gym, 'pr4'))!.product.stock;
    const fees0 = await getFeesOverview(gym);
    const r = await createSale(gym, { items: [{ productId: 'pr4', qty: 3 }], memberId: null, name: 'Walk In', phone: '', discount: 20, method: 'Cash', onAccount: false });
    expect(r.kind).toBe('store');
    expect(r.total).toBe(3 * 120 - 20);
    expect(r.paid).toBe(340);
    expect((await getProduct(gym, 'pr4'))!.product.stock).toBe(before - 3);
    expect((await listReceipts(gym)).rows[0].id).toBe(r.id);
    const fees1 = await getFeesOverview(gym);
    expect(fees1.collectedThisMonth).toBe(fees0.collectedThisMonth);
  });

  it('refuses to oversell, sell inactive items, or put walk-ins on account', async () => {
    await expect(createSale(gym, { items: [{ productId: 'pr8', qty: 1 }], memberId: null, name: '', phone: '', discount: 0, method: 'UPI', onAccount: false })).rejects.toThrow('Only 0');
    await expect(createSale(gym, { items: [{ productId: 'pr4', qty: 1 }], memberId: null, name: '', phone: '', discount: 0, method: 'UPI', onAccount: true })).rejects.toThrow('Only members');
    await expect(createSale(gym, { items: [], memberId: null, name: '', phone: '', discount: 0, method: 'UPI', onAccount: false })).rejects.toThrow('empty');
  });

  it('an on-account sale raises the member’s dues everywhere', async () => {
    const m = (await listMemberTable(gym)).find((x) => x.status === 'active' && x.amountDue === 0)!;
    const d0 = await getAdminDashboard(gym);
    const r = await createSale(gym, { items: [{ productId: 'pr3', qty: 2 }], memberId: m.id, name: '', phone: '', discount: 0, method: 'UPI', onAccount: true });
    expect(r.paid).toBe(0);
    expect(r.balanceAfter).toBe(898);
    expect((await getMemberDetail(gym, m.id))?.amountDue).toBe(898);
    const d1 = await getAdminDashboard(gym);
    const fees = await getFeesOverview(gym);
    expect(d1.attention.overdue.count).toBe(d0.attention.overdue.count + 1);
    expect(fees.dues.some((x) => x.id === m.id)).toBe(true);
    expect(d1.pendingAmount).toBe(fees.pendingAmount);
  });

  it('restock, adjust and new products', async () => {
    await restock(gym, { productId: 'pr8', qty: 12, unitCost: 300, supplier: 'Printer' });
    expect((await getProduct(gym, 'pr8'))!.product.state).toBe('in');
    await expect(adjustStock(gym, { productId: 'pr8', qty: -999, reason: 'x' })).rejects.toThrow('below zero');
    await adjustStock(gym, { productId: 'pr8', qty: -2, reason: 'Damaged' });
    expect((await getProduct(gym, 'pr8'))!.product.stock).toBe(10);
    const { id } = await saveProduct(gym, { name: 'Oats', category: 'Snacks', unit: '1 kg', price: 250, cost: 180, lowAt: 3, openingStock: 10 });
    const p = (await getProduct(gym, id))!.product;
    expect(p.stock).toBe(10);
    expect(p.margin).toBe(28);
    await expect(saveProduct(gym, { name: '', category: 'Snacks', unit: '', price: 10, cost: null, lowAt: 0 })).rejects.toThrow('name');
  });
});
