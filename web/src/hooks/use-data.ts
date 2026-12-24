/**
 * The only door from UI to data. Routes and components call these hooks;
 * they never import services or the mock DB (enforced by ESLint).
 */
import type { InquiryStatus } from '@/services/leads-service';
import { getAdminDashboard, getMemberIndex, getOwnerProfile } from '@/services/admin-service';
import { getAttendanceOverview, getMemberAttendance } from '@/services/attendance-service';
import { getBirthdays, getReminders, getRenewals, logReminder, type ReminderKind } from '@/services/engagement-service';
import { createEvent, createInquiry, getEvent, getEvents, getInquiries, getInquiry, markInquiryRead, setInquiryStatus, type NewEventInput, type NewInquiryInput } from '@/services/leads-service';
import { getLeadForm, getLeadStats, recordLeadView, saveLeadForm, submitLead, syncSubmissions, type LeadFormConfig, type LeadSubmission } from '@/services/lead-form-service';
import { subscribe } from '@/services/demo-persist';
import { adjustStock, createSale, getProduct, getStoreOverview, listSales, PRODUCT_CATEGORIES, restock, saveProduct, type ProductInput, type SaleInput } from '@/services/store-service';
import { getOffer, getOfferAudience, listOffers, markOfferSent, saveOffer, type Audience, type OfferInput } from '@/services/offers-service';
import { getMemberReferrals, getReferrals, resolveReferralCode, rewardReferral, type ReferralItem, type RewardInput } from '@/services/referrals-service';
import { getFeesOverview } from '@/services/fees-service';
import { getMemberDetail, listMemberTable } from '@/services/members-service';
import { addMember, checkInMember, getCheckInData, getPlanOptions, type AddMemberInput } from '@/services/mutations-service';
import { getMemberPaymentContext, getPublicReceipt, getReceipt, getReceiptSettings, listReceipts, takePayment, voidPayment, type Receipt, type TakePaymentInput } from '@/services/payments-service';
import { markSnapshotStale } from '@/data/snapshot';
import { inviteFrontDesk, listStaff } from '@/services/staff-service';
import { useAuth } from '@/app/auth-context';
import { useGymId } from '@/app/config-context';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useQueryAsync } from './use-query-async';

export type { AdminDashboard, HeatmapDay, OwnerProfile } from '@/services/admin-service';
export type { AttendanceOverview, MemberAttendance } from '@/services/attendance-service';
export type { DueItem, FeesOverview } from '@/services/fees-service';
export type { BirthdayItem, QueueItem, ReminderKind, ReminderLogItem, RemindersData, RenewalsData } from '@/services/engagement-service';
export type { Attendee, EventItem, InquiryItem, InquirySource, InquiryStatus, NewInquiryInput } from '@/services/leads-service';
export type { Channel, FieldState, LeadFieldKey, LeadFormConfig, LeadStats } from '@/services/lead-form-service';
export { CHANNELS, INTEREST_OPTIONS, LEAD_FIELDS } from '@/services/lead-form-service';
export type { MemberReferralInfo, ReferralItem, ReferralsOverview, RewardInput } from '@/services/referrals-service';
export type { MemberCredit, Offer, Product, ProductCategory, ReferralStatus, RewardChoice, Sale, StockMove } from '@/services/store';
export type { ProductDetail, ProductInput, ProductItem, SaleInput, StockState, StoreOverview } from '@/services/store-service';
export { PRODUCT_CATEGORIES };
export type { Audience, AudiencePerson, OfferInput, OfferItem } from '@/services/offers-service';
export type { MemberListItem } from '@/services/member-stats';
export type { MemberDetail, PaymentItem, ReminderItem } from '@/services/members-service';
export { CHECKIN_COOLDOWN_HOURS } from '@/services/mutations-service';
export type { PlanOption } from '@/services/mutations-service';
export type { NewEventInput } from '@/services/leads-service';
export type { AddMemberInput, CheckInCandidate, CheckInData, CheckInResult, PayMethod } from '@/services/mutations-service';
export type { Receipt, ReceiptView, TakePaymentInput } from '@/services/payments-service';
export type { StaffMember } from '@/services/staff-service';
export type { PaymentMode, Quote, QuoteLine } from '@/lib/payment-quote';
export type { MemberStatus, MemberSummary, EventSummary, SeriesPoint } from '@shared/services/types';

