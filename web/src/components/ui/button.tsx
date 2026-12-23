import type { LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';

import styles from './button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'brand' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

type Common = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconRight?: LucideIcon;
  block?: boolean;
  children?: ReactNode;
};

const iconSize = { sm: 14, md: 16, lg: 18 } as const;

function cls({ variant = 'secondary', size = 'md', block }: Common, extra?: string) {
  return [styles.button, styles[variant], size !== 'md' && styles[size], block && styles.block, extra].filter(Boolean).join(' ');
}

function Inner({ icon: Icon, iconRight: IconRight, size = 'md', children }: Common) {
  return (
    <>
      {Icon ? <Icon size={iconSize[size]} aria-hidden strokeWidth={2.2} /> : null}
      {children}
      {IconRight ? <IconRight size={iconSize[size]} aria-hidden strokeWidth={2.2} /> : null}
    </>
  );
}

export function Button({
  variant,
  size,
  icon,
  iconRight,
  block,
  children,
  className,
  type = 'button',
  ...rest
}: Common & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={cls({ variant, size, block }, className)} {...rest}>
      <Inner icon={icon} iconRight={iconRight} size={size}>
        {children}
      </Inner>
    </button>
  );
}

/** A link that looks like a button (navigation, not an action). */
export function ButtonLink({ variant, size, icon, iconRight, block, children, className, ...rest }: Common & LinkProps) {
  return (
    <Link className={cls({ variant, size, block }, className)} {...rest}>
      <Inner icon={icon} iconRight={iconRight} size={size}>
        {children}
      </Inner>
    </Link>
  );
}

/** Icon-only button. `label` is required: it becomes the accessible name and tooltip. */
export function IconButton({
  icon: Icon,
  label,
  variant = 'ghost',
  size = 'md',
  className,
  badge,
  ...rest
}: { icon: LucideIcon; label: string; variant?: ButtonVariant; size?: ButtonSize; badge?: ReactNode } & Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children'
>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cls({ variant, size }, [styles.iconButton, className].filter(Boolean).join(' '))}
      {...rest}>
      <Icon size={iconSize[size] + 2} aria-hidden strokeWidth={2} />
      {badge}
    </button>
  );
}

/** External link (tel:, https://wa.me/…) styled as a button. Opens off-app links in a new tab. */
export function ButtonAnchor({
  variant,
  size,
  icon,
  iconRight,
  block,
  children,
  className,
  href,
  ...rest
}: Common & React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const external = href.startsWith('http');
  return (
    <a
      href={href}
      className={cls({ variant, size, block }, className)}
      {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}
      {...rest}>
      <Inner icon={icon} iconRight={iconRight} size={size}>
        {children}
      </Inner>
    </a>
  );
}
