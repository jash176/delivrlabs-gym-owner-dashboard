import { CornerDownLeft, Lock, Search } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';

import { NAV_ITEMS, SETTINGS_ITEM } from '@/features/nav';
import { useAuth } from '@/app/auth-context';
import { useFeatureAccess } from '@/features/use-feature';
import { useMemberIndex } from '@/hooks/use-data';

import { Avatar } from './avatar';
import styles from './command-palette.module.css';
import { StatusPill } from './pill';

type Option = { id: string; group: 'Members' | 'Go to'; title: string; meta?: string; to: string; lead: ReactNode; trail?: ReactNode };

/**
 * ⌘K palette: jump to a member or a page. Combobox + listbox pattern —
 * focus stays in the input, arrows move the active option, Enter opens it.
 */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-label="Search members and pages"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}>
      {open ? <PaletteBody onClose={onClose} /> : null}
    </dialog>
  );
}

function PaletteBody({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const navigate = useNavigate();
  const access = useFeatureAccess();
  const members = useMemberIndex();
  const isOwner = useAuth().role !== 'front_desk';
  const listId = useId();

  const options = useMemo<Option[]>(() => {
    const q = query.trim().toLowerCase();
    const pages = [...NAV_ITEMS, ...(isOwner ? [SETTINGS_ITEM] : [])]
      .filter((n) => !access(n.feature).hidden)
      .filter((n) => !q || n.label.toLowerCase().includes(q))
      .map<Option>((n) => ({
        id: `page:${n.to}`,
        group: 'Go to',
        title: n.label,
        to: n.to,
        lead: (
          <span className={styles.optIcon}>
            <n.icon size={15} aria-hidden />
          </span>
        ),
        trail: access(n.feature).locked ? (
          <span className="labelSm muted" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
            <Lock size={12} aria-hidden /> Pro
          </span>
        ) : undefined,
      }));
    const digits = q.replace(/\D/g, '');
    const people = (members.data ?? [])
      .filter((m) => !q || m.name.toLowerCase().includes(q) || (digits.length >= 3 && m.phone.replace(/\D/g, '').includes(digits)))
      .slice(0, q ? 8 : 5)
      .map<Option>((m) => ({
        id: `member:${m.id}`,
        group: 'Members',
        title: m.name,
        meta: `${m.planName} · ${m.phone}`,
        to: `/members/${m.id}`,
        lead: <Avatar name={m.name} size="sm" />,
        trail: <StatusPill status={m.status} />,
      }));
    return q ? [...people, ...pages] : [...pages.slice(0, 4), ...people];
  }, [query, members.data, access, isOwner]);

  const safeActive = Math.min(active, Math.max(0, options.length - 1));
  const go = (o: Option | undefined) => {
    if (!o) return;
    onClose();
    navigate(o.to);
  };

  let lastGroup: string | null = null;
  return (
    <>
      <div className={styles.inputRow}>
        <Search size={18} aria-hidden />
        <input
          autoFocus
          className={styles.input}
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={options[safeActive] ? `${listId}-${safeActive}` : undefined}
          aria-label="Search members and pages"
          placeholder="Search members by name or phone, or jump to a page…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((safeActive + 1) % Math.max(1, options.length));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((safeActive - 1 + options.length) % Math.max(1, options.length));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              go(options[safeActive]);
            }
          }}
        />
      </div>
      <div className={styles.list}>
        {options.length === 0 ? (
          <div className={styles.empty}>
            <p className="label">No matches for “{query}”</p>
            <p className="bodySm muted">Try a first name, last name or the last digits of a phone number.</p>
          </div>
        ) : (
          <ul role="listbox" id={listId} aria-label="Results">
            {options.map((o, i) => {
              const header = o.group !== lastGroup ? o.group : null;
              lastGroup = o.group;
              return (
                <li key={o.id} role="presentation">
                  {header ? (
                    <div className={`eyebrow ${styles.group}`} role="presentation">
                      {header}
                    </div>
                  ) : null}
                  <div
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === safeActive}
                    className={styles.option}
                    onMouseMove={() => i !== safeActive && setActive(i)}
                    onClick={() => go(o)}>
                    {o.lead}
                    <span className={styles.optText}>
                      <span className={styles.optTitle}>{o.title}</span>
                      {o.meta ? <span className="labelSm muted" style={{ fontWeight: 500 }}>{o.meta}</span> : null}
                    </span>
                    {o.trail}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className={styles.foot} aria-hidden>
        <span>
          <kbd className={styles.kbd}>↑</kbd>
          <kbd className={styles.kbd}>↓</kbd> navigate
        </span>
        <span>
          <kbd className={styles.kbd}>
            <CornerDownLeft size={10} />
          </kbd>
          open
        </span>
        <span>
          <kbd className={styles.kbd}>esc</kbd> close
        </span>
      </div>
    </>
  );
}
