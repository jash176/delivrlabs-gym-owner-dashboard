import { Monogram } from '@/components/ui/avatar';
import type { ReceiptView } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';

import styles from './receipt.module.css';

const PURPOSE = { new: 'New membership', renew: 'Membership renewal', balance: 'Balance payment', sale: 'Store sale' } as const;

/** Printable receipt. Used in the admin (/receipts/:id) and on the public page members open (/r/:id). */
export function ReceiptDocument({ r }: { r: ReceiptView }) {
  const fmt = useFormat();
  const subtotal = r.lines.filter((l) => l.amount > 0).reduce((s, l) => s + l.amount, 0);
  const discounts = r.lines.filter((l) => l.amount < 0).reduce((s, l) => s + l.amount, 0);
  return (
    <article className={[styles.doc, r.voided && styles.voided].filter(Boolean).join(' ')} aria-label={`Receipt ${r.number}${r.voided ? ' (void)' : ''}`}>
      {r.voided ? (
        <span className={styles.void} aria-hidden>
          VOID
        </span>
      ) : null}
      <header className={styles.head}>
        <div className={styles.gym}>
          <Monogram text={r.gym.monogram} size="lg" />
          <div className={styles.gymText}>
            <span className={styles.gymName}>{r.gym.name}</span>
            {r.gym.address ? <span>{r.gym.address}</span> : null}
            {r.gym.phone ? <span>{r.gym.phone}</span> : null}
          </div>
        </div>
        <div className={styles.meta}>
          <span className={styles.title}>{r.voided ? 'Receipt · Void' : 'Receipt'}</span>
          <span className={styles.number}>{r.number}</span>
          <span>
            {fmt.date(r.issuedOn)}
            {r.issuedAt ? `, ${r.issuedAt}` : ''}
          </span>
        </div>
      </header>

      <dl className={styles.billTo}>
        <div>
          <dt>Received from</dt>
          <dd>{r.customerName}</dd>
          {r.customerPhone ? <dd style={{ fontWeight: 500 }}>{r.customerPhone}</dd> : null}
        </div>
        <div>
          <dt>For</dt>
          <dd>{PURPOSE[r.purpose]}</dd>
          {r.memberId ? <dd style={{ fontWeight: 500 }}>Member ID {r.memberId.toUpperCase()}</dd> : null}
        </div>
      </dl>

      <table className={styles.lines}>
        <caption className="srOnly">Items</caption>
        <thead>
          <tr>
            <th scope="col">Description</th>
            <th scope="col" className={styles.amount}>
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {r.lines.map((l, i) => (
            <tr key={i}>
              <td>
                {l.label}
                {l.period ? (
                  <span className={styles.sub}>
                    {fmt.date(l.period.startOn)} – {fmt.date(l.period.endOn)}
                  </span>
                ) : null}
                {l.days ? <span className={styles.sub}>+{l.days} free days</span> : null}
              </td>
              <td className={styles.amount}>{l.amount === 0 ? '—' : `${l.amount < 0 ? '−' : ''}${fmt.money(Math.abs(l.amount))}`}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className={styles.totals}>
        {discounts < 0 ? (
          <>
            <dt>Subtotal</dt>
            <dd>{fmt.money(subtotal)}</dd>
            <dt>Discounts</dt>
            <dd>−{fmt.money(Math.abs(discounts))}</dd>
          </>
        ) : null}
        {r.taxLines.map((t) => (
          <div key={t.label} style={{ display: 'contents' }}>
            <dt>{t.label}</dt>
            <dd>{fmt.money(t.amount)}</dd>
          </div>
        ))}
        <dt>Total</dt>
        <dd>{fmt.money(r.total)}</dd>
        <dt className={styles.grand}>Paid ({r.method})</dt>
        <dd className={styles.grand}>{fmt.money(r.paid)}</dd>
        {r.balanceAfter !== null ? (
          <>
            <dt>Balance remaining</dt>
            <dd>{fmt.money(r.balanceAfter)}</dd>
          </>
        ) : null}
      </dl>

      <footer className={styles.foot}>
        <span>Received by {r.receivedBy}</span>
        <span>{r.imported ? 'Imported from payment history' : 'Thank you!'}</span>
      </footer>
      {r.note ? <p className="bodySm muted">Note: {r.note}</p> : null}
    </article>
  );
}
