import type { Formatters } from '@/hooks/use-format';
import type { Receipt } from '@/hooks/use-data';

/** Public link to a receipt (members open it from WhatsApp): its unguessable token when it has one. */
export const receiptUrl = (r: { id: string; publicToken?: string }) => `${window.location.origin}/r/${r.publicToken ?? r.id}`;

/** Short WhatsApp message for a receipt. */
export function receiptMessage(r: Receipt, gymName: string, fmt: Formatters): string {
  const first = r.customerName.split(' ')[0];
  const term = r.lines.find((l) => l.kind === 'term' && l.period);
  const parts = [
    `Hi ${first}, thank you for your payment of ${fmt.money(r.paid)} (${r.method}).`,
    term?.period ? `${term.label}: ${fmt.date(term.period.startOn)} to ${fmt.date(term.period.endOn)}.` : '',
    r.balanceAfter ? `Balance remaining: ${fmt.money(r.balanceAfter)}.` : '',
    `Receipt ${r.number}: ${receiptUrl(r)}`,
    `– ${gymName}`,
  ];
  return parts.filter(Boolean).join('\n');
}

export const whatsappLink = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
