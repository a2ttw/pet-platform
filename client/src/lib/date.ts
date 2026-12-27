/** Дата без времени (YYYY-MM-DD) трактуется как локальная, чтобы не сдвигаться на сутки в UTC-. */
export function parseRuDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)));
  }
  return new Date(value);
}

export function formatRuDate(
  value: string | null | undefined,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'long' },
  fallback = '—',
): string {
  return value ? new Intl.DateTimeFormat('ru-RU', options).format(parseRuDate(value)) : fallback;
}
