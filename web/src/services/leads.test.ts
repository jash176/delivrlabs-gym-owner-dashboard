import { describe, expect, it } from 'vitest';

import { setSlowNetwork } from '@shared/services/network';

import { getAdminDashboard } from './admin-service';
import { getLeadStats, submitLead } from './lead-form-service';
import { createInquiry, getInquiries, getInquiry, markInquiryRead, setInquiryStatus } from './leads-service';
import { listMemberTable } from './members-service';

setSlowNetwork(false);
const gym = 'zen-flow';

describe('lead form → inquiries', () => {
  it('a submission becomes a new, unread inquiry with its answers and channel', async () => {
    const before = await getAdminDashboard(gym);
    const { id } = await submitLead(gym, { name: 'Lead Person', phone: '+91 91234 56780', channel: 'instagram', refCode: null, values: { interest: 'Yoga', message: 'Evenings only' } });
    const { item } = await getInquiry(gym, `lf-${id}`);
    expect(item).toMatchObject({ status: 'new', fromForm: true, channel: 'instagram', unread: true, interest: 'Yoga', source: 'Instagram' });
    expect(item?.details.message).toBe('Evenings only');
    expect(item?.duplicateOf).toBeNull();
    const after = await getAdminDashboard(gym);
    expect(after.inquiries.open).toBe(before.inquiries.open + 1);
    expect(after.pipeline.new).toBe(before.pipeline.new + 1);
    expect((await getLeadStats(gym)).submissions).toBe(1);
    await markInquiryRead(gym, `lf-${id}`);
    expect((await getInquiry(gym, `lf-${id}`)).item?.unread).toBe(false);
  });

  it('flags a submission whose phone belongs to a member', async () => {
    const m = (await listMemberTable(gym))[0];
    const { id } = await submitLead(gym, { name: m.name, phone: m.phone, channel: null, refCode: null, values: {} });
    const { item } = await getInquiry(gym, `lf-${id}`);
    expect(item?.duplicateOf).toMatchObject({ kind: 'member', id: m.id });
  });

  it('manual inquiries and status changes are saved', async () => {
    const before = (await getInquiries(gym)).rows.length;
    const { id } = await createInquiry(gym, { name: 'Walk In', phone: '+91 98888 77777', source: 'Walk-in', interest: 'Strength', followUpOn: '2099-01-01' });
    expect((await getInquiries(gym)).rows).toHaveLength(before + 1);
    await setInquiryStatus(gym, { id, status: 'lost' });
    expect((await getInquiry(gym, id)).item?.status).toBe('lost');
    await expect(setInquiryStatus(gym, { id: 'nope', status: 'lost' })).rejects.toThrow();
  });
});
