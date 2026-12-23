import { CircleCheck, MessageCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { useGym } from '@/app/config-context';
import { Button, ButtonAnchor } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { SegmentedControl, TextField } from '@/components/ui/inputs';
import { useRewardReferral, type ReferralItem, type RewardChoice } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';
import { addDaysISO } from '@/lib/dates';
import { whatsappLink } from '@/lib/receipt-text';

import styles from '@/components/payments/take-payment.module.css';

type Kind = RewardChoice['type'];

/** The owner decides each reward: free days, ₹ off, % off, or nothing. */
export function RewardDrawer({ referral, last, onClose }: { referral: ReferralItem | null; last: RewardChoice | null; onClose: () => void }) {
  return (
    <Drawer open={referral !== null} onClose={onClose} title="Reward referral">
      {referral ? <RewardForm key={referral.id} r={referral} last={last} onClose={onClose} /> : null}
    </Drawer>
  );
}

function RewardForm({ r, last, onClose }: { r: ReferralItem; last: RewardChoice | null; onClose: () => void }) {
  const fmt = useFormat();
  const gym = useGym();
  const reward = useRewardReferral();
  const [kind, setKind] = useState<Kind>(last?.type ?? 'days');
  const [days, setDays] = useState(String(last?.type === 'days' ? last.days : 30));
  const [amount, setAmount] = useState(String(last?.type === 'amount' ? last.amount : 500));
  const [percent, setPercent] = useState(String(last?.type === 'percent' ? last.percent : 10));
  const [note, setNote] = useState('');
  const [done, setDone] = useState<ReferralItem | null>(null);

  const choice: RewardChoice =
    kind === 'days' ? { type: 'days', days: Number(days) } : kind === 'amount' ? { type: 'amount', amount: Number(amount) } : kind === 'percent' ? { type: 'percent', percent: Number(percent) } : { type: 'none' };
  const error =
    kind === 'days' && !(Number(days) >= 1 && Number(days) <= 365)
      ? 'Enter 1 to 365 days'
      : kind === 'amount' && !(Number(amount) >= 1)
        ? 'Enter an amount'
        : kind === 'percent' && !(Number(percent) >= 1 && Number(percent) <= 100)
          ? 'Enter 1 to 100'
          : undefined;
  const running = (r.referrerDaysLeft ?? -1) >= 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (error || reward.isPending) return;
    reward.mutate({ referralId: r.id, choice, note }, { onSuccess: setDone });
  };

  if (done) {
    const msg =
      done.reward?.type === 'days'
        ? `Hi ${done.referrerFirstName}, thank you for referring ${done.referredName}! We’ve ${done.reward.appliedNow ? 'added' : 'saved'} ${done.reward.days} free days ${done.reward.appliedNow ? 'to your membership' : 'for your next renewal'}. – ${gym.name}`
        : done.reward?.type === 'amount'
          ? `Hi ${done.referrerFirstName}, thank you for referring ${done.referredName}! You get ${fmt.money(done.reward.amount)} off your next renewal. – ${gym.name}`
          : done.reward?.type === 'percent'
            ? `Hi ${done.referrerFirstName}, thank you for referring ${done.referredName}! You get ${done.reward.percent}% off your next renewal. – ${gym.name}`
            : null;
    return (
      <div className={styles.done} role="status">
        <span className={styles.doneIcon} aria-hidden>
          <CircleCheck size={22} />
        </span>
        <p className="title2">{done.status === 'declined' ? 'Closed without a reward' : `${done.referrerName} rewarded`}</p>
        {done.reward?.type === 'days' ? (
          <p className="bodySm muted">
            {done.reward.appliedNow ? `${done.reward.days} days added: membership now ends ${fmt.date(done.referrerEndOn!)}.` : `${done.reward.days} days saved for their next renewal.`}
          </p>
        ) : done.reward && done.reward.type !== 'none' ? (
          <p className="bodySm muted">Saved as a credit. It’s applied automatically when they next renew.</p>
        ) : null}
        <div className={styles.doneActions}>
          {msg && done.referrerPhone ? (
            <ButtonAnchor href={whatsappLink(done.referrerPhone, msg)} icon={MessageCircle}>
              Tell {done.referrerFirstName} on WhatsApp
            </ButtonAnchor>
          ) : null}
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <div className={styles.member}>
        <div>
          <p className="label">{r.referrerName}</p>
          <p className="labelSm muted" style={{ fontWeight: 500 }}>
            referred {r.referredMemberName ?? r.referredName}
          </p>
        </div>
      </div>
      <div className={styles.field}>
        <span className="label">Reward</span>
        <SegmentedControl<Kind>
          label="Reward type"
          block
          options={[
            { value: 'days', label: 'Free days' },
            { value: 'amount', label: '₹ off' },
            { value: 'percent', label: '% off' },
            { value: 'none', label: 'No reward' },
          ]}
          value={kind}
          onChange={setKind}
        />
      </div>
      {kind === 'days' ? (
        <>
          <div className={styles.field}>
            <span className="label">Quick pick</span>
            <SegmentedControl<string>
              label="Days quick pick"
              options={[
                { value: '15', label: '15' },
                { value: '30', label: '30' },
                { value: '60', label: '60' },
              ]}
              value={['15', '30', '60'].includes(days) ? days : ''}
              onChange={setDays}
            />
          </div>
          <TextField label="Days to add" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ''))} error={error} />
          <p className={styles.preview} role="status">
            {running && r.referrerEndOn
              ? `Added now: membership ends ${fmt.date(addDaysISO(r.referrerEndOn, Number(days) || 0))} instead of ${fmt.date(r.referrerEndOn)}.`
              : 'Their membership has ended, so the days are saved and added when they next renew.'}
          </p>
        </>
      ) : kind === 'amount' ? (
        <>
          <TextField label="Amount off next renewal (₹)" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} error={error} />
          <p className={styles.info}>Saved as a credit and applied when {r.referrerFirstName} next renews.</p>
        </>
      ) : kind === 'percent' ? (
        <>
          <TextField label="Percent off next renewal" inputMode="numeric" value={percent} onChange={(e) => setPercent(e.target.value.replace(/\D/g, ''))} error={error} />
          <p className={styles.info}>Saved as a credit and applied when {r.referrerFirstName} next renews.</p>
        </>
      ) : (
        <p className={styles.info}>The referral is closed with no reward. You can add a reason below.</p>
      )}
      <TextField label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
      {reward.isError ? (
        <p role="alert" className={styles.err}>
          {reward.error instanceof Error ? reward.error.message : 'Couldn’t save.'}
        </p>
      ) : null}
      <div className={styles.actions}>
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" disabled={!!error || reward.isPending}>
          {reward.isPending ? 'Saving…' : kind === 'none' ? 'Close referral' : 'Give reward'}
        </Button>
      </div>
    </form>
  );
}
