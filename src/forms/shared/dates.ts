const two = (number: number) => String(number).padStart(2, '0');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const toDay = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
export const toMinute = (date: Date) => `${toDay(date)} ${two(date.getHours())}:${two(date.getMinutes())}`;

export function toDate(text: string): Date {
  const [year, month, day, hour = 0, minute = 0] = text.split(/[- :]/).map(Number);
  return new Date(year, month - 1, day, hour, minute);
}

/** 05-Dec-2026 14:30, as InteLIS shows it. */
export function readable(text: string): string {
  const [day, time] = text.split(' ');
  const [year, month, date] = day.split('-');
  return `${date}-${MONTHS[Number(month) - 1]}-${year}${time ? ` ${time.slice(0, 5)}` : ''}`;
}

/** Reads the dates of the old app (05-Dec-2026 14:30:00) and of the server (2026-12-05 14:30:00). */
export function fromOldDate(text: string): string {
  const match = /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d:\d\d))?|^(\d\d)-([A-Z][a-z]{2})-(\d{4})(?: (\d\d:\d\d))?/.exec(text);
  if (!match) {
    return text;
  }
  const day = match[1]
    ? `${match[1]}-${match[2]}-${match[3]}`
    : `${match[7]}-${two(MONTHS.indexOf(match[6]) + 1)}-${match[5]}`;
  const time = match[4] ?? match[8];
  return time ? `${day} ${time}` : day;
}

/** Full years, or full months for a child under one year. */
export function age(birth: string, today: string): { years: number; months: number } {
  const [from, to] = [toDate(birth), toDate(today)];
  let months = (to.getFullYear() - from.getFullYear()) * 12 + to.getMonth() - from.getMonth();
  if (to.getDate() < from.getDate()) {
    months--;
  }
  return { years: Math.floor(months / 12), months };
}
