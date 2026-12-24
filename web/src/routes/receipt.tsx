import { FileX, MessageCircle, Printer, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';

import { useGym } from '@/app/config-context';
import { PageHeader, PageStack } from '@/components/layout/page-header';
import { ReceiptDocument } from '@/components/payments/receipt-document';
import { TakePaymentDrawer } from '@/components/payments/take-payment-drawer';
import { Button, ButtonAnchor, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useReceipt, useVoidPayment, type PaymentMode } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { receiptMessage, whatsappLink } from '@/lib/receipt-text';
import { useAuth } from '@/app/auth-context';

/** A receipt inside the admin: print / save as PDF, send on WhatsApp, or void & redo the latest payment. */
export function ReceiptPage() {
  // Voiding undoes money: owners only (the database enforces it too).
  const auth = useAuth();
  const isOwner = auth.role === 'owner' || auth.isPlatformAdmin;
  const { id = '' } = useParams();
  const q = useReceipt(id);
  const gym = useGym();
  const fmt = useFormat();
  const voidPayment = useVoidPayment();
  const [confirming, setConfirming] = useState(false);
  const [redo, setRedo] = useState<{ memberId: string; mode: PaymentMode } | null>(null);

  if (q.status === 'error')
    return (
      <Card>
        <ErrorState title="Couldn’t load this receipt" error={q.error} onRetry={q.retry} />
      </Card>
    );
  if (q.status === 'loading')
    return (
      <PageStack>
        <span className="srOnly" role="status">
          Loading receipt…
        </span>
        <Skeleton width={90} height={14} />
        <Skeleton height={520} radius="var(--radius-lg)" style={{ maxWidth: 720 }} />
      </PageStack>
    );
  const r = q.data;
  if (!r)
    return (
      <Card>
        <EmptyState icon={FileX} title="Receipt not found" action={<ButtonLink to="/fees?tab=receipts">All receipts</ButtonLink>} />
      </Card>
    );

  const doVoid = () =>
    voidPayment.mutate(r.id, {
      onSuccess: () => {
        setConfirming(false);
        if (r.memberId) setRedo({ memberId: r.memberId, mode: r.purpose === 'balance' ? 'balance' : 'renew' });
      },
    });

  return (
    <PageStack className="fadeIn">
      <div className="printHide">
        <PageHeader
          back={r.memberId ? { to: `/members/${r.memberId}`, label: r.customerName } : { to: '/fees?tab=receipts', label: 'Receipts' }}
          actions={
            <>
              <Button icon={Printer} onClick={() => window.print()}>
                Print / Save PDF
              </Button>
              {r.customerPhone && !r.voided ? (
                <ButtonAnchor href={whatsappLink(r.customerPhone, receiptMessage(r, gym.name, fmt))} icon={MessageCircle}>
                  Send on WhatsApp
                </ButtonAnchor>
              ) : null}
              {r.canVoid && isOwner ? (
                <Button variant="ghost" icon={RotateCcw} onClick={() => setConfirming(true)}>
                  Void & redo
                </Button>
              ) : null}
            </>
          }
        />
      </div>
      {confirming ? (
        <Card className="printHide" role="alertdialog" aria-labelledby="void-title">
          <p className="title2" id="void-title">
            Void {r.number}?
          </p>
          <p className="bodySm muted">
            This undoes the payment: {r.customerName}’s membership and balance go back to how they were, and {fmt.money(r.paid)} comes off this month’s
            collections. The receipt stays on record, marked void. You can take the payment again straight away.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button variant="danger" onClick={doVoid} disabled={voidPayment.isPending}>
              {voidPayment.isPending ? 'Voiding…' : 'Void and redo'}
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Keep it
            </Button>
          </div>
          {voidPayment.isError ? (
            <p role="alert" className="bodySm" style={{ color: 'var(--status-danger-fg)' }}>
              {voidPayment.error instanceof Error ? voidPayment.error.message : 'Couldn’t void this receipt.'}
            </p>
          ) : null}
        </Card>
      ) : null}
      <ReceiptDocument r={r} />
      <TakePaymentDrawer open={redo !== null} memberId={redo?.memberId} mode={redo?.mode} onClose={() => setRedo(null)} />
    </PageStack>
  );
}
