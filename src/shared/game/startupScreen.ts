import { isImage } from '../assets.js';
import type { AssetRef } from '../model.js';
import type { Rule } from './schema.js';
import type { GameIssue } from './validation.js';

export const DEFAULT_STARTUP_IMAGE: AssetRef = 'library://01_brand/boot_splash/lunaria_boot_splash_v02.png';
export const STARTUP_MONTH_LENGTHS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const MAX_STARTUP_PERIODS = 366;
export const MAX_STARTUP_WEEKS = 53;
const monthFormat = new Intl.DateTimeFormat('fr', { month: 'long', timeZone: 'UTC' });
const shortMonthFormat = new Intl.DateTimeFormat('fr', { month: 'short', timeZone: 'UTC' });
export const STARTUP_MONTH_NAMES = STARTUP_MONTH_LENGTHS.map((_, index) =>
  monthFormat.format(new Date(Date.UTC(2000, index, 1))));
const SHORT_MONTH_NAMES = STARTUP_MONTH_LENGTHS.map((_, index) =>
  shortMonthFormat.format(new Date(Date.UTC(2000, index, 1))));

export interface StartupPeriod {
  start: string;
  end: string;
  image: AssetRef;
}

export interface StartupWeek {
  week: number;
  image: AssetRef;
}

export interface StartupScreen {
  image?: AssetRef;
  weeks?: StartupWeek[];
  periods: StartupPeriod[];
}

export interface StartupScreenDraft {
  image?: AssetRef;
  weeks?: Array<Omit<StartupWeek, 'image'> & { image?: AssetRef }>;
  periods: Array<Omit<StartupPeriod, 'image'> & { image?: AssetRef }>;
}

export type StartupScreenResolutionSource = 'period' | 'week' | 'default' | 'built_in';

export interface StartupScreenResolution {
  image: AssetRef;
  source: StartupScreenResolutionSource;
  week?: number;
  period?: Pick<StartupPeriod, 'start' | 'end'>;
}

const datePattern = '^[0-9]{2}-[0-9]{2}$';
const fullDatePattern = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/;
const imageRule: Rule = {
  type: 'string',
  maxLength: 1024,
  pattern: '^library://.+[.]([Pp][Nn][Gg]|[Jj][Pp][Ee]?[Gg]|[Ww][Ee][Bb][Pp])$',
};
const dateRule: Rule = { type: 'string', pattern: datePattern };
export const STARTUP_SCREEN_SCHEMA: Rule = {
  type: 'object',
  additionalProperties: false,
  required: ['periods'],
  properties: {
    image: imageRule,
    weeks: {
      type: 'array',
      maxItems: MAX_STARTUP_WEEKS,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['week', 'image'],
        properties: {
          week: { type: 'number', minimum: 1, maximum: MAX_STARTUP_WEEKS, multipleOf: 1 },
          image: imageRule,
        },
      },
    },
    periods: {
      type: 'array',
      maxItems: MAX_STARTUP_PERIODS,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['start', 'end', 'image'],
        properties: { start: dateRule, end: dateRule, image: imageRule },
      },
    },
  },
};

