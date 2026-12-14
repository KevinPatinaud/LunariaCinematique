import { isImage } from '../assets.js';
import type { AssetRef } from '../model.js';
import type { Rule } from './schema.js';
import type { GameIssue } from './validation.js';

export const DEFAULT_STARTUP_IMAGE: AssetRef = 'library://01_brand/boot_splash/lunaria_boot_splash_v02.png';
export const STARTUP_MONTH_LENGTHS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const MAX_STARTUP_PERIODS = 366;
export const MAX_STARTUP_WEEKS = 53;
export const STARTUP_SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export const STARTUP_SEASON_EDGES = ['start', 'end'] as const;

export type StartupSeason = typeof STARTUP_SEASONS[number];
export type StartupSeasonBoundEdge = typeof STARTUP_SEASON_EDGES[number];

export interface StartupSeasonBound {
  kind: 'season';
  season: StartupSeason;
  bound: StartupSeasonBoundEdge;
}

/** Annual period endpoint ("MM-DD" or dynamic calendar bound) or unique ISO date ("YYYY-MM-DD"). */
export type StartupPeriodBound = string | StartupSeasonBound;

export const STARTUP_SEASON_LABELS: Record<StartupSeason, string> = {
  spring: 'Printemps',
  summer: 'Été',
  autumn: 'Automne',
  winter: 'Hiver',
};

export const STARTUP_SEASON_EDGE_LABELS: Record<StartupSeasonBoundEdge, string> = {
  start: 'Premier jour',
  end: 'Dernier jour',
};

const SEASON_GENITIVE: Record<StartupSeason, string> = {
  spring: 'du printemps',
  summer: 'de l’été',
  autumn: 'de l’automne',
  winter: 'de l’hiver',
};

const NEXT_SEASON: Record<StartupSeason, StartupSeason> = {
  spring: 'summer',
  summer: 'autumn',
  autumn: 'winter',
  winter: 'spring',
};

const monthFormat = new Intl.DateTimeFormat('fr', { month: 'long', timeZone: 'UTC' });
const shortMonthFormat = new Intl.DateTimeFormat('fr', { month: 'short', timeZone: 'UTC' });
export const STARTUP_MONTH_NAMES = STARTUP_MONTH_LENGTHS.map((_, index) =>
  monthFormat.format(new Date(Date.UTC(2000, index, 1))));
const SHORT_MONTH_NAMES = STARTUP_MONTH_LENGTHS.map((_, index) =>
  shortMonthFormat.format(new Date(Date.UTC(2000, index, 1))));

export interface StartupPeriod {
  start: StartupPeriodBound;
  end: StartupPeriodBound;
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
  periodIndex?: number;
}

export interface StartupPeriodOverlapInfo {
  coveredBy: Array<{ index: number; days: number }>;
  overrides: Array<{ index: number; days: number }>;
  totalDays: number;
  visibleDays: number;
}

const datePattern = '^(?:[0-9]{4}-)?[0-9]{2}-[0-9]{2}$';
const annualDatePattern = /^[0-9]{2}-[0-9]{2}$/;
const fullDatePattern = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/;
const imageRule: Rule = {
  type: 'string',
  maxLength: 1024,
  pattern: '^library://.+[.]([Pp][Nn][Gg]|[Jj][Pp][Ee]?[Gg]|[Ww][Ee][Bb][Pp])$',
};
const periodBoundRule: Rule = {
  type: ['string', 'object'],
  pattern: datePattern,
  additionalProperties: false,
  required: ['kind', 'season', 'bound'],
  properties: {
    kind: { type: 'string', enum: ['season'] },
    season: { type: 'string', enum: [...STARTUP_SEASONS] },
    bound: { type: 'string', enum: [...STARTUP_SEASON_EDGES] },
  },
};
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
        properties: { start: periodBoundRule, end: periodBoundRule, image: imageRule },
      },
    },
  },
};

