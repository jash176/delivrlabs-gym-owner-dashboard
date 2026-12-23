import { SelectField } from '@/components/ui/inputs';
import { useMemberIndex } from '@/hooks/use-data';

/** Pick an existing member (e.g. "Referred by"). Native select: type a name to jump. */
export function MemberSelect({
  label,
  value,
  onChange,
  hint,
  excludeId,
}: {
  label: string;
  value: string;
  onChange: (id: string) => void;
  hint?: string;
  excludeId?: string;
}) {
  const index = useMemberIndex();
  const members = (index.data ?? []).filter((m) => m.id !== excludeId);
  return (
    <SelectField
      label={label}
      value={value}
      onChange={onChange}
      hint={hint}
      options={[
        { value: '', label: index.data ? 'No one' : 'Loading members…' },
        ...[...members].sort((a, b) => a.name.localeCompare(b.name)).map((m) => ({ value: m.id, label: `${m.name} · ${m.phone}` })),
      ]}
    />
  );
}
