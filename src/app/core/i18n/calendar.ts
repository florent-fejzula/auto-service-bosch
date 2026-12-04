import type { Lang } from '../models/models';

/**
 * Day and month names, spelled out rather than taken from Intl: browser
 * support for Albanian and Macedonian locale data is uneven, and a phone
 * showing "Thu" in the middle of an Albanian screen looks broken.
 *
 * Weekdays are Monday-first, matching the week strip on the schedule.
 */
const WEEKDAYS: Record<Lang, readonly string[]> = {
  sq: ['e hënë', 'e martë', 'e mërkurë', 'e enjte', 'e premte', 'e shtunë', 'e diel'],
  mk: ['понеделник', 'вторник', 'среда', 'четврток', 'петок', 'сабота', 'недела'],
  en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
};

const WEEKDAYS_SHORT: Record<Lang, readonly string[]> = {
  sq: ['Hën', 'Mar', 'Mër', 'Enj', 'Pre', 'Sht', 'Die'],
  mk: ['Пон', 'Вто', 'Сре', 'Чет', 'Пет', 'Саб', 'Нед'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
};

const MONTHS: Record<Lang, readonly string[]> = {
  sq: [
    'janar',
    'shkurt',
    'mars',
    'prill',
    'maj',
    'qershor',
    'korrik',
    'gusht',
    'shtator',
    'tetor',
    'nëntor',
    'dhjetor',
  ],
  mk: [
    'јануари',
    'февруари',
    'март',
    'април',
    'мај',
    'јуни',
    'јули',
    'август',
    'септември',
    'октомври',
    'ноември',
    'декември',
  ],
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
};

const mondayIndex = (date: Date) => (date.getDay() + 6) % 7;
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "Enj" / "Чет" / "Thu". */
export function weekdayShort(date: Date, lang: Lang): string {
  return WEEKDAYS_SHORT[lang][mondayIndex(date)];
}

/** "E enjte, 4 dhjetor 2026" / "Четврток, 4 декември 2026" / "Thursday, 4 December 2026". */
export function formatDayLong(date: Date, lang: Lang): string {
  const weekday = WEEKDAYS[lang][mondayIndex(date)];
  const month = MONTHS[lang][date.getMonth()];
  return capitalize(`${weekday}, ${date.getDate()} ${month} ${date.getFullYear()}`);
}

/** "Dhjetor 2026". */
export function formatMonthYear(date: Date, lang: Lang): string {
  return capitalize(`${MONTHS[lang][date.getMonth()]} ${date.getFullYear()}`);
}
