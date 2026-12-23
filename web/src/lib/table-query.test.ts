import { describe, expect, it } from 'vitest';

import { applyTableQuery, parseTableQuery } from './table-query';

const rows = Array.from({ length: 60 }, (_, i) => ({ id: i, name: `Member ${String(i).padStart(2, '0')}`, active: i % 3 !== 0 }));
const opts = {
  filters: { all: () => true, active: (r: (typeof rows)[number]) => r.active },
  searchText: (r: (typeof rows)[number]) => r.name,
  sorters: { name: (a: (typeof rows)[number], b: (typeof rows)[number]) => a.name.localeCompare(b.name) },
};

describe('table query', () => {
  it('parses defaults and clamps bad pages', () => {
    const q = parseTableQuery(new URLSearchParams('page=-3&dir=sideways'), { sort: 'name' });
    expect(q).toEqual({ sort: 'name', dir: 'asc', filter: 'all', q: '', page: 1 });
  });

  it('filters, counts, sorts and paginates at 25', () => {
    const r = applyTableQuery(rows, parseTableQuery(new URLSearchParams('filter=active&sort=name&dir=desc&page=2')), opts);
    expect(r.counts).toEqual({ all: 60, active: 40 });
    expect(r.total).toBe(40);
    expect(r.pages).toBe(2);
    expect(r.pageRows).toHaveLength(15);
    expect(r.pageRows[0].name > r.pageRows[1].name).toBe(true);
  });

  it('search narrows counts too and clamps the page', () => {
    const r = applyTableQuery(rows, parseTableQuery(new URLSearchParams('q=member 1&page=9')), opts);
    expect(r.total).toBe(10);
    expect(r.page).toBe(1);
  });
});
