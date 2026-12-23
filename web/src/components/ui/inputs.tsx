import { Search, X } from 'lucide-react';
import { useId, useRef, type InputHTMLAttributes, type ReactNode } from 'react';

import styles from './inputs.module.css';

export function TextField({
  label,
  hint,
  error,
  className,
  ...rest
}: { label: string; hint?: ReactNode; error?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className={[styles.field, className].filter(Boolean).join(' ')}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        className={styles.input}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? hintId : undefined}
        {...rest}
      />
      {error ? (
        <p id={hintId} className={styles.error}>
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Search input with a visible-to-AT label, clear button and optional shortcut hint. */
export function SearchField({
  label,
  value,
  onChange,
  placeholder,
  shortcut,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  shortcut?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={[styles.control, className].filter(Boolean).join(' ')} role="search">
      <label htmlFor={id} className="srOnly">
        {label}
      </label>
      <Search size={16} className={styles.leadIcon} aria-hidden />
      <input
        id={id}
        type="search"
        className={`${styles.input} ${styles.withIcon}`}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            e.stopPropagation();
            onChange('');
          }
        }}
      />
      <span className={styles.trail}>
        {value ? (
          <button type="button" className={styles.clear} aria-label="Clear search" onClick={() => onChange('')}>
            <X size={14} aria-hidden />
          </button>
        ) : shortcut ? (
          <kbd className={styles.kbd}>{shortcut}</kbd>
        ) : null}
      </span>
    </div>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
  description,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  description?: string;
}) {
  return (
    <label className={styles.check}>
      <input type="checkbox" className={styles.checkInput} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span style={{ fontWeight: 600 }}>{label}</span>
        {description ? <span className="labelSm muted" style={{ display: 'block', fontWeight: 500 }}>{description}</span> : null}
      </span>
    </label>
  );
}

export type SegmentOption<T extends string> = { value: T; label: string };

/** Single-choice radio group styled as a segmented control. Arrow keys move the selection. */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  size = 'md',
  block,
}: {
  label: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
  block?: boolean;
}) {
  const groupRef = useRef<HTMLDivElement>(null);
  const move = (dir: 1 | -1) => {
    const i = options.findIndex((o) => o.value === value);
    const next = (i + dir + options.length) % options.length;
    onChange(options[next].value);
    groupRef.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  };
  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={label}
      className={[styles.segmented, block && styles.segmentedBlock].filter(Boolean).join(' ')}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
          e.preventDefault();
          move(1);
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
          e.preventDefault();
          move(-1);
        }
      }}>
      {options.map((o, i) => {
        const checked = o.value === value;
        // Keep the group reachable by Tab even when nothing is selected.
        const focusable = checked || (i === 0 && !options.some((x) => x.value === value));
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={focusable ? 0 : -1}
            className={[styles.segment, size === 'sm' && styles.segmentSm].filter(Boolean).join(' ')}
            onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export type ChipOption<T extends string> = { value: T; label: string; count?: number };

/** Status filter chips with counts. One active at a time (toggle buttons). */
export function FilterChips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly ChipOption<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className={styles.chips}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} className={styles.chip} onClick={() => onChange(o.value)}>
          {o.label}
          {o.count !== undefined ? <span className={styles.chipCount}>{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  options,
  hint,
  error,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: readonly { value: string; label: string }[];
  hint?: ReactNode;
  error?: string;
  className?: string;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className={[styles.field, className].filter(Boolean).join(' ')}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <select
        id={id}
        className={`${styles.input} ${styles.select}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? hintId : undefined}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error ? (
        <p id={hintId} className={styles.error}>
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextArea({
  label,
  hint,
  error,
  className,
  ...rest
}: { label: string; hint?: ReactNode; error?: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className={[styles.field, className].filter(Boolean).join(' ')}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <textarea
        id={id}
        className={`${styles.input} ${styles.textarea}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? hintId : undefined}
        rows={3}
        {...rest}
      />
      {error ? (
        <p id={hintId} className={styles.error}>
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