export function useDashboard() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'dashboard'], () => getAdminDashboard(gymId));
}

export function useMemberIndex(enabled = true) {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'member-index', enabled], () => (enabled ? getMemberIndex(gymId) : Promise.resolve([])));
}

/** The signed-in staff member (the demo owner with mock data). */
export function useOwnerProfile() {
  const gymId = useGymId();
  return useAuth().profile ?? getOwnerProfile(gymId);
}

export function useMemberTable() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'members'], () => listMemberTable(gymId));
}

export function useMemberDetail(id: string) {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'member', id], () => getMemberDetail(gymId, id));
}

export function useFees() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'fees'], () => getFeesOverview(gymId));
}

export function useAttendance() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'attendance'], () => getAttendanceOverview(gymId));
}

export function useMemberAttendance(memberId: string) {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'member-attendance', memberId], () => getMemberAttendance(gymId, memberId));
}

export function useRenewals() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'renewals'], () => getRenewals(gymId));
}

export function useReminders() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'reminders'], () => getReminders(gymId));
}

export function useBirthdays() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'birthdays'], () => getBirthdays(gymId));
}

export function useInquiries() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'inquiries'], () => getInquiries(gymId));
}

export function useInquiry(id: string) {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'inquiry', id], () => (id ? getInquiry(gymId, id) : Promise.resolve({ today: '', item: null })));
}

export function useEvents() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'events'], () => getEvents(gymId));
}

export function useEvent(id: string) {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'event', id], () => getEvent(gymId, id));
}

export function useCheckInData() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'check-in'], () => getCheckInData(gymId));
}

/**
 * Every query key starts with the gym id and every number is derived from the same data, so after
 * a write we refresh the whole gym namespace, including pages visited earlier in the session.
 */
function useWrite<I, O>(fn: (gymId: ReturnType<typeof useGymId>, input: I) => Promise<O>) {
  const gymId = useGymId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: I) => fn(gymId, input),
    // Refresh every cached page for this gym, not just the one on screen, so going back to a
    // list after a change never shows its old copy (cost: one background refetch per visited page).
    // With the database source the shared snapshot reloads once and every page reads from it.
    onSuccess: () => {
      markSnapshotStale(gymId);
      return client.invalidateQueries({ queryKey: [gymId], refetchType: 'all' });
    },
  });
}

/** Membership plans this gym sells (the demo's four, or the gym's own from the database). */
export function usePlans() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'plans'], () => getPlanOptions(gymId));
}

export const useAddMember = () => useWrite<AddMemberInput, { id: string; receiptId: string | null }>(addMember);
export const useTakePayment = () => useWrite<TakePaymentInput, Receipt>(takePayment);
export const useVoidPayment = () => useWrite<string, Receipt>(voidPayment);
export const useCheckIn = () => useWrite<string, Awaited<ReturnType<typeof checkInMember>>>(checkInMember);

export function useReceipts() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'receipts'], () => listReceipts(gymId));
}

/** The receipt behind a public link (no login): /r/<token>. */
export function usePublicReceipt(token: string) {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'public-receipt', token], () => getPublicReceipt(gymId, token));
}

export function useReceipt(id: string) {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'receipt', id], () => getReceipt(gymId, id));
}

/** What the Take payment drawer needs for one member (current term, balance, plan). */
export function usePaymentContext(memberId: string) {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'payment-context', memberId], () => (memberId ? getMemberPaymentContext(gymId, memberId) : Promise.resolve(null)));
}