// Jean Meeus, Astronomical Algorithms (2nd ed.), Chapter 27 (Tables 27.B & 27.C)
// for Northern Hemisphere astronomical equinoxes and solstices (years 1000..3000).
const SEASON_JDE0_COEFFS: Record<StartupSeason, readonly [number, number, number, number, number]> = {
  spring: [2451623.80984, 365242.37404, 0.05169, -0.00411, -0.00057],
  summer: [2451716.56767, 365241.62603, 0.00325, 0.00888, -0.00030],
  autumn: [2451810.21715, 365242.01767, -0.11575, 0.00337, 0.00078],
  winter: [2451900.05952, 365242.74049, -0.06223, -0.00823, 0.00032],
};

const SEASON_PERIODIC_TERMS: ReadonlyArray<readonly [number, number, number]> = [
  [485, 324.96, 1934.136], [203, 337.23, 32964.467], [199, 342.08, 20.186],
  [182, 27.85, 445267.112], [156, 73.14, 45036.886], [136, 171.52, 22518.443],
  [77, 222.54, 65928.934], [74, 296.72, 3034.906], [70, 243.58, 9037.513],
  [58, 119.81, 33718.147], [52, 297.17, 150.678], [50, 21.02, 2281.226],
  [45, 247.54, 29929.562], [44, 325.15, 31555.956], [29, 60.93, 4443.417],
  [18, 155.12, 67555.328], [17, 288.79, 4562.452], [16, 198.04, 62894.029],
  [14, 199.76, 31436.921], [12, 95.39, 14577.848], [12, 287.11, 31931.756],
  [12, 320.81, 34777.259], [9, 227.73, 1222.114], [8, 15.45, 16859.074],
];

const DEG_TO_RAD = Math.PI / 180;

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
  if (!annualDatePattern.test(value)) return false;
  const [month, day] = value.split('-').map(Number);
  return day >= 1 && day <= (STARTUP_MONTH_LENGTHS[month - 1] ?? 0);
}

export function isFullDate(value: unknown): value is string {
  return typeof value === 'string' && parseFullDate(value) !== undefined;
}

export function isSeasonBound(value: unknown): value is StartupSeasonBound {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  const keys = Object.keys(candidate);
  return keys.length === 3
    && candidate.kind === 'season'
    && typeof candidate.season === 'string'
    && (STARTUP_SEASONS as readonly string[]).includes(candidate.season)
    && typeof candidate.bound === 'string'
    && (STARTUP_SEASON_EDGES as readonly string[]).includes(candidate.bound);
}

function isAnnualPeriodBound(value: unknown): value is StartupPeriodBound {
  if (typeof value === 'string') return isAnnualDate(value);
  return isSeasonBound(value);
}

export function isPeriodBound(value: unknown): value is StartupPeriodBound {
  return isAnnualPeriodBound(value) || isFullDate(value);
}

export function isUniqueStartupPeriod({ start, end }: Pick<StartupPeriod, 'start' | 'end'>): boolean {
  return isFullDate(start) && isFullDate(end);
}

export function isValidStartupPeriodBounds(start: unknown, end: unknown): boolean {
  if (isFullDate(start) && isFullDate(end)) return start <= end;
  return isAnnualPeriodBound(start) && isAnnualPeriodBound(end);
}

export function uniquePeriodYearsLabel({ start, end }: Pick<StartupPeriod, 'start' | 'end'>): string | undefined {
  if (!isFullDate(start) || !isFullDate(end)) return undefined;
  const startYear = start.slice(0, 4);
  const endYear = end.slice(0, 4);
  return startYear === endYear ? startYear : `${startYear}–${endYear}`;
}

export function periodBoundsEqual(a: StartupPeriodBound, b: StartupPeriodBound): boolean {
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  return a.kind === b.kind && a.season === b.season && a.bound === b.bound;
}

export function clonePeriodBound(bound: StartupPeriodBound): StartupPeriodBound {
  return typeof bound === 'string' ? bound : { kind: bound.kind, season: bound.season, bound: bound.bound };
}

