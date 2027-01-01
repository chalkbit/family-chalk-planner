/*
===============================================================================
 Family Chalk Planner | Screens | Board | HaAlerts.tsx
===============================================================================
 Version:   1.6.0
 Author:    Joshua D. Miller, Claude
 Created:   2026-12-15
 Updated:   2026-12-15

 Purpose:
     The Home Assistant app's alerts (server/haalerts.ts) at the top of
     the Notes column, in chalk: "🚗 The garage is open · 12 min". They
     wait there, never over the board, and go when Home Assistant says
     it's over.

 Used by:
     web/src/board/Notes.tsx
===============================================================================
 CHANGELOG
===============================================================================
 Version   Date         Author    Description
 -------   ----------   -------   --------------------------------------------
 1.6.0    2026-12-15   joshua    New file.
                        claude
===============================================================================
*/

import { useEffect, useState } from 'react';
import { useLive } from '../lib/live.ts';

interface Alert {
  entity: string;
  text: string;
  since: number;
}

// how long: "just now", "12 min", "2 hr"
const ago = (ms: number) => {
  const m = Math.floor(ms / 60e3);
  return m < 1 ? 'just now' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr`;
};

export function HaAlerts() {
  const alerts = useLive<{ alerts: Alert[] }>('api/haalerts', ['haalerts']).data?.alerts || [];
  const [dismissed, setDismissed] = useState<Record<string, boolean>>({});
  const [now, setNow] = useState(Date.now());
  const visible = alerts.filter(a => !dismissed[`${a.entity}:${a.since}`]);
  useEffect(() => {
    if (!visible.length) return;
    const t = setInterval(() => setNow(Date.now()), 60e3);
    return () => clearInterval(t);
  }, [visible.length]);
  if (!visible.length) return null;
  return (
    <ul className="haalerts" id="haAlerts" aria-live="polite">
      {visible.map(a => {
        const key = `${a.entity}:${a.since}`;
        return (
          <li key={a.entity + a.text} className="chalk" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span translate="no" style={{ flex: 1 }}>
              {a.text}
            </span>{' '}
            <small>· {ago(now - a.since)}</small>
            <button
              type="button"
              aria-label={`Dismiss ${a.text}`}
              title="Dismiss"
              onClick={() => setDismissed(d => ({ ...d, [key]: true }))}
              style={{
                background: 'none',
                border: 'none',
                color: 'inherit',
                opacity: 0.75,
                cursor: 'pointer',
                fontSize: 'inherit',
                padding: '0 4px'
              }}
            >
              ✕
            </button>
          </li>
        );
      })}
    </ul>
  );
}
