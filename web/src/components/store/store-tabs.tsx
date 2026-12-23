import { NavLink } from 'react-router';

import tabs from '@/components/ui/tabs.module.css';

/** Sell / Products / Sales: separate pages, one section. */
export function StoreTabs() {
  const items = [
    { to: '/store', label: 'Sell', end: true },
    { to: '/store/products', label: 'Products', end: false },
    { to: '/store/sales', label: 'Sales', end: false },
  ];
  return (
    <nav aria-label="Store sections" className={tabs.tabs}>
      {items.map((i) => (
        <NavLink key={i.to} to={i.to} end={i.end} className={tabs.tab}>
          {i.label}
        </NavLink>
      ))}
    </nav>
  );
}