/** Approximate Delta-T (TT - UT) in seconds (Espenak & Meeus polynomials). */
function deltaTSeconds(year: number): number {
  if (year >= 2005 && year <= 2050) {
    const t = year - 2000;
    return 62.92 + 0.32217 * t + 0.005589 * t * t;
  }
  if (year >= 1986 && year < 2005) {
    const t = year - 2000;
    return 63.86 + 0.3345 * t - 0.060374 * t * t + 0.0017275 * t ** 3 + 0.000651814 * t ** 4 + 0.00002373599 * t ** 5;
  }
  if (year > 2050 && year <= 2150) {
    const u = (year - 1820) / 100;
    return -20 + 32 * u * u - 0.5628 * (2150 - year);
  }
  const u = (year - 1820) / 100;
  return -20 + 32 * u * u;
}

/** Julian Day (UTC) of the astronomical equinox or solstice starting the given season in year. */
function seasonStartJdUtc(year: number, season: StartupSeason): number {
  const y = (year - 2000) / 1000;
  const y2 = y * y;
  const y3 = y2 * y;
  const y4 = y3 * y;
  const [c0, c1, c2, c3, c4] = SEASON_JDE0_COEFFS[season];
  const jde0 = c0 + c1 * y + c2 * y2 + c3 * y3 + c4 * y4;
  const t = (jde0 - 2451545.0) / 36525.0;
  const w = 35999.373 * t - 2.47;
  const deltaLambda = 1 + 0.0334 * Math.cos(w * DEG_TO_RAD) + 0.0007 * Math.cos(2 * w * DEG_TO_RAD);
  let periodic = 0;
  for (const [a, b, c] of SEASON_PERIODIC_TERMS) {
    periodic += a * Math.cos((b + c * t) * DEG_TO_RAD);
  }
  const jde = jde0 + (0.00001 * periodic) / deltaLambda;
  return jde - deltaTSeconds(year) / 86400;
}

/** Civil day number (days since 1970-01-01) of a season start in the requested (or local) timezone. */
function seasonStartDays(year: number, season: StartupSeason, tzOffsetMinutes?: number): number {
  const utcDays = seasonStartJdUtc(year, season) - 2440587.5;
  if (tzOffsetMinutes !== undefined) {
    return Math.floor(utcDays + tzOffsetMinutes / 1440);
  }
  const local = new Date(Math.round(utcDays * 86_400_000));
  return daysFromCivil(local.getFullYear(), local.getMonth() + 1, local.getDate());
}

/** Civil day number of a season's start or end (day before the next season starts) occurring in calendar year. */
function seasonBoundDays(
  year: number,
  season: StartupSeason,
  bound: StartupSeasonBoundEdge,
  tzOffsetMinutes?: number,
): number {
  if (bound === 'start') return seasonStartDays(year, season, tzOffsetMinutes);
  return seasonStartDays(year, NEXT_SEASON[season], tzOffsetMinutes) - 1;
}

/** YYYY-MM-DD local calendar date for a season's start or end in the given year. */
export function seasonBoundDate(
  year: number,
  season: StartupSeason,
  bound: StartupSeasonBoundEdge,
  tzOffsetMinutes?: number,
): string {
  return formatCivilDate(civilFromDays(seasonBoundDays(year, season, bound, tzOffsetMinutes)));
}

/** Resolve any period bound to an "MM-DD" month-day string in the given year. */
export function resolvePeriodBoundMonthDay(
  bound: StartupPeriodBound,
  year: number,
  tzOffsetMinutes?: number,
): string | undefined {
  if (typeof bound === 'string') {
    if (isAnnualDate(bound)) return bound;
    const parsed = parseFullDate(bound);
    return parsed ? annualDate(parsed.month, parsed.day) : undefined;
  }
  if (!isSeasonBound(bound) || !Number.isInteger(year) || year < 1) return undefined;
  const civil = civilFromDays(seasonBoundDays(year, bound.season, bound.bound, tzOffsetMinutes));
  return annualDate(civil.month, civil.day);
}

/** Convert an annual or full bound to a concrete valid YYYY-MM-DD date in the given year. */
export function periodBoundToFullDate(
  bound: StartupPeriodBound,
  year: number,
  tzOffsetMinutes?: number,
): string {
  if (isFullDate(bound)) return bound;
  const monthDay = resolvePeriodBoundMonthDay(bound, year, tzOffsetMinutes) ?? '01-01';
  const [month, rawDay] = monthDay.split('-').map(Number);
  const clampedDay = Math.min(rawDay, daysInMonth(year, month));
  return formatCivilDate({ year, month, day: clampedDay });
}

