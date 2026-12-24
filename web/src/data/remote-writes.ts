/**
 * Writes for the Supabase source. Each maps one service mutation to a Postgres function (one
 * transaction each) or, where the TypeScript money rules apply, to an Edge Function that
 * recomputes the amounts server-side. Services call these when `isSupabase()`; derived results
 * are read back from a reloaded snapshot by the service itself.
 */
import type { Json } from './database.types';
import { gymUuid, toReceipt } from './supabase-source';
import { must, supabase } from './supabase-client';

import type { LeadFormConfig } from '@/services/lead-form-service';
import type { Receipt } from '@/services/store';

/** Calls an Edge Function and surfaces its `{ error }` message. */
async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().functions.invoke(name, { body });
  if (error) {
    let message = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      const parsed = ctx ? ((await ctx.json()) as { error?: string }) : null;
      if (parsed?.error) message = parsed.error;
    } catch {
      /* keep the generic message */
    }
    throw new Error(message);
  }
  return data as T;
}

const rpc = async <T>(fn: string, args: Record<string, unknown>): Promise<T> =>
  // The generated types know every function; this helper keeps call sites short.
  must(await (supabase().rpc as unknown as (f: string, a: Record<string, unknown>) => PromiseLike<{ data: T; error: { message: string } | null }>)(fn, args));

export async function fetchReceipt(id: string): Promise<Receipt> {
  return toReceipt(must(await supabase().from("receipts").select("*").eq("id", id).single())!);
}

// ── Payments & members ──────────────────────────────────────────────────────
export async function recordPayment(slug: string, kind: 'take' | 'add', input: unknown) {
  return invoke<{ memberId: string; receiptId: string | null }>('record-payment', { gymId: await gymUuid(slug), kind, input });
}

export const voidPayment = (receiptId: string) => rpc<void>('void_payment', { p_receipt_id: receiptId });

export const checkIn = (memberId: string) => rpc<{ ok: true; hour: number } | { ok: false; reason: 'recent'; hour: number }>('check_in', { p_member_id: memberId });

// ── Leads ───────────────────────────────────────────────────────────────────
export const createInquiry = async (slug: string, input: Record<string, unknown>) =>
  rpc<string>('create_inquiry', { p_gym_id: await gymUuid(slug), p: input });
export const setInquiryStatus = (id: string, status: string) => rpc<void>('set_inquiry_status', { p_id: id, p_status: status });
export const markInquiryRead = (id: string) => rpc<void>('mark_inquiry_read', { p_id: id });

export async function saveLeadForm(slug: string, config: LeadFormConfig) {
  const gym = await gymUuid(slug);
  must(await supabase().from('lead_forms').upsert({ gym_id: gym, config: config as unknown as Json, updated_at: new Date().toISOString() }));
}

/** Public (no login). */
export const getLeadForm = (slug: string) => rpc<LeadFormConfig | null>('get_lead_form', { p_slug: slug });
export const recordLeadView = (slug: string, channel: string | null) => rpc<void>('record_lead_view', { p_slug: slug, p_channel: channel });
export const resolveReferralCode = (slug: string, code: string) => rpc<string | null>('resolve_referral_code', { p_slug: slug, p_code: code });
export const submitLead = (slug: string, input: Record<string, unknown>) => rpc<string>('submit_lead', { p_slug: slug, p: input });
export const getPublicReceipt = (token: string) => rpc<(Receipt & { canVoid: boolean; gym: { slug: string; name: string; address: string; phone: string; monogram: string } }) | null>('get_public_receipt', { p_token: token });

// ── Referrals & offers ──────────────────────────────────────────────────────
export const rewardReferral = (referralId: string, choice: unknown, note: string) =>
  rpc<void>('reward_referral', { p_referral_id: referralId, p_choice: choice, p_note: note });
export const saveOffer = async (slug: string, input: Record<string, unknown>) => rpc<string>('save_offer', { p_gym_id: await gymUuid(slug), p: input });
export const markOfferSent = (offerId: string, kind: string, targetId: string) =>
  rpc<void>('mark_offer_sent', { p_offer_id: offerId, p_kind: kind, p_target_id: targetId });

// ── Store ───────────────────────────────────────────────────────────────────
export const saveProduct = async (slug: string, input: Record<string, unknown>) => rpc<string>('save_product', { p_gym_id: await gymUuid(slug), p: input });
export const restock = (productId: string, qty: number, unitCost: number | null, supplier: string) =>
  rpc<void>('restock', { p_product_id: productId, p_qty: Math.round(qty), p_unit_cost: unitCost, p_supplier: supplier });
export const adjustStock = (productId: string, qty: number, reason: string) =>
  rpc<void>('adjust_stock', { p_product_id: productId, p_qty: Math.round(qty), p_reason: reason });
export const createSale = async (slug: string, input: Record<string, unknown>) => rpc<string>('apply_sale', { p_gym_id: await gymUuid(slug), p: input });

// ── Engagement ──────────────────────────────────────────────────────────────
export const logReminder = (memberId: string, kind: 'due' | 'renewal' | 'birthday', channel: 'WhatsApp' | 'SMS' = 'WhatsApp') =>
  rpc<void>('log_reminder', { p_member_id: memberId, p_kind: kind, p_channel: channel });
export const createEvent = async (slug: string, input: Record<string, unknown>) => rpc<string>('create_event', { p_gym_id: await gymUuid(slug), p: input });
