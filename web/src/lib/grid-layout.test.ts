import { describe, expect, it } from 'vitest';

import { layoutRows, type Span } from './grid-layout';

const items = (...spans: Span[]) => spans.map((span, i) => ({ id: i, span }));
const cols = (rows: ReturnType<typeof layoutRows>) => rows.map((r) => r.map((c) => c.cols));

describe('layoutRows', () => {
  it('pairs halves in two columns and stretches an orphan', () => {
    expect(cols(layoutRows(items('half', 'half', 'half'), 2))).toEqual([[6, 6], [12]]);
  });

  it('fills three columns at ≥1280px', () => {
    expect(cols(layoutRows(items('half', 'half', 'half', 'half'), 3))).toEqual([[4, 4, 4], [12]]);
  });

  it('wide takes two of three columns, or half of two', () => {
    expect(cols(layoutRows(items('wide', 'half', 'wide', 'half'), 3))).toEqual([[8, 4], [8, 4]]);
    expect(cols(layoutRows(items('wide', 'half', 'wide', 'half'), 2))).toEqual([[6, 6], [6, 6]]);
  });

  it('full always takes a whole row', () => {
    expect(cols(layoutRows(items('half', 'full', 'half'), 3))).toEqual([[12], [12], [12]]);
  });

  it('a short row of two in three columns splits evenly', () => {
    expect(cols(layoutRows(items('half', 'half'), 3))).toEqual([[6, 6]]);
  });
});