export function useReceiptSettings() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'receipt-settings'], () => getReceiptSettings(gymId));
}

export function useLeadForm() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'lead-form'], () => getLeadForm(gymId));
}

export function useLeadStats() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'lead-stats'], () => getLeadStats(gymId));
}

export const useSaveLeadForm = () => useWrite<LeadFormConfig, LeadFormConfig>(saveLeadForm);
export const useSubmitLead = () => useWrite<Omit<LeadSubmission, 'id' | 'submittedOn'>, { id: string }>(submitLead);
export const useCreateInquiry = () => useWrite<NewInquiryInput, { id: string }>(createInquiry);
export const useSetInquiryStatus = () => useWrite<{ id: string; status: InquiryStatus }, void>(setInquiryStatus);
export const useMarkInquiryRead = () => useWrite<string, void>(markInquiryRead);

/** Counts a visit to the public lead form (once per mount), by channel (?src=). */
export function useRecordLeadView(channel: string | null = null) {
  const gymId = useGymId();
  useEffect(() => {
    void recordLeadView(gymId, channel).catch(() => {});
  }, [gymId, channel]);
}

/** Log a reminder after the owner opened its WhatsApp link. */
export const useLogReminder = () => useWrite<{ memberId: string; kind: ReminderKind; channel?: 'WhatsApp' | 'SMS' }, void>(logReminder);
export const useCreateEvent = () => useWrite<NewEventInput, { id: string }>(createEvent);

/**
 * Demo: lead-form submissions and form edits made in another tab arrive here through
 * BroadcastChannel; pull them into this tab's data and refresh what's on screen.
 */
export function useDemoSync() {
  const gymId = useGymId();
  const client = useQueryClient();
  useEffect(
    () =>
      subscribe((m) => {
        if (m.gymId !== gymId) return;
        if (m.type === 'lead') syncSubmissions(gymId);
        void client.invalidateQueries({ queryKey: [gymId] });
      }),
    [gymId, client],
  );
}

export function useStaff() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'staff'], () => listStaff(gymId));
}

export const useInviteFrontDesk = () => useWrite<{ name: string; email: string }, void>(inviteFrontDesk);

export function useReferrals() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'referrals'], () => getReferrals(gymId));
}

export function useMemberReferrals(memberId: string) {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'member-referrals', memberId], () => getMemberReferrals(gymId, memberId));
}

/** First name of the member behind a ?ref= code, or null. */
export function useReferrerName(code: string | null) {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'ref-code', code], () => (code ? resolveReferralCode(gymId, code) : Promise.resolve(null)));
}

export const useRewardReferral = () => useWrite<RewardInput, ReferralItem>(rewardReferral);

export function useOffers() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'offers'], () => listOffers(gymId));
}

export function useOffer(id: string) {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'offer', id], () => getOffer(gymId, id));
}

export function useOfferAudience(offerId: string, audience: Audience) {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'offer-audience', offerId, audience], () => getOfferAudience(gymId, offerId, audience));
}

export const useSaveOffer = () => useWrite<OfferInput, { id: string }>(saveOffer);
export const useMarkOfferSent = () => useWrite<{ offerId: string; kind: 'member' | 'inquiry'; id: string }, void>(markOfferSent);

export function useStoreOverview() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'store'], () => getStoreOverview(gymId));
}

export function useProduct(id: string) {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'product', id], () => (id ? getProduct(gymId, id) : Promise.resolve(null)));
}

export function useSales() {
  const gymId = useGymId();
  return useQueryAsync([gymId, 'sales'], () => listSales(gymId));
}

export const useSaveProduct = () => useWrite<ProductInput, { id: string }>(saveProduct);
export const useRestock = () => useWrite<{ productId: string; qty: number; unitCost: number | null; supplier: string }, void>(restock);
export const useAdjustStock = () => useWrite<{ productId: string; qty: number; reason: string }, void>(adjustStock);
export const useCreateSale = () => useWrite<SaleInput, Receipt>(createSale);
