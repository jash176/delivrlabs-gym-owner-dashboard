import { FileX, Printer } from 'lucide-react';
import { useParams } from 'react-router';

import { ReceiptDocument } from '@/components/payments/receipt-document';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { usePublicReceipt } from '@/hooks/use-data';

import styles from './public.module.css';

/**
 * The receipt a member opens from WhatsApp: no admin chrome, branded, printable.
 * With the database the link carries the receipt's unguessable token and works anywhere, no login;
 * in the demo it's the receipt id and works in the same browser session only.
 */
export function PublicReceiptPage() {
  const { id = '' } = useParams();
  const q = usePublicReceipt(id);
  return (
    <main className={styles.page}>
      <h1 className="srOnly">Payment receipt</h1>
      {q.status === 'loading' ? (
        <Skeleton height={520} radius="var(--radius-lg)" style={{ maxWidth: 720, width: '100%' }} />
      ) : !q.data ? (
        <div className={styles.card}>
          <EmptyState icon={FileX} title="This receipt link isn’t valid" description="Ask the gym to send it again." />
        </div>
      ) : (
        <>
          <ReceiptDocument r={q.data} />
          <div className="printHide">
            <Button icon={Printer} onClick={() => window.print()}>
              Print / Save PDF
            </Button>
          </div>
        </>
      )}
    </main>
  );
}
