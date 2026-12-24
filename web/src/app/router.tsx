import type { ReactNode } from 'react';
import { createBrowserRouter, type RouteObject } from 'react-router';

import type { OwnerFeatureKey } from '@shared/features/feature-keys';

import { AppShell, type RouteHandle } from '@/components/layout/app-shell';
import { FeatureRoute } from '@/features/feature-route';
import { BirthdaysPage } from '@/routes/birthdays';
import { EventDetailPage } from '@/routes/event-detail';
import { NewEventPage } from '@/routes/event-new';
import { EventsPage } from '@/routes/events';
import { InquiriesPage } from '@/routes/inquiries';
import { InquiryDetailPage } from '@/routes/inquiry-detail';
import { NewInquiryPage } from '@/routes/inquiry-new';
import { PublicLeadFormPage } from '@/routes/public-lead-form';
import { PublicReceiptPage } from '@/routes/public-receipt';
import { ReceiptPage } from '@/routes/receipt';
import { OfferDetailPage } from '@/routes/offer-detail';
import { ProductDetailPage } from '@/routes/product-detail';
import { ProductEditPage } from '@/routes/product-edit';
import { StoreProductsPage } from '@/routes/store-products';
import { StoreSalesPage } from '@/routes/store-sales';
import { StoreSellPage } from '@/routes/store-sell';
import { OfferEditPage } from '@/routes/offer-edit';
import { OffersPage } from '@/routes/offers';
import { ReferralsPage } from '@/routes/referrals';
import { RemindersPage } from '@/routes/reminders';
import { RenewalsPage } from '@/routes/renewals';
import { SettingsPage } from '@/routes/settings';
import { AttendancePage } from '@/routes/attendance';
import { Dashboard, DashboardHeading } from '@/routes/dashboard';
import { FeesPage } from '@/routes/fees';
import { MemberAttendancePage } from '@/routes/member-attendance';
import { MemberDetailPage } from '@/routes/member-detail';
import { NewMemberPage } from '@/routes/member-new';
import { MembersPage } from '@/routes/members';
import { NotFound, RouteError } from '@/routes/not-found';
import { LoginPage, RequireStaff, SetPasswordPage } from '@/routes/auth-pages';

const h = (title: string): RouteHandle => ({ title });

/** Every route under a gated section is wrapped in <FeatureRoute>. */
function gated(path: string, feature: OwnerFeatureKey, title: string, index: ReactNode, children: RouteObject[] = []): RouteObject {
  const guard = (el: ReactNode) => <FeatureRoute feature={feature}>{el}</FeatureRoute>;
  return {
    path,
    handle: h(title),
    children: [{ index: true, element: guard(index) }, ...children.map((c) => ({ ...c, element: guard(c.element) }))],
  };
}

export const routes: RouteObject[] = [
  // Public pages members and leads open from a link: no sidebar, no owner controls.
  { path: 'r/:id', element: <PublicReceiptPage />, errorElement: <RouteError /> },
  { path: 'join/:slug', element: <PublicLeadFormPage />, errorElement: <RouteError /> },
  { path: 'login', element: <LoginPage />, errorElement: <RouteError /> },
  { path: 'set-password', element: <SetPasswordPage />, errorElement: <RouteError /> },
  {
    element: (
      <RequireStaff>
        <AppShell />
      </RequireStaff>
    ),
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Dashboard />, handle: { title: 'Dashboard', Heading: DashboardHeading } satisfies RouteHandle },
      {
        path: 'members',
        handle: h('Members'),
        children: [
          { index: true, element: <MembersPage /> },
          { path: 'new', element: <NewMemberPage />, handle: h('New member') },
          { path: ':id', element: <MemberDetailPage />, handle: h('Member') },
        ],
      },
      gated('fees', 'owner_fees', 'Fees', <FeesPage />),
      gated('attendance', 'owner_attendance', 'Attendance', <AttendancePage />, [
        { path: ':memberId', element: <MemberAttendancePage />, handle: h('Member attendance') },
      ]),
      gated('renewals', 'owner_renewals', 'Renewals', <RenewalsPage />),
      gated('reminders', 'owner_reminders', 'Reminders', <RemindersPage />),
      gated('inquiries', 'owner_inquiries', 'Inquiries', <InquiriesPage />, [
        { path: 'new', element: <NewInquiryPage />, handle: h('New inquiry') },
        { path: ':id', element: <InquiryDetailPage />, handle: h('Inquiry') },
      ]),
      gated('referrals', 'owner_referrals', 'Referrals', <ReferralsPage />),
      gated('offers', 'owner_offers', 'Offers', <OffersPage />, [
        { path: 'new', element: <OfferEditPage />, handle: h('New offer') },
        { path: ':id', element: <OfferDetailPage />, handle: h('Offer') },
        { path: ':id/edit', element: <OfferEditPage />, handle: h('Edit offer') },
      ]),
      gated('events', 'owner_events', 'Events', <EventsPage />, [
        { path: 'new', element: <NewEventPage />, handle: h('New event') },
        { path: ':id', element: <EventDetailPage />, handle: h('Event') },
      ]),
      gated('birthdays', 'owner_birthdays', 'Birthdays', <BirthdaysPage />),
      gated('store', 'owner_store', 'Store', <StoreSellPage />, [
        { path: 'products', element: <StoreProductsPage />, handle: h('Store') },
        { path: 'products/new', element: <ProductEditPage />, handle: h('New product') },
        { path: 'products/:id', element: <ProductDetailPage />, handle: h('Product') },
        { path: 'products/:id/edit', element: <ProductEditPage />, handle: h('Edit product') },
        { path: 'sales', element: <StoreSalesPage />, handle: h('Store') },
      ]),
      { path: 'receipts/:id', element: <ReceiptPage />, handle: h('Receipt') },
      {
        path: 'settings',
        element: (
          <RequireStaff ownerOnly>
            <SettingsPage />
          </RequireStaff>
        ),
        handle: h('Settings'),
      },
      { path: '*', element: <NotFound />, handle: h('Not found') },
    ],
  },
];

/** Created when the gym app mounts, so it starts from the URL at that moment (after sign-in). */
export const createGymRouter = () => createBrowserRouter(routes);