/** Convert an annual period into a one-off YYYY-MM-DD period anchored in the given year. */
export function periodToUniqueBounds(
  { start, end }: Pick<StartupPeriod, 'start' | 'end'>,
  year: number,
  tzOffsetMinutes?: number,
): { start: string; end: string } {
  if (isFullDate(start) && isFullDate(end)) {
    return start <= end ? { start, end } : { start, end: start };
  }
  const fullStart = periodBoundToFullDate(start, year, tzOffsetMinutes);
  let fullEnd = periodBoundToFullDate(end, year, tzOffsetMinutes);
  if (fullEnd < fullStart) {
    fullEnd = periodBoundToFullDate(end, year + 1, tzOffsetMinutes);
  }
  return { start: fullStart, end: fullEnd };
}

/** Convert a one-off YYYY-MM-DD period back into recurring annual MM-DD bounds. */
export function periodToAnnualBounds(
  { start, end }: Pick<StartupPeriod, 'start' | 'end'>,
): { start: StartupPeriodBound; end: StartupPeriodBound } {
  return {
    start: isFullDate(start) ? start.slice(5) : clonePeriodBound(start),
    end: isFullDate(end) ? end.slice(5) : clonePeriodBound(end),
  };
}

/** Astronomical season containing a YYYY-MM-DD date in the requested (or local) timezone. */
export function seasonForDate(date: string, tzOffsetMinutes?: number): StartupSeason {
  const parsed = parseFullDate(date);
  if (!parsed) return 'spring';
  const day = daysFromCivil(parsed.year, parsed.month, parsed.day);
  if (day >= seasonStartDays(parsed.year, 'winter', tzOffsetMinutes)) return 'winter';
  if (day >= seasonStartDays(parsed.year, 'autumn', tzOffsetMinutes)) return 'autumn';
  if (day >= seasonStartDays(parsed.year, 'summer', tzOffsetMinutes)) return 'summer';
  if (day >= seasonStartDays(parsed.year, 'spring', tzOffsetMinutes)) return 'spring';
  return 'winter';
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

function fullDateLabel(value: string): string {
  const parsed = parseFullDate(value);
  if (!parsed) return value;
  return `${parsed.day === 1 ? '1er' : parsed.day} ${STARTUP_MONTH_NAMES[parsed.month - 1]} ${parsed.year}`;
}

function periodBoundPhrase(bound: StartupPeriodBound): string {
  if (typeof bound === 'string') {
    return isFullDate(bound) ? fullDateLabel(bound) : annualDateLabel(bound);
  }
  const edge = bound.bound === 'start' ? 'premier jour' : 'dernier jour';
  return `${edge} ${SEASON_GENITIVE[bound.season]}`;
}

export function formatPeriodBoundResolvedDate(
  bound: StartupPeriodBound,
  year: number,
  tzOffsetMinutes?: number,
): string | undefined {
  if (isFullDate(bound)) return fullDateLabel(bound);
  const monthDay = resolvePeriodBoundMonthDay(bound, year, tzOffsetMinutes);
  if (!monthDay) return undefined;
  if (monthDay === '02-29' && !isLeapYear(year)) return '29 février (années bissextiles)';
  return `${annualDateLabel(monthDay)} ${year}`;
}

export function startupPeriodLabel({ start, end }: Pick<StartupPeriod, 'start' | 'end'>): string {
  if (!isValidStartupPeriodBounds(start, end)) return 'Dates invalides';
  if (periodBoundsEqual(start, end)) return `Le ${periodBoundPhrase(start)}`;
  return `Du ${periodBoundPhrase(start)} au ${periodBoundPhrase(end)}`;
}

export function startupWeekLabel(week: number): string {
  return `Semaine ${week}`;
}

interface PeriodSpan {
  startDay: number;
  endDay: number;
  duration: number;
}

function monthDayNumber(monthDay: string, year: number, isEnd = false): number {
  const [month, day] = monthDay.split('-').map(Number);
  // In a common year, a Feb 29 start reaches Mar 1 and a Feb 29 end stops on Feb 28.
  return daysFromCivil(year, month, day) - Number(isEnd && day > daysInMonth(year, month));
}

function periodSpans(
  { start, end }: Pick<StartupPeriod, 'start' | 'end'>,
  year: number | undefined,
  tzOffsetMinutes?: number,
): PeriodSpan[] {
  if (isFullDate(start) || isFullDate(end)) {
    if (year === undefined || !isFullDate(start) || !isFullDate(end) || start > end) return [];
    const startDay = monthDayNumber(start.slice(5), Number(start.slice(0, 4)));
    const endDay = monthDayNumber(end.slice(5), Number(end.slice(0, 4)));
    return [{ startDay, endDay, duration: endDay - startDay + 1 }];
  }
  if (year === undefined && (typeof start !== 'string' || typeof end !== 'string')) return [];
  // A yearless MM-DD query uses a leap-year calendar so Feb 29 can match.
  const calendarYear = year ?? 2000;
  const startMd = resolvePeriodBoundMonthDay(start, calendarYear, tzOffsetMinutes);
  const endMd = resolvePeriodBoundMonthDay(end, calendarYear, tzOffsetMinutes);
  if (!startMd || !endMd) return [];
  const startDay = monthDayNumber(startMd, calendarYear);
  const endDay = monthDayNumber(endMd, calendarYear, true);
  if (startMd <= endMd) {
    return [{ startDay, endDay, duration: endDay - startDay + 1 }];
  }

  // Both parts of a New Year occurrence are ranked by its full duration.
  const firstDay = daysFromCivil(calendarYear, 1, 1);
  const lastDay = daysFromCivil(calendarYear, 12, 31);
  const previousStart = year === undefined
    ? startDay - (lastDay - firstDay + 1)
    : monthDayNumber(resolvePeriodBoundMonthDay(start, year - 1, tzOffsetMinutes) ?? startMd, year - 1);
  const nextEnd = year === undefined
    ? endDay + (lastDay - firstDay + 1)
    : monthDayNumber(resolvePeriodBoundMonthDay(end, year + 1, tzOffsetMinutes) ?? endMd, year + 1, true);
  return [
    { startDay: firstDay, endDay, duration: endDay - previousStart + 1 },
    { startDay, endDay: lastDay, duration: nextEnd - startDay + 1 },
  ];
}

function spanOnDay(spans: PeriodSpan[], day: number): PeriodSpan | undefined {
  return spans.find(span => day >= span.startDay && day <= span.endDay);
}

/** Compare two periods by their resolved start date in the given reference year. */
export function comparePeriodsByStartDate(
  a: Pick<StartupPeriod, 'start'>,
  b: Pick<StartupPeriod, 'start'>,
  year: number,
  tzOffsetMinutes?: number,
): number {
  const aStart = resolvePeriodBoundMonthDay(a.start, year, tzOffsetMinutes) ?? '99-99';
  const bStart = resolvePeriodBoundMonthDay(b.start, year, tzOffsetMinutes) ?? '99-99';
  const byMonthDay = aStart.localeCompare(bStart);
  if (byMonthDay !== 0) return byMonthDay;
  if (isFullDate(a.start) && isFullDate(b.start)) return a.start.localeCompare(b.start);
  return 0;
}

/** Analyze overlap and priority coverage among periods in a given reference year. */
export function analyzeStartupPeriodOverlaps(
  periods: StartupScreenDraft['periods'],
  year: number,
  tzOffsetMinutes?: number,
  isAvailable: (image: AssetRef) => boolean = () => true,
): StartupPeriodOverlapInfo[] {
  const resolved = periods.map(period => periodSpans(period, year, tzOffsetMinutes));
  const available = periods.map(({ image }) => Boolean(image && isAvailable(image)));
  const totalDays = new Array<number>(periods.length).fill(0);
  const visibleDays = new Array<number>(periods.length).fill(0);
  const coveredByMaps = Array.from({ length: periods.length }, () => new Map<number, number>());
  const overridesMaps = Array.from({ length: periods.length }, () => new Map<number, number>());

  const firstDay = daysFromCivil(year, 1, 1);
  const lastDay = daysFromCivil(year, 12, 31);
  for (let day = firstDay; day <= lastDay; day++) {
    let winner = -1;
    let shortest = Infinity;
    const matches: number[] = [];
    for (let index = 0; index < resolved.length; index++) {
      const span = spanOnDay(resolved[index], day);
      if (!span) continue;
      totalDays[index]++;
      if (!available[index]) continue;
      matches.push(index);
      if (span.duration < shortest) {
        shortest = span.duration;
        winner = index;
      }
    }
    if (winner === -1) continue;
    visibleDays[winner]++;
    for (const index of matches) {
      if (index === winner) continue;
      coveredByMaps[index].set(winner, (coveredByMaps[index].get(winner) ?? 0) + 1);
      overridesMaps[winner].set(index, (overridesMaps[winner].get(index) ?? 0) + 1);
    }
  }

  return periods.map((_, index) => ({
    coveredBy: [...coveredByMaps[index].entries()].map(([other, days]) => ({ index: other, days })),
    overrides: [...overridesMaps[index].entries()].map(([other, days]) => ({ index: other, days })),
    totalDays: totalDays[index],
    visibleDays: visibleDays[index],
  }));
}

/** Annual periods intersecting an ISO week in a given reference year and count of covered days (0..7). */
export function startupWeekPeriodCoverage(
  periods: StartupScreenDraft['periods'],
  year: number,
  week: number,
  tzOffsetMinutes?: number,
): { coveredDays: number; periods: StartupScreenDraft['periods'] } {
  const monday = isoWeekMondayDays(year, week);
  if (monday === undefined) return { coveredDays: 0, periods: [] };
  const overlapping = new Set<StartupScreenDraft['periods'][number]>();
  let coveredDays = 0;
  let spanYear: number | undefined;
  let spansByPeriod: PeriodSpan[][] = [];
  for (let day = monday; day < monday + 7; day++) {
    const { year: calendarYear } = civilFromDays(day);
    if (spanYear !== calendarYear) {
      spansByPeriod = periods.map(period => periodSpans(period, calendarYear, tzOffsetMinutes));
      spanYear = calendarYear;
    }
    let matched = false;
    for (const [index, spans] of spansByPeriod.entries()) {
      if (spanOnDay(spans, day)) {
        overlapping.add(periods[index]);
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
  tzOffsetMinutes?: number,
): StartupScreenResolution {
  const parsedFull = parseFullDate(date);
  const week = parsedFull ? isoWeekNumber(date) : undefined;
  if (parsedFull || isAnnualDate(date)) {
    const day = monthDayNumber(date.slice(-5), parsedFull?.year ?? 2000);
    let shortest = Infinity;
    let winner: StartupScreenResolution | undefined;
    for (const [index, item] of screen.periods.entries()) {
      if (!item.image) continue;
      const span = spanOnDay(periodSpans(item, parsedFull?.year, tzOffsetMinutes), day);
      if (span && span.duration < shortest && isAvailable(item.image)) {
        shortest = span.duration;
        winner = {
          image: item.image,
          source: 'period',
          week,
          period: { start: item.start, end: item.end },
          periodIndex: index,
        };
      }
    }
    if (winner) return winner;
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
  tzOffsetMinutes?: number,
): AssetRef {
  return resolveStartupScreen(screen, date, isAvailable, tzOffsetMinutes).image;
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
  for (const [index, period] of screen.periods.entries()) {
    const path = `periods[${index}]`;
    if (!period.image || !isImage(period.image))
      add(`${path}.image`, `Choisis une image PNG, JPEG ou WebP pour cette période (${startupPeriodLabel(period)}).`);
    if (!isPeriodBound(period.start) || !isPeriodBound(period.end)) {
      add(path, 'Cette période contient une date invalide.');
    } else if (isFullDate(period.start) !== isFullDate(period.end)) {
      add(path, 'Une période ne peut pas mélanger une date unique avec année et une date annuelle.');
    } else if (isFullDate(period.start) && isFullDate(period.end) && period.start > period.end) {
      add(path, 'La date de fin doit être postérieure ou égale à la date de début.');
    }
  }
  return issues;
}