export function annualDate(month: number, day: number): string {
  return `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return STARTUP_MONTH_LENGTHS[month - 1] ?? 0;
}

/** Days since 1970-01-01 using pure civil calendar arithmetic (timezone-independent). */
function daysFromCivil(year: number, month: number, day: number): number {
  const adjustedYear = year - (month <= 2 ? 1 : 0);
  const era = Math.floor(adjustedYear / 400);
  const yoe = adjustedYear - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilFromDays(days: number): { year: number; month: number; day: number } {
  const shifted = days + 719468;
  const era = Math.floor(shifted / 146097);
  const doe = shifted - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const yearBase = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp + (mp < 10 ? 3 : -9);
  const year = yearBase + (month <= 2 ? 1 : 0);
  return { year, month, day };
}

function formatCivilDate({ year, month, day }: { year: number; month: number; day: number }): string {
  return `${String(year).padStart(4, '0')}-${annualDate(month, day)}`;
}

function parseFullDate(value: string): { year: number; month: number; day: number } | undefined {
  const match = fullDatePattern.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return undefined;
  return { year, month, day };
}

function isAnnualDate(value: string): boolean {
  if (!new RegExp(datePattern).test(value)) return false;
  const [month, day] = value.split('-').map(Number);
  return day >= 1 && day <= (STARTUP_MONTH_LENGTHS[month - 1] ?? 0);
}

/** ISO 8601 week-year and week number (1..53, Monday-based) for a YYYY-MM-DD calendar date. */
export function isoWeekInfo(date: string): { year: number; week: number } | undefined {
  const parsed = parseFullDate(date);
  if (!parsed) return undefined;
  const days = daysFromCivil(parsed.year, parsed.month, parsed.day);
  // 1970-01-01 was a Thursday (ISO weekday 4).
  const isoWeekday = (((days + 3) % 7) + 7) % 7 + 1;
  const thursday = days + (4 - isoWeekday);
  const { year: isoYear } = civilFromDays(thursday);
  const jan1 = daysFromCivil(isoYear, 1, 1);
  return { year: isoYear, week: Math.floor((thursday - jan1) / 7) + 1 };
}

/** ISO 8601 week number (1..53, Monday-based) for a YYYY-MM-DD calendar date. */
export function isoWeekNumber(date: string): number | undefined {
  return isoWeekInfo(date)?.week;
}

/** Number of ISO 8601 weeks in the given year (52 or 53). */
export function isoWeekCount(year: number): 52 | 53 {
  return isoWeekNumber(`${String(year).padStart(4, '0')}-12-28`) === 53 ? 53 : 52;
}

function isoWeekMondayDays(year: number, week: number): number | undefined {
  if (!Number.isInteger(week) || week < 1 || week > isoWeekCount(year)) return undefined;
  const jan4 = daysFromCivil(year, 1, 4);
  const jan4Weekday = (((jan4 + 3) % 7) + 7) % 7 + 1;
  return jan4 - (jan4Weekday - 1) + (week - 1) * 7;
}

/** Monday YYYY-MM-DD date of the given ISO week in the given year, if that year has that week. */
export function isoWeekMonday(year: number, week: number): string | undefined {
  const monday = isoWeekMondayDays(year, week);
  return monday === undefined ? undefined : formatCivilDate(civilFromDays(monday));
}

/** All 7 YYYY-MM-DD dates (Monday through Sunday) of the given ISO week in the given year. */
export function isoWeekDates(year: number, week: number): string[] {
  const monday = isoWeekMondayDays(year, week);
  if (monday === undefined) return [];
  return Array.from({ length: 7 }, (_, offset) => formatCivilDate(civilFromDays(monday + offset)));
}

/** Closest calendar year (starting from year) that contains the given ISO week number. */
export function nearestYearWithIsoWeek(year: number, week: number): number {
  if (week < 1 || week > MAX_STARTUP_WEEKS || week <= isoWeekCount(year)) return year;
  for (let offset = 1; offset <= 10; offset++) {
    if (isoWeekCount(year + offset) >= week) return year + offset;
    if (year - offset >= 1 && isoWeekCount(year - offset) >= week) return year - offset;
  }
  return year;
}

/** Compact French date range label (Monday to Sunday) for an ISO week in the given year. */
export function isoWeekDateRangeLabel(year: number, week: number): string | undefined {
  const mondayDays = isoWeekMondayDays(year, week);
  if (mondayDays === undefined) return undefined;
  const start = civilFromDays(mondayDays);
  const end = civilFromDays(mondayDays + 6);
  const formatDay = (day: number) => day === 1 ? '1er' : String(day);
  if (start.month === end.month) {
    return `${formatDay(start.day)} – ${formatDay(end.day)} ${SHORT_MONTH_NAMES[start.month - 1]}`;
  }
  return `${formatDay(start.day)} ${SHORT_MONTH_NAMES[start.month - 1]} – ${formatDay(end.day)} ${SHORT_MONTH_NAMES[end.month - 1]}`;
}

function annualDateLabel(value: string): string {
  const [month, day] = value.split('-').map(Number);
  return `${day === 1 ? '1er' : day} ${STARTUP_MONTH_NAMES[month - 1]}`;
}

export function startupPeriodLabel({ start, end }: Pick<StartupPeriod, 'start' | 'end'>): string {
  if (!isAnnualDate(start) || !isAnnualDate(end)) return 'Dates invalides';
  return start === end ? `Le ${annualDateLabel(start)}`
    : `Du ${annualDateLabel(start)} au ${annualDateLabel(end)}`;
}

export function startupWeekLabel(week: number): string {
  return `Semaine ${week}`;
}

function containsDate({ start, end }: Pick<StartupPeriod, 'start' | 'end'>, date: string): boolean {
  if (!isAnnualDate(start) || !isAnnualDate(end)) return false;
  if (start <= end) return date >= start && date <= end;
  return date >= start || date <= end;
}

/** Annual periods intersecting an ISO week in a given reference year and count of covered days (0..7). */
export function startupWeekPeriodCoverage(
  periods: StartupScreenDraft['periods'],
  year: number,
  week: number,
): { coveredDays: number; periods: StartupScreenDraft['periods'] } {
  const dates = isoWeekDates(year, week);
  if (!dates.length) return { coveredDays: 0, periods: [] };
  const overlapping = new Set<StartupScreenDraft['periods'][number]>();
  let coveredDays = 0;
  for (const fullDate of dates) {
    const monthDay = fullDate.slice(5);
    let matched = false;
    for (const period of periods) {
      if (containsDate(period, monthDay)) {
        overlapping.add(period);
        matched = true;
      }
    }
    if (matched) coveredDays++;
  }
  return { coveredDays, periods: [...overlapping] };
}

/** Resolve startup image and winning priority layer for a YYYY-MM-DD (or MM-DD) date. */
export function resolveStartupScreen(
  screen: StartupScreenDraft,
  date: string,
  isAvailable: (image: AssetRef) => boolean,
): StartupScreenResolution {
  const parsedFull = parseFullDate(date);
  const monthDay = parsedFull ? annualDate(parsedFull.month, parsedFull.day) : (isAnnualDate(date) ? date : undefined);
  const week = parsedFull ? isoWeekNumber(date) : undefined;
  const period = monthDay ? screen.periods.find(item => containsDate(item, monthDay)) : undefined;
  if (period?.image && isAvailable(period.image)) {
    return { image: period.image, source: 'period', week, period: { start: period.start, end: period.end } };
  }
  const weekly = week !== undefined ? screen.weeks?.find(item => item.week === week)?.image : undefined;
  if (weekly && isAvailable(weekly)) {
    return { image: weekly, source: 'week', week };
  }
  if (screen.image && isAvailable(screen.image)) {
    return { image: screen.image, source: 'default', week };
  }
  return { image: DEFAULT_STARTUP_IMAGE, source: 'built_in', week };
}

export function startupImageForDate(
  screen: StartupScreenDraft,
  date: string,
  isAvailable: (image: AssetRef) => boolean,
): AssetRef {
  return resolveStartupScreen(screen, date, isAvailable).image;
}

export function startupScreenIssues(screen: StartupScreenDraft | undefined): GameIssue[] {
  const issues: GameIssue[] = [];
  if (!screen) return issues;
  const add = (path: string, message: string) => {
    issues.push({ path: `startupScreen.${path}`, message, severity: 'error' });
  };
  if (screen.image && !isImage(screen.image))
    add('image', 'Choisis une image par défaut au format PNG, JPEG ou WebP.');
  if (screen.weeks !== undefined) {
    if (screen.weeks.length > MAX_STARTUP_WEEKS)
      add('weeks', 'Le calendrier hebdomadaire contient trop de semaines.');
    const seenWeeks = new Set<number>();
    for (const [index, entry] of screen.weeks.entries()) {
      const path = `weeks[${index}]`;
      if (!Number.isInteger(entry.week) || entry.week < 1 || entry.week > MAX_STARTUP_WEEKS) {
        add(path, 'Ce numéro de semaine est invalide (1 à 53 attendu).');
        continue;
      }
      if (seenWeeks.has(entry.week))
        add(path, `La semaine ${entry.week} est définie plusieurs fois.`);
      seenWeeks.add(entry.week);
      if (!entry.image || !isImage(entry.image))
        add(`${path}.image`, `Choisis une image PNG, JPEG ou WebP pour la semaine ${entry.week}.`);
    }
  }
  if (screen.periods.length > MAX_STARTUP_PERIODS)
    add('periods', 'Le calendrier contient trop de périodes.');
  const dated: StartupScreenDraft['periods'] = [];
  for (const [index, period] of screen.periods.entries()) {
    const path = `periods[${index}]`;
    if (!period.image || !isImage(period.image))
      add(`${path}.image`, `Choisis une image PNG, JPEG ou WebP pour cette période (${startupPeriodLabel(period)}).`);
    if (!isAnnualDate(period.start) || !isAnnualDate(period.end)) {
      add(path, 'Cette période contient une date invalide.');
      continue;
    }
    const overlap = dated.find(other =>
      containsDate(other, period.start) || containsDate(period, other.start));
    if (overlap) add(path, `Les périodes « ${startupPeriodLabel(overlap)} » et « ${startupPeriodLabel(period)} » se chevauchent.`);
    dated.push(period);
  }
  return issues;
}
