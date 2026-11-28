import { signal } from '@angular/core';

const formatters = new Map<string, Intl.NumberFormat>();

export function formatMoney(amount: number, currency = 'INR') {
  const whole = Number.isInteger(Math.round(amount * 100) / 100);
  const key = `${currency}|${whole}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : undefined, {
      style: 'currency',
      currency,
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    });
    formatters.set(key, f);
  }
  return f.format(amount);
}

/** "4 min", "1 h 12 min" since the given ISO time. Pass `now` so it updates with a ticking signal. */
export function elapsed(fromIso: string | null, now = Date.now()) {
  if (!fromIso) return '';
  const mins = Math.max(0, Math.floor((now - new Date(fromIso).getTime()) / 60000));
  if (mins < 1) return '<1 min';
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins / 60)} h ${mins % 60} min`;
}

/** "07:00:00" → "7:00 am" */
export function formatTimeOfDay(t: string | null) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** A signal holding Date.now(), ticking every `ms` — for live timers on tickets and tables. */
export function nowSignal(ms = 30000) {
  const now = signal(Date.now());
  const id = setInterval(() => now.set(Date.now()), ms);
  return { now, stop: () => clearInterval(id) };
}
