import { useEffect, useLayoutEffect, useRef } from 'react';

import { useReducedMotion } from '@/hooks/use-media-query';

/**
 * Renders `format(value)` and animates the digits up from zero on mount/change.
 * The animated node is aria-hidden; screen readers get the final value at once.
 * Disabled under prefers-reduced-motion.
 */
export function CountUp({ value, format, duration = 700 }: { value: number; format: (n: number) => string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const formatRef = useRef(format);
  useEffect(() => {
    formatRef.current = format;
  });

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || reduced || value === 0) return;
    node.textContent = formatRef.current(0);
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      node.textContent = formatRef.current(Math.round(value * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      node.textContent = formatRef.current(value);
    };
  }, [value, duration, reduced]);

  const final = format(value);
  return (
    <>
      <span ref={ref} aria-hidden>
        {final}
      </span>
      <span className="srOnly">{final}</span>
    </>
  );
}
