import {fixturePresentation,PIXEL_PNG} from './presentation-fixture.js';
import {duplicateEnemy} from '../src/shared/game/enemyRules.js';
import test,{type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { seedProject } from './fixtures/seed40.js';
import { SAMPLE_GIF } from './fixtures/gif.js';
import { seedProject as emptySeedProject } from '../src/shared/game/seed.js';
import { GameDocuments } from '../src/main/gameDocuments.js';
import {
  countArchivedContent,
  listCampaignArchiveEntries,
  removeContentFromCampaign,
  setContentArchived,
} from '../src/shared/game/contentArchives.js';
import { GAME_SCHEMA } from '../src/shared/game/schema.js';
import {
  analyzeStartupPeriodOverlaps, DEFAULT_STARTUP_IMAGE, isoWeekCount, isoWeekDateRangeLabel, isoWeekInfo,
  isoWeekMonday, isoWeekNumber, nearestYearWithIsoWeek, periodToAnnualBounds, periodToUniqueBounds,
  resolveStartupScreen, seasonBoundDate, startupImageForDate, startupPeriodLabel, startupScreenIssues,
  startupWeekPeriodCoverage, type StartupPeriod, type StartupPeriodBound,
} from '../src/shared/game/startupScreen.js';
import { ensureCampaign, campaignOf, compileCampaign, moveCampaignStep, safeMoviePath, advanceCampaign, playableCampaignSteps, travelBookUnlockCursor, isTravelBookUnlocked, herbariumUnlockCursor, isHerbariumUnlocked } from '../src/shared/game/campaign.js';
import { gameIssues, parseGameProject } from '../src/shared/game/validation.js';
import { applyCampaignPlan, planCampaign, publishCampaign } from '../src/main/campaignPublisher.js';
import { compilePublishedCampaign, publishedMoviePath } from '../src/shared/game/publishCompiler.js';
import { newBubble, newCinematic } from '../src/shared/model.js';
import type { GameProject, CampaignStep } from '../src/shared/game/types.js';
const project=()=>{const p=seedProject();ensureCampaign(p);return p;};
const errors=(p:unknown)=>gameIssues(p).filter(i=>i.severity==='error');
const bad=(mutate:(p:any)=>void)=>{const p=project();mutate(p);assert.ok(errors(p).length>0);};
const steps:CampaignStep[]=[{id:'intro',kind:'cinematic',cinematicId:'f',skippable:true},{id:'level',kind:'level',levelId:'l'},{id:'end',kind:'cinematic',cinematicId:'f',skippable:false}];
test('campaign default references all forty levels without mutating the catalogue',()=>{const p=seedProject(),before=JSON.stringify(p),c=campaignOf(p);assert.equal(c.steps.length,40);assert.equal(JSON.stringify(p),before);assert.ok(c.steps.every(s=>s.kind==='level'));});
test('new project starts without missions and saves as one document',()=>fixture(async root=>{const p=emptySeedProject();ensureCampaign(p);p.cinematics=[];assert.equal(p.levels.length,0);assert.equal(p.campaign!.steps.length,0);assert.deepEqual(errors(p),[]);const file=path.join(root,'lunaria.game.json'),documents=new GameDocuments(path.join(root,'profile'));await documents.save(p,'',file);assert.deepEqual((await documents.open(file)).project,p);}));
test('explicit default sequence is valid and warning-free',()=>assert.deepEqual(gameIssues(project()),[]));

test('seasonal startup calendar handles inclusive boundaries, New Year and missing media', () => {
  const image = 'library://default.png';
  const summer = 'library://summer.png';
  const winter = 'library://winter.png';
  const leap = 'library://leap.webp';
  const p = project();
  p.startupScreen = { image, periods: [
    { start: '06-21', end: '09-21', image: summer },
    { start: '12-20', end: '01-04', image: winter },
    { start: '02-29', end: '02-29', image: leap },
  ] };
  assert.deepEqual(errors(p), []);
  const current = (date: string) => startupImageForDate(p.startupScreen!, date, () => true);
  assert.deepEqual(
    ['06-20', '06-21', '09-21', '09-22', '12-31', '01-01', '01-04', '01-05', '02-29', '03-01'].map(current),
    [image, summer, summer, image, winter, winter, winter, image, leap, image],
  );
  assert.equal(startupImageForDate(p.startupScreen, '06-21', ref => ref === image), image);
  assert.equal(startupImageForDate(p.startupScreen, '06-21', () => false), DEFAULT_STARTUP_IMAGE);
  // Overlapping periods are allowed and resolved by duration.
  p.startupScreen.periods.push({ start: '01-04', end: '02-01', image: summer });
  assert.deepEqual(errors(p), []);
  assert.equal(startupImageForDate(p.startupScreen, '01-04', () => true), winter);
  assert.equal(startupImageForDate(p.startupScreen, '01-05', () => true), summer);
  p.startupScreen.periods.push({ start: '04-31', end: '05-01', image: winter });
  assert.match(errors(p).map(issue => issue.message).join('\n'), /date invalide/);
});

test('astronomical seasonal startup bounds, local timezone and overlap priority', () => {
  // Known UTC astronomical equinoxes/solstices and timezone day shifts.
  assert.equal(seasonBoundDate(2026, 'spring', 'start', 0), '2026-03-20');
  assert.equal(seasonBoundDate(2026, 'winter', 'end', 0), '2026-03-19');
  assert.equal(seasonBoundDate(2026, 'summer', 'start', 0), '2026-06-21');
  assert.equal(seasonBoundDate(2026, 'spring', 'end', 0), '2026-06-20');
  assert.equal(seasonBoundDate(2026, 'autumn', 'start', 0), '2026-09-23');
  assert.equal(seasonBoundDate(2026, 'summer', 'end', 0), '2026-09-22');
  assert.equal(seasonBoundDate(2026, 'winter', 'start', 0), '2026-12-21');
  assert.equal(seasonBoundDate(2026, 'autumn', 'end', 0), '2026-12-20');
  assert.equal(seasonBoundDate(2027, 'winter', 'start', 0), '2027-12-22');
  assert.equal(seasonBoundDate(2044, 'spring', 'start', 0), '2044-03-19');
  assert.equal(seasonBoundDate(2044, 'winter', 'end', 0), '2044-03-18');

  // Timezone sensitivity: 2026 autumn equinox is 2026-09-23T00:05Z; 2030 autumn is 2030-09-22T23:27Z;
  // 2024 summer solstice is 2024-06-20T20:50Z.
  assert.equal(seasonBoundDate(2026, 'autumn', 'start', 120), '2026-09-23');
  assert.equal(seasonBoundDate(2026, 'autumn', 'start', -240), '2026-09-22');
  assert.equal(seasonBoundDate(2026, 'summer', 'end', -240), '2026-09-21');
  assert.equal(seasonBoundDate(2030, 'autumn', 'start', 0), '2030-09-22');
  assert.equal(seasonBoundDate(2030, 'autumn', 'start', 120), '2030-09-23');
  assert.equal(seasonBoundDate(2024, 'summer', 'start', 120), '2024-06-20');
  assert.equal(seasonBoundDate(2024, 'summer', 'start', 540), '2024-06-21');

  const springStart: StartupPeriodBound = { kind: 'season', season: 'spring', bound: 'start' };
  const summerStart: StartupPeriodBound = { kind: 'season', season: 'summer', bound: 'start' };
  const summerEnd: StartupPeriodBound = { kind: 'season', season: 'summer', bound: 'end' };
  const winterStart: StartupPeriodBound = { kind: 'season', season: 'winter', bound: 'start' };
  const winterEnd: StartupPeriodBound = { kind: 'season', season: 'winter', bound: 'end' };

  assert.equal(startupPeriodLabel({ start: springStart, end: springStart }), 'Le premier jour du printemps');
  assert.equal(startupPeriodLabel({ start: summerEnd, end: summerEnd }), 'Le dernier jour de l’été');
  assert.equal(startupPeriodLabel({ start: '03-01', end: winterEnd }), 'Du 1er mars au dernier jour de l’hiver');
  assert.equal(startupPeriodLabel({ start: summerStart, end: summerEnd }), 'Du premier jour de l’été au dernier jour de l’été');

  const lastSummerDay = 'library://last-summer-day.png';
  const summerImg = 'library://summer-season.png';
  const lateWinterImg = 'library://late-winter.png';
  const winterImg = 'library://winter-season.png';
  const weekImg = 'library://week39.png';
  const defaultImg = 'library://default.png';

  const p = project();
  p.startupScreen = {
    image: defaultImg,
    weeks: [{ week: 39, image: weekImg }],
    periods: [
      { start: summerEnd, end: summerEnd, image: lastSummerDay },
      { start: summerStart, end: summerEnd, image: summerImg },
      { start: '03-01', end: winterEnd, image: lateWinterImg },
      { start: winterStart, end: winterEnd, image: winterImg },
    ],
  };
  assert.deepEqual(errors(p), []);
  assert.doesNotThrow(() => parseGameProject(p));

  // Priority order: #1 (last day of summer) overrides #2 (full summer) on 2026-09-22 in Paris (+120).
  assert.deepEqual(resolveStartupScreen(p.startupScreen, '2026-09-22', () => true, 120), {
    image: lastSummerDay,
    source: 'period',
    week: 39,
    period: { start: summerEnd, end: summerEnd },
    periodIndex: 0,
  });
  // In New York (-240), summer ends on 2026-09-21 and 2026-09-22 is already autumn (falls through to week 39).
  assert.equal(startupImageForDate(p.startupScreen, '2026-09-21', () => true, -240), lastSummerDay);
  assert.equal(startupImageForDate(p.startupScreen, '2026-09-22', () => true, -240), weekImg);
  // Missing higher-priority period media falls back to the next matching lower-priority period.
  assert.deepEqual(resolveStartupScreen(p.startupScreen, '2026-09-22', ref => ref !== lastSummerDay, 120), {
    image: summerImg,
    source: 'period',
    week: 39,
    period: { start: summerStart, end: summerEnd },
    periodIndex: 1,
  });
  // Mixed exact + seasonal bound (#3) overrides full winter (#4) from Mar 1 to last day of winter.
  assert.equal(startupImageForDate(p.startupScreen, '2026-02-28', () => true, 60), winterImg);
  assert.equal(startupImageForDate(p.startupScreen, '2026-03-01', () => true, 60), lateWinterImg);
  assert.equal(startupImageForDate(p.startupScreen, '2026-03-19', () => true, 60), lateWinterImg);
  assert.equal(startupImageForDate(p.startupScreen, '2026-03-20', () => true, 60), defaultImg);
  // Winter wraps cleanly across New Year (2026-12-21..2027-03-19).
  assert.equal(startupImageForDate(p.startupScreen, '2026-12-20', () => true, 60), defaultImg);
  assert.equal(startupImageForDate(p.startupScreen, '2026-12-21', () => true, 60), winterImg);
  assert.equal(startupImageForDate(p.startupScreen, '2027-01-01', () => true, 60), winterImg);
  assert.equal(startupImageForDate(p.startupScreen, '2027-12-21', () => true, 60), defaultImg);
  assert.equal(startupImageForDate(p.startupScreen, '2027-12-22', () => true, 60), winterImg);

  // Overlap analysis accurately identifies overriding and shadowed periods.
  const overlaps = analyzeStartupPeriodOverlaps(p.startupScreen.periods, 2026, 120);
  assert.equal(overlaps[0].visibleDays, 1);
  assert.deepEqual(overlaps[0].overrides, [{ index: 1, days: 1 }]);
  assert.deepEqual(overlaps[1].coveredBy, [{ index: 0, days: 1 }]);
  assert.equal(overlaps[2].visibleDays, 19);
  assert.deepEqual(overlaps[2].overrides, [{ index: 3, days: 19 }]);

  // The single-day event wins even when it follows the full summer.
  const reversed = analyzeStartupPeriodOverlaps([p.startupScreen.periods[1], p.startupScreen.periods[0]], 2026, 120);
  assert.equal(reversed[1].totalDays, 1);
  assert.equal(reversed[1].visibleDays, 1);
  assert.deepEqual(reversed[0].coveredBy, [{ index: 1, days: 1 }]);

  // Weekly coverage helper evaluates seasonal periods against the reference year.
  const week39Coverage = startupWeekPeriodCoverage([p.startupScreen.periods[1]], 2026, 39, 120);
  assert.equal(week39Coverage.coveredDays, 2); // Mon Sep 21 & Tue Sep 22 in 2026

  // Schema rejects malformed seasonal bounds.
  bad(doc => {
    doc.startupScreen = {
      periods: [{ start: { kind: 'season', season: 'monsoon', bound: 'start' }, end: '06-21', image: summerImg }],
    };
  });
  bad(doc => {
    doc.startupScreen = {
      periods: [{ start: { kind: 'season', season: 'spring', bound: 'middle' }, end: '06-21', image: summerImg }],
    };
  });
  bad(doc => {
    doc.startupScreen = {
      periods: [{ start: { kind: 'season', season: 'spring', bound: 'start', extra: true }, end: '06-21', image: summerImg }],
    };
  });
});

test('startup period priority uses the full inclusive duration, with list order for ties', () => {
  const winter = 'library://winter.png';
  const beforeChristmas = 'library://before-christmas.png';
  const christmas = 'library://christmas.png';
  const newYear = 'library://new-year.png';
  const january = 'library://january.png';
  const periods: StartupPeriod[] = [
    { start: { kind: 'season', season: 'winter', bound: 'start' },
      end: { kind: 'season', season: 'winter', bound: 'end' }, image: winter },
    { start: '12-16', end: '12-23', image: beforeChristmas },
    { start: '12-24', end: '12-28', image: christmas },
    { start: '2026-12-29', end: '2027-01-03', image: newYear },
    { start: '01-01', end: '01-05', image: january },
  ];
  const current = (date: string) => startupImageForDate({ periods }, date, () => true, 60);
  assert.deepEqual(
    ['2026-12-16', '2026-12-21', '2026-12-23', '2026-12-24', '2026-12-28',
      '2026-12-29', '2027-01-01', '2027-01-03', '2027-01-06'].map(current),
    [beforeChristmas, beforeChristmas, beforeChristmas, christmas, christmas, newYear, january, january, winter],
  );
  const december = analyzeStartupPeriodOverlaps(periods, 2026, 60);
  assert.equal(december[1].visibleDays, 8);
  assert.equal(december[2].visibleDays, 5);
  assert.deepEqual(december[2].coveredBy, []);
  assert.deepEqual(december[0].coveredBy, [{ index: 4, days: 5 }, { index: 1, days: 3 },
    { index: 2, days: 5 }, { index: 3, days: 3 }]);
  assert.deepEqual(analyzeStartupPeriodOverlaps(periods, 2027, 60)[3].coveredBy, [{ index: 4, days: 3 }]);
  const unavailable = analyzeStartupPeriodOverlaps(periods, 2026, 60, image => image !== christmas);
  assert.equal(unavailable[2].totalDays, 5);
  assert.equal(unavailable[2].visibleDays, 0);
  assert.deepEqual(unavailable[2].coveredBy, []);
  assert.equal(startupImageForDate({ periods }, '2026-12-24', image => image !== christmas, 60), winter);

  const tie: StartupPeriod[] = [
    { start: '12-31', end: '03-01', image: winter },
    { start: '03-01', end: '04-30', image: january },
  ];
  assert.equal(startupImageForDate({ periods: tie }, '2027-03-01', () => true), winter);
  assert.equal(startupImageForDate({ periods: [...tie].reverse() }, '2027-03-01', () => true), january);
  assert.equal(startupImageForDate({ periods: tie }, '2028-03-01', () => true), january);
});

test('unique dated startup events apply only in their configured year(s)', () => {
  const eventImg = 'library://festival-2027.png';
  const crossYearImg = 'library://newyear-2027.png';
  const juneImg = 'library://june-annual.png';
  const defaultImg = 'library://default.png';

  assert.equal(startupPeriodLabel({ start: '2027-06-01', end: '2027-06-01' }), 'Le 1er juin 2027');
  assert.equal(startupPeriodLabel({ start: '2027-06-01', end: '2027-06-12' }), 'Du 1er juin 2027 au 12 juin 2027');
  assert.equal(startupPeriodLabel({ start: '2027-12-28', end: '2028-01-03' }), 'Du 28 décembre 2027 au 3 janvier 2028');
  assert.deepEqual(periodToUniqueBounds({ start: '12-20', end: '01-05' }, 2027), {
    start: '2027-12-20', end: '2028-01-05',
  });
  assert.deepEqual(periodToUniqueBounds({ start: '02-29', end: '02-29' }, 2027), {
    start: '2027-02-28', end: '2027-02-28',
  });
  assert.deepEqual(periodToAnnualBounds({ start: '2027-06-01', end: '2027-06-12' }), {
    start: '06-01', end: '06-12',
  });

  const p = project();
  p.startupScreen = {
    image: defaultImg,
    periods: [
      { start: '2027-06-01', end: '2027-06-12', image: eventImg },
      { start: '2027-12-28', end: '2028-01-03', image: crossYearImg },
      { start: '06-01', end: '06-30', image: juneImg },
    ],
  };
  assert.deepEqual(errors(p), []);
  assert.doesNotThrow(() => parseGameProject(p));

  // Unique event fires in 2027 and overrides the annual June period, never in 2026 or 2028.
  assert.equal(startupImageForDate(p.startupScreen, '2026-06-05', () => true), juneImg);
  assert.equal(startupImageForDate(p.startupScreen, '2027-05-31', () => true), defaultImg);
  assert.equal(startupImageForDate(p.startupScreen, '2027-06-01', () => true), eventImg);
  assert.equal(startupImageForDate(p.startupScreen, '2027-06-12', () => true), eventImg);
  assert.equal(startupImageForDate(p.startupScreen, '2027-06-13', () => true), juneImg);
  assert.equal(startupImageForDate(p.startupScreen, '2028-06-05', () => true), juneImg);
  // Yearless dates never match a unique event.
  assert.equal(startupImageForDate(p.startupScreen, '06-05', () => true), juneImg);

  // Cross-year unique event spans Dec 28 2027 .. Jan 3 2028 only.
  assert.equal(startupImageForDate(p.startupScreen, '2026-12-30', () => true), defaultImg);
  assert.equal(startupImageForDate(p.startupScreen, '2027-12-27', () => true), defaultImg);
  assert.equal(startupImageForDate(p.startupScreen, '2027-12-28', () => true), crossYearImg);
  assert.equal(startupImageForDate(p.startupScreen, '2028-01-03', () => true), crossYearImg);
  assert.equal(startupImageForDate(p.startupScreen, '2028-01-04', () => true), defaultImg);
  assert.equal(startupImageForDate(p.startupScreen, '2028-12-30', () => true), defaultImg);

  // Overlap analysis is year-aware: overlaps in 2027, inactive in 2028.
  const overlaps2027 = analyzeStartupPeriodOverlaps(p.startupScreen.periods, 2027);
  assert.equal(overlaps2027[0].totalDays, 12);
  assert.deepEqual(overlaps2027[0].overrides, [{ index: 2, days: 12 }]);
  assert.equal(overlaps2027[1].totalDays, 4); // Dec 28..31 2027
  assert.deepEqual(overlaps2027[2].coveredBy, [{ index: 0, days: 12 }]);

  const overlaps2028 = analyzeStartupPeriodOverlaps(p.startupScreen.periods, 2028);
  assert.equal(overlaps2028[0].totalDays, 0);
  assert.equal(overlaps2028[1].totalDays, 3); // Jan 1..3 2028
  assert.deepEqual(overlaps2028[2].coveredBy, []);

  // Weekly coverage is year-aware too.
  assert.equal(startupWeekPeriodCoverage([p.startupScreen.periods[0]], 2027, 22).coveredDays, 6); // Tue Jun 1..Sun Jun 6 2027
  assert.equal(startupWeekPeriodCoverage([p.startupScreen.periods[0]], 2028, 22).coveredDays, 0);

  // Leap day 2028-02-29 is valid, 2027-02-29 is rejected, mixed/inverted bounds are rejected.
  const leapDoc = project();
  leapDoc.startupScreen = { periods: [{ start: '2028-02-29', end: '2028-02-29', image: eventImg }] };
  assert.deepEqual(errors(leapDoc), []);
  bad(doc => { doc.startupScreen = { periods: [{ start: '2027-02-29', end: '2027-03-01', image: eventImg }] }; });
  bad(doc => { doc.startupScreen = { periods: [{ start: '2027-06-12', end: '2027-06-01', image: eventImg }] }; });
  bad(doc => { doc.startupScreen = { periods: [{ start: '2027-06-01', end: '06-12', image: eventImg }] }; });
  bad(doc => {
    doc.startupScreen = {
      periods: [{ start: '2027-06-01', end: { kind: 'season', season: 'summer', bound: 'start' }, image: eventImg }],
    };
  });
});

test('weekly ISO 8601 startup tier sits between annual periods and default image', () => {
  const defaultImage = 'library://default.png';
  const week1Image = 'library://week01.png';
  const week9Image = 'library://week09.png';
  const week49Image = 'library://week49.png';
  const week52Image = 'library://week52.png';
  const week53Image = 'library://week53.png';
  const winterPeriod = 'library://winter.png';

  const isoSamples: Array<[string, number]> = [
    ['2020-12-31', 53],
    ['2021-01-01', 53],
    ['2021-01-04', 1],
    ['2023-01-01', 52],
    ['2025-12-29', 1],
    ['2026-01-01', 1],
    ['2026-12-06', 49],
    ['2026-12-31', 53],
    ['2027-01-03', 53],
    ['2027-01-04', 1],
    ['2028-02-29', 9],
    ['2029-01-01', 1],
  ];
  for (const [date, expectedWeek] of isoSamples) {
    assert.equal(isoWeekNumber(date), expectedWeek, `ISO week for ${date}`);
  }
  assert.deepEqual(isoWeekInfo('2027-01-01'), { year: 2026, week: 53 });
  assert.deepEqual(isoWeekInfo('2025-12-29'), { year: 2026, week: 1 });
  assert.equal(isoWeekNumber('2027-02-29'), undefined);
  assert.equal(isoWeekCount(2026), 53);
  assert.equal(isoWeekCount(2027), 52);
  assert.equal(isoWeekMonday(2026, 53), '2026-12-28');
  assert.equal(isoWeekMonday(2027, 53), undefined);
  assert.equal(nearestYearWithIsoWeek(2027, 53), 2026);
  assert.ok(isoWeekDateRangeLabel(2026, 49)?.includes('nov.'));

  const p = project();
  p.startupScreen = {
    image: defaultImage,
    weeks: [
      { week: 1, image: week1Image },
      { week: 9, image: week9Image },
      { week: 49, image: week49Image },
      { week: 52, image: week52Image },
      { week: 53, image: week53Image },
    ],
    periods: [
      { start: '12-25', end: '12-30', image: winterPeriod },
    ],
  };
  assert.deepEqual(errors(p), []);

  // Priority 1 (period) overrides Priority 2 (week 53 on 2026-12-28..30).
  const onPeriod = resolveStartupScreen(p.startupScreen, '2026-12-29', () => true);
  assert.deepEqual(onPeriod, {
    image: winterPeriod,
    source: 'period',
    week: 53,
    period: { start: '12-25', end: '12-30' },
    periodIndex: 0,
  });
  // Missing period media falls back to Priority 2 (week 53).
  const periodFallbackToWeek = resolveStartupScreen(
    p.startupScreen, '2026-12-29', ref => ref !== winterPeriod,
  );
  assert.deepEqual(periodFallbackToWeek, { image: week53Image, source: 'week', week: 53 });
  // Priority 2 (week 53) applies outside the period (Dec 31 2026 & Jan 1 2027).
  assert.deepEqual(resolveStartupScreen(p.startupScreen, '2026-12-31', () => true), {
    image: week53Image, source: 'week', week: 53,
  });
  assert.deepEqual(resolveStartupScreen(p.startupScreen, '2027-01-01', () => true), {
    image: week53Image, source: 'week', week: 53,
  });
  // Priority 2 on leap day (week 9 of 2028) and week 49 (2026-12-06).
  assert.equal(startupImageForDate(p.startupScreen, '2028-02-29', () => true), week9Image);
  assert.equal(startupImageForDate(p.startupScreen, '2026-12-06', () => true), week49Image);
  // Missing week media falls back to Priority 3 (default), then built-in.
  assert.deepEqual(
    resolveStartupScreen(p.startupScreen, '2026-12-06', ref => ref === defaultImage),
    { image: defaultImage, source: 'default', week: 49 },
  );
  assert.deepEqual(
    resolveStartupScreen(p.startupScreen, '2026-12-06', () => false),
    { image: DEFAULT_STARTUP_IMAGE, source: 'built_in', week: 49 },
  );
  // Week without an image uses Priority 3 (default).
  assert.deepEqual(resolveStartupScreen(p.startupScreen, '2026-06-10', () => true), {
    image: defaultImage, source: 'default', week: 24,
  });

  // Validation catches duplicate and out-of-range weeks.
  p.startupScreen.weeks!.push({ week: 49, image: week1Image });
  assert.match(errors(p).map(issue => issue.message).join('\n'), /définie plusieurs fois/);
  p.startupScreen.weeks!.push({ week: 54, image: week1Image });
  assert.match(errors(p).map(issue => issue.message).join('\n'), /entre 1 et 53/);
  assert.match(startupScreenIssues(p.startupScreen).map(issue => issue.message).join('\n'), /définie plusieurs fois[\s\S]*invalide/);
});

test('publication copies and updates startup illustrations at their canonical path', () => fixture(async root => {
  const x = await setup(root);
  const game = await publishCampaign(x.p, x.game, x.library);
  const image = 'library://summer.png';
  const weekImage = 'library://week49.png';
  x.p.startupScreen = {
    weeks: [{ week: 49, image: weekImage }],
    periods: [{ start: '06-21', end: '09-21', image }],
  };
  await assert.rejects(publishCampaign(x.p, x.game, x.library), /Écran de démarrage · semaine 49/);
  assert.equal(JSON.parse(await fs.readFile(game.path, 'utf8')).startupScreen, undefined);
  await fs.writeFile(path.join(x.library, 'week49.png'), PIXEL_PNG);
  await assert.rejects(publishCampaign(x.p, x.game, x.library), /Écran de démarrage · période 1/);
  await fs.writeFile(path.join(x.library, 'summer.png'), PIXEL_PNG);
  await fs.writeFile(path.join(x.game, 'LunariaArtLibrary', 'summer.png'), 'earlier published image');
  const next = await publishCampaign(x.p, x.game, x.library);
  assert.equal(next.diff.assetsUpdated, 1);
  assert.equal(next.diff.startupScreenChanged, true);
  const published = JSON.parse(await fs.readFile(game.path, 'utf8')).startupScreen;
  assert.equal(published.periods[0].image, image);
  assert.deepEqual(published.weeks, [{ week: 49, image: weekImage }]);
  assert.deepEqual(await fs.readFile(path.join(x.game, 'LunariaArtLibrary', 'summer.png')), PIXEL_PNG);
  assert.deepEqual(await fs.readFile(path.join(x.game, 'LunariaArtLibrary', 'week49.png')), PIXEL_PNG);
  assert.equal(x.p.startupScreen.periods[0].image, image);
}));
test('invasive foci positions and reinforcement settings survive publication',()=>fixture(async root=>{
 const x=await setup(root),level=x.p.levels[0];
 const focus=duplicateEnemy(x.p,'thorn_knot');focus.rules!.spawn={mode:'placement',x:6.5};
 level.objective={type:'invasive_foci',target:0};
 level.objectiveText='Détruire les foyers.';
 level.invasiveFoci={focusEnemyId:focus.id,positions:[{row:1,col:5},{row:3,col:6}],reinforcementEnemyId:'litterer',interval:12.5};
 assert.deepEqual(errors(x.p),[]);
 const published=await publishCampaign(x.p,x.game,x.library);
 const game=JSON.parse(await fs.readFile(published.path,'utf8'));
 assert.equal(game.levels[0].objective.type,'invasive_foci');
 assert.deepEqual(game.levels[0].invasiveFoci,level.invasiveFoci);
 level.invasiveFoci.positions[1]={row:1,col:5};
 assert.ok(errors(x.p).some(i=>i.message.includes('même case')));
}));
test('wave seed rewards are independent integers and bounded',()=>{const p=project(),waves=p.levels[0].waves;waves[0].seedReward=0;waves[1].seedReward=10000;assert.deepEqual(errors(p),[]);waves[0].seedReward=1.5;assert.ok(errors(p).some(i=>i.path.endsWith('seedReward')));waves[0].seedReward=10001;assert.ok(errors(p).some(i=>i.path.endsWith('seedReward')));});
test('publication reorders levels by stable sequence IDs and preserves the authoring library',()=>{const p=project(),first=p.levels[0].id,last=p.levels[39].id;p.campaign!.steps=[p.campaign!.steps[39],p.campaign!.steps[0]];const text=JSON.stringify(p),out=compileCampaign(parseGameProject(p));assert.deepEqual(out.levels.map(l=>l.id),[last,first]);assert.equal(JSON.stringify(p),text);assert.equal(p.levels.length,40);assert.ok(gameIssues(p).some(i=>i.severity==='warning'));});
test('step drag/drop before/after/end is immutable and stable',()=>{const s=structuredClone(steps),before=JSON.stringify(s);assert.deepEqual(moveCampaignStep(s,'end','intro').map(x=>x.id),['end','intro','level']);assert.deepEqual(moveCampaignStep(s,'intro',null).map(x=>x.id),['level','end','intro']);assert.equal(JSON.stringify(s),before);assert.equal(moveCampaignStep(s,'no','intro'),s);assert.equal(moveCampaignStep(s,'intro','no'),s);assert.equal(moveCampaignStep(s,'intro','intro'),s);});

test('playable end is saved with all future content and can be moved or removed to extend publication',()=>fixture(async root=>{
 const p=project(),c=p.campaign!,marker:CampaignStep={id:'playable_end',kind:'end'};
 c.steps.splice(1,0,marker);
 const before=structuredClone(p),out=compileCampaign(parseGameProject(p));
 assert.deepEqual(p,before);assert.equal(out.levels.length,1);assert.deepEqual(out.campaign!.steps,[c.steps[0],marker]);
 assert.deepEqual(playableCampaignSteps(p),[c.steps[0]]);
 const documents=new GameDocuments(path.join(root,'profile')),file=path.join(root,'campaign.game.json');
 await documents.save(p,'',file);assert.deepEqual((await documents.open(file)).project,p);
 c.steps=moveCampaignStep(c.steps,marker.id,null);assert.equal(compileCampaign(p).levels.length,40);
 c.steps=c.steps.filter(s=>s.kind!=='end');assert.equal(compileCampaign(p).campaign!.steps.length,40);
}));

test('end marker at the start publishes an empty journey with its closing card; at the end it keeps all levels',()=>{
 const p=project(),c=p.campaign!;c.steps.unshift({id:'playable_end',kind:'end'});
 const out=parseGameProject(compileCampaign(p));assert.equal(out.levels.length,0);assert.deepEqual(out.campaign!.steps,[{id:'playable_end',kind:'end'}]);
 c.steps=moveCampaignStep(c.steps,'playable_end',null);assert.equal(compileCampaign(p).levels.length,40);
});

test('end marker cannot be passed by callbacks or a cursor already beyond it',()=>{
 const s:CampaignStep[]=[steps[1],{id:'playable_end',kind:'end'},steps[0]];
 assert.equal(advanceCampaign(s,0,'level','victory'),1);
 for(const event of ['victory','finished','skip','defeat','abort','error'] as const){
  assert.equal(advanceCampaign(s,1,'playable_end',event),1);
  assert.equal(advanceCampaign(s,2,'intro',event),2);
 }
});

test('travel book and herbarium unlock milestones coexist independently, survive save/publish, and stay locked after end',()=>fixture(async root=>{
 const p=project(),c=p.campaign!,herbarium:CampaignStep={id:'unlock_herb',kind:'unlock_herbarium'},book:CampaignStep={id:'unlock_book',kind:'unlock_travel_book'};
 assert.equal(herbariumUnlockCursor(c.steps),0);
 assert.equal(travelBookUnlockCursor(c.steps),0);
 assert.equal(isHerbariumUnlocked(c.steps,0),true);
 assert.equal(isTravelBookUnlocked(c.steps,0),true);
 // Place herbarium after level 2 and travel book after level 4: passive milestones never shift each other's playable cursor.
 c.steps.splice(2,0,herbarium);
 c.steps.splice(5,0,book);
 assert.equal(herbariumUnlockCursor(c.steps),2);
 assert.equal(travelBookUnlockCursor(c.steps),4);
 assert.equal(isHerbariumUnlocked(c.steps,1),false);
 assert.equal(isHerbariumUnlocked(c.steps,2),true);
 assert.equal(isTravelBookUnlocked(c.steps,3),false);
 assert.equal(isTravelBookUnlocked(c.steps,4),true);
 assert.equal(playableCampaignSteps(p).length,40);
 assert.equal(advanceCampaign(c.steps,1,c.steps[1].id,'victory'),2);
 assert.equal(advanceCampaign(c.steps,2,herbarium.id,'finished'),2);
 assert.equal(advanceCampaign(c.steps,4,book.id,'finished'),4);
 const documents=new GameDocuments(path.join(root,'profile')),file=path.join(root,'campaign.game.json');
 await documents.save(p,'',file);
 assert.deepEqual((await documents.open(file)).project,p);
 const compiled=parseGameProject(compileCampaign(p));
 assert.equal(compiled.campaign!.steps[2].kind,'unlock_herbarium');
 assert.equal(compiled.campaign!.steps[5].kind,'unlock_travel_book');
 assert.equal(compiled.levels.length,40);
 // Place at the very beginning -> unlocked from start.
 c.steps=moveCampaignStep(c.steps,herbarium.id,c.steps[0].id);
 assert.equal(herbariumUnlockCursor(c.steps),0);
 assert.equal(isHerbariumUnlocked(c.steps,0),true);
 // Place both after end -> locked for the published slice without leaking future levels.
 c.steps.splice(2,0,{id:'playable_end',kind:'end'});
 c.steps=moveCampaignStep(c.steps,herbarium.id,null);
 c.steps=moveCampaignStep(c.steps,book.id,null);
 assert.equal(herbariumUnlockCursor(c.steps),-1);
 assert.equal(travelBookUnlockCursor(c.steps),-1);
 assert.equal(isHerbariumUnlocked(c.steps,1),false);
 assert.equal(isTravelBookUnlocked(c.steps,1),false);
 assert.ok(gameIssues(p).some(i=>i.severity==='warning'&&i.message.includes('carnet de voyage')));
 assert.ok(gameIssues(p).some(i=>i.severity==='warning'&&i.message.includes('L’herbier')));
 const cut=parseGameProject(compileCampaign(p));
 assert.equal(cut.levels.length,1);
 assert.deepEqual(cut.campaign!.steps.map(s=>s.kind),['level','end','unlock_herbarium','unlock_travel_book']);
 assert.equal(herbariumUnlockCursor(cut.campaign!.steps),-1);
 assert.equal(travelBookUnlockCursor(cut.campaign!.steps),-1);
}));
for(const [label,mutate] of [
 ['unknown level',(p:any)=>p.campaign.steps[0].levelId='missing'],
 ['duplicate step',(p:any)=>p.campaign.steps.push(p.campaign.steps[0])],
 ['duplicate level',(p:any)=>p.campaign.steps.push({...p.campaign.steps[0],id:'other'})],
 ['missing cinematic',(p:any)=>p.campaign.steps.unshift({id:'s',kind:'cinematic',cinematicId:'missing',skippable:true})],
 ['missing skip flag',(p:any)=>{p.campaign.cinematics=[{id:'f',title:'Film',file:'a.json',documentId:'d'}];p.campaign.steps.unshift({id:'s',kind:'cinematic',cinematicId:'f'});}],
 ['wrong discriminator fields',(p:any)=>p.campaign.steps[0].skippable=true],
 ['duplicate playable end',(p:any)=>p.campaign.steps.push({id:'end_a',kind:'end'},{id:'end_b',kind:'end'})],
 ['end marker with level data',(p:any)=>p.campaign.steps.push({id:'end_a',kind:'end',levelId:p.levels[0].id})],
 ['end marker with movie data',(p:any)=>p.campaign.steps.push({id:'end_a',kind:'end',skippable:true,cinematicId:'future'})],
 ['duplicate travel book unlock',(p:any)=>p.campaign.steps.push({id:'unlock_a',kind:'unlock_travel_book'},{id:'unlock_b',kind:'unlock_travel_book'})],
 ['travel book unlock with level data',(p:any)=>p.campaign.steps.push({id:'unlock_a',kind:'unlock_travel_book',levelId:p.levels[0].id})],
 ['travel book unlock with movie data',(p:any)=>p.campaign.steps.push({id:'unlock_a',kind:'unlock_travel_book',skippable:true,cinematicId:'future'})],
 ['duplicate herbarium unlock',(p:any)=>p.campaign.steps.push({id:'herb_a',kind:'unlock_herbarium'},{id:'herb_b',kind:'unlock_herbarium'})],
 ['herbarium unlock with level data',(p:any)=>p.campaign.steps.push({id:'herb_a',kind:'unlock_herbarium',levelId:p.levels[0].id})],
 ['herbarium unlock with movie data',(p:any)=>p.campaign.steps.push({id:'herb_a',kind:'unlock_herbarium',skippable:true,cinematicId:'future'})],
 ['missing level reference',(p:any)=>delete p.campaign.steps[0].levelId],
 ['absolute path',(p:any)=>p.campaign.cinematics=[{id:'f',title:'Film',file:'C:/a.json',documentId:'d'}]],
 ['case alias file',(p:any)=>p.campaign.cinematics=[{id:'f',title:'A',file:'intro.json',documentId:'a'},{id:'f2',title:'B',file:'INTRO.json',documentId:'b'}]],
 ['duplicate film id',(p:any)=>p.campaign.cinematics=[{id:'f',title:'A',file:'a.json',documentId:'a'},{id:'f',title:'B',file:'b.json',documentId:'b'}]],
] as [string,(p:any)=>void][])test('campaign rejects '+label,()=>bad(mutate));
for(const file of ['../a.json','/a.json','a//b.json','a/./b.json','C:/a.json','a\\b.json','https://site/a.json','a.json#evil','a.txt','con.json','a /b.json','a\u0000.json'])test('movie path rejects '+JSON.stringify(file),()=>assert.equal(safeMoviePath(file),false));
for(const file of ['intro.json','Europe/Réveil de Lunaria.cinematic.json','Films/été/01.json'])test('movie path accepts '+file,()=>assert.equal(safeMoviePath(file),true));
test('victory only advances the matching level step',()=>{assert.equal(advanceCampaign(steps,1,'level','victory'),2);for(const e of ['defeat','abort','error','finished','skip'] as const)assert.equal(advanceCampaign(steps,1,'level',e),1);assert.equal(advanceCampaign(steps,1,'intro','victory'),1);});
test('optional film can finish or be passed explicitly',()=>{assert.equal(advanceCampaign(steps,0,'intro','finished'),1);assert.equal(advanceCampaign(steps,0,'intro','skip'),1);});
test('mandatory film can only finish',()=>{assert.equal(advanceCampaign(steps,2,'end','skip'),2);assert.equal(advanceCampaign(steps,2,'end','finished'),3);});
test('preview, errors, abort, stale callback and end are read-only',()=>{for(const e of ['error','abort','defeat'] as const)assert.equal(advanceCampaign(steps,0,'intro',e),0);assert.equal(advanceCampaign(steps,0,'intro','finished',true),0);assert.equal(advanceCampaign(steps,1,'intro','finished'),1);assert.equal(advanceCampaign(steps,3,'end','finished'),3);});
async function fixture(fn:(root:string)=>Promise<void>){const root=await fs.mkdtemp(path.join(os.tmpdir(),'lunaria-sequence-'));try{await fn(root);}finally{await fs.rm(root,{force:true,recursive:true});}}
async function symlinkOrSkip(t:TestContext,target:string,link:string,type?:'dir'|'file'|'junction'){try{await fs.symlink(target,link,type);return true;}catch(error){if(process.platform==='win32'&&['EPERM','EACCES'].includes((error as NodeJS.ErrnoException).code??'')){t.skip('Création de liens symboliques non autorisée sur cet hôte Windows.');return false;}throw error;}}
async function setup(root:string){
 const movies=path.join(root,'films'),library=path.join(root,'library'),game=path.join(root,'game'),profile=path.join(root,'profile');
 await fs.mkdir(movies,{recursive:true});await fs.mkdir(library,{recursive:true});await fs.mkdir(path.join(game,'app/controllers'),{recursive:true});await fs.mkdir(path.join(game,'content/design'),{recursive:true});
 await fs.mkdir(path.join(game,'domain/presentation'),{recursive:true});await fs.writeFile(path.join(game,'domain/presentation/animation_registry.gd'),'extends RefCounted');await fs.mkdir(path.join(game,'domain/logic'),{recursive:true});await fs.writeFile(path.join(game,'domain/logic/event_runtime.gd'),'extends RefCounted');
 await fs.writeFile(path.join(game,'project.godot'),'[application]');await fs.writeFile(path.join(game,'app/controllers/campaign_flow.gd'),'extends RefCounted');
 const doc=newCinematic();doc.id='cin_intro';doc.title='Réveil';doc.shots[0].background.asset='library://decor.png';
 await fs.writeFile(path.join(movies,'intro.json'),JSON.stringify(doc));await fs.writeFile(path.join(library,'decor.png'),PIXEL_PNG);
 const p=fixturePresentation(project(),'library://decor.png');p.campaign!.cinematics=[{id:'film_intro',title:doc.title,file:'intro.json',documentId:doc.id}];p.campaign!.steps.unshift({id:'step_intro',kind:'cinematic',cinematicId:'film_intro',skippable:false});p.campaign!.steps.push({id:'step_end',kind:'cinematic',cinematicId:'film_intro',skippable:true});
 p.cinematics=[doc];
 const content=path.join(game,'content/design/game_content.json');await fs.writeFile(content,'{"old":true}');
 return {movies,library,game,profile,p,doc,content};
}
test('preflight only reads, deduplicates resources, and never changes the author document',()=>fixture(async root=>{const x=await setup(root),before=JSON.stringify(x.p),r=await planCampaign(x.p,x.library);assert.equal(r.check.films,1);assert.equal(r.check.assets,1);assert.equal(r.check.steps,42);assert.equal(JSON.stringify(x.p),before);assert.equal(await fs.readFile(x.content,'utf8'),'{"old":true}');assert.ok(r.project.campaign!.cinematics[0].file.startsWith('content/cinematics/studio/'));}));
test('review reports exact shot positions and rejects a changed local game before writing', () => fixture(async root => {
  const x = await setup(root);
  await publishCampaign(x.p, x.game, x.library);
  const before = await fs.readFile(x.content, 'utf8');
  const published = JSON.parse(before);
  const file = path.join(x.game, published.campaign.cinematics[0].file);
  const oldFilm = await fs.readFile(file, 'utf8');
  const count = x.doc.shots.length;
  x.doc.shots.splice(1, 0, { ...structuredClone(x.doc.shots[0]), id: 'new_shot' });
  const plan = await planCampaign(x.p, x.library, x.game);
  assert.deepEqual(plan.diff.filmChanges, [
    { title: x.doc.title, before: count, after: count + 1, added: [2], removed: [] },
  ]);
  assert.equal(await fs.readFile(file, 'utf8'), oldFilm);
  await fs.writeFile(x.content, before + ' ');
  await assert.rejects(applyCampaignPlan(plan, x.game, { reviewed: true }), /depuis l’aperçu/);
  assert.equal(await fs.readFile(file, 'utf8'), oldFilm);
  assert.equal(await fs.readFile(x.content, 'utf8'), before + ' ');
  const updated = await planCampaign(x.p, x.library, x.game);
  await applyCampaignPlan(updated, x.game, { reviewed: true });
  assert.equal((await planCampaign(x.p, x.library, x.game)).upToDate, true);
}));

test('publication preserves original GIF backdrops for a compatible reader', () => fixture(async root => {
  const x = await setup(root);
  const draft = newCinematic();
  draft.title = 'Quai animé';
  draft.shots[0].background.asset = 'library://quai.gif';
  x.p.cinematics!.push(draft);
  const preview = await planCampaign(x.p, x.library);
  assert.equal(preview.check.films, 1);
  x.doc.shots[0].background.asset = 'library://Quai.GIF';
  const source = path.join(x.library, 'Quai.GIF');
  await fs.writeFile(source, SAMPLE_GIF);
  await assert.rejects(planCampaign(x.p, x.library, x.game), /Mets à jour le lecteur/);
  const addon = path.join(x.game, 'addons', 'lunaria_cinematics');
  await fs.mkdir(addon, { recursive: true });
  await fs.writeFile(path.join(addon, 'CinematicGif.gd'), 'extends RefCounted');
  await fs.writeFile(source, SAMPLE_GIF.subarray(0, -4));
  await assert.rejects(planCampaign(x.p, x.library, x.game), /Décor GIF illisible/);
  await fs.writeFile(source, SAMPLE_GIF);
  const result = await publishCampaign(x.p, x.game, x.library);
  const published = JSON.parse(await fs.readFile(result.path, 'utf8'));
  const movie = JSON.parse(await fs.readFile(path.join(x.game, published.campaign.cinematics[0].file), 'utf8'));
  assert.equal(movie.shots[0].background.asset, 'library://Quai.gif');
  assert.deepEqual(await fs.readFile(path.join(x.game, 'LunariaArtLibrary', 'Quai.gif')), SAMPLE_GIF);
  assert.equal(x.doc.shots[0].background.asset, 'library://Quai.GIF');
}));

test('publication stops at the marker and does not require future-only level or film media',()=>fixture(async root=>{
 const x=await setup(root),c=x.p.campaign!,future=newCinematic();
 future.title='Suite en préparation';future.shots[0].background.asset='library://future-missing.png';
 x.p.cinematics=[x.doc,future];
 c.cinematics.push({id:'future_film',title:future.title,file:'future.json',documentId:future.id});
 c.steps.splice(2,0,{id:'playable_end',kind:'end'});
 c.steps.push({id:'future_step',kind:'cinematic',cinematicId:'future_film',skippable:true});
 x.p.levels[1].terrainImage='library://future-terrain-missing.png';
 const before=structuredClone(x.p),result=await publishCampaign(x.p,x.game,x.library),published=JSON.parse(await fs.readFile(result.path,'utf8'));
 assert.deepEqual(x.p,before);assert.equal(result.levels,1);assert.equal(result.films,1);
 assert.deepEqual(published.campaign.steps.map((s:CampaignStep)=>s.kind),['cinematic','level','end']);
 assert.equal(published.campaign.cinematics[0].id,'film_intro');
 assert.ok((await planCampaign(x.p,x.library)).check.warnings.some(s=>s.includes('après la fin actuelle')));
}));
test('publication includes range music and event sounds and refuses a missing audio asset',()=>fixture(async root=>{
 const x=await setup(root),shot=x.doc.shots[0];
 const settings={volume:.6,loop:true,fadeIn:1,fadeOut:2};
 x.doc.musicTracks=[{...settings,id:'music',asset:'library://song.ogg',startShotId:shot.id,endShotId:shot.id}];
 shot.sounds=[{...settings,id:'cue',asset:'library://cue.wav',loop:false,event:'shot_start',targetId:'',delay:.2,duration:1}];
 x.p.cinematics=[x.doc];
 await fs.writeFile(path.join(x.library,'song.ogg'),'music fixture');await fs.writeFile(path.join(x.library,'cue.wav'),'sound fixture');
 const result=await publishCampaign(x.p,x.game,x.library);assert.equal(result.assets,3);
 const published=JSON.parse(await fs.readFile(x.content,'utf8'));
 const film=JSON.parse(await fs.readFile(path.join(x.game,published.campaign.cinematics[0].file),'utf8'));
 assert.deepEqual(film.musicTracks,x.doc.musicTracks);assert.deepEqual(film.shots[0].sounds,shot.sounds);
 assert.equal(await fs.readFile(path.join(x.game,'LunariaArtLibrary/song.ogg'),'utf8'),'music fixture');
 assert.equal(await fs.readFile(path.join(x.game,'LunariaArtLibrary/cue.wav'),'utf8'),'sound fixture');
 await fs.unlink(path.join(x.library,'cue.wav'));await assert.rejects(planCampaign(x.p,x.library),/Ressource introuvable/);
}));
test('publication copies both terrain states and rejects a missing restored background',()=>fixture(async root=>{
 const x=await setup(root);x.p.levels[0].terrainImage='library://terrain.png';
 x.p.levels[0].restoredTerrainImage='library://restored.png';
 await fs.writeFile(path.join(x.library,'terrain.png'),PIXEL_PNG);
 await fs.writeFile(path.join(x.library,'restored.png'),PIXEL_PNG);
 const result=await publishCampaign(x.p,x.game,x.library);
 assert.equal(result.assets,3);
 const published=JSON.parse(await fs.readFile(x.content,'utf8'));
 assert.equal(published.levels[0].terrainImage,'library://terrain.png');
 assert.equal(published.levels[0].restoredTerrainImage,'library://restored.png');
 assert.deepEqual(await fs.readFile(path.join(x.game,'LunariaArtLibrary/terrain.png')),PIXEL_PNG);
 assert.deepEqual(await fs.readFile(path.join(x.game,'LunariaArtLibrary/restored.png')),PIXEL_PNG);
 await fs.unlink(path.join(x.library,'restored.png'));
 await assert.rejects(planCampaign(x.p,x.library),/Ressource introuvable/);
}));
test('publication is complete, shares repeated images, keeps backup and leaves sources untouched',()=>fixture(async root=>{const x=await setup(root),r=await publishCampaign(x.p,x.game,x.library);assert.equal(r.path,x.content);assert.equal(r.films,1);const pub=JSON.parse(await fs.readFile(x.content,'utf8'));assert.deepEqual(errors(pub),[]);assert.equal(await fs.readFile(x.content+'.bak','utf8'),'{"old":true}');assert.ok(await fs.stat(path.join(x.game,pub.campaign.cinematics[0].file)));assert.equal((await fs.readdir(path.join(x.game,'content/cinematics/studio'))).length,1);assert.equal((await fs.readdir(path.join(x.game,'LunariaArtLibrary'))).length,1);assert.equal(x.p.campaign!.cinematics[0].file,'intro.json');assert.equal(JSON.parse(await fs.readFile(path.join(x.movies,'intro.json'),'utf8')).id,'cin_intro');}));
test('embedded cinematic with a thought bubble round-trips and publishes without its original file', () => fixture(async root => {
  const x = await setup(root);
  const thought = newBubble(null, 'thought');
  x.doc.shots[0].bubbles.push(thought);
  const documentPath = path.join(root, 'lunaria.game.json');
  const documents = new GameDocuments(x.profile);
  await documents.save(x.p, '', documentPath);
  const reopened = (await documents.open(documentPath)).project;
  assert.deepEqual(reopened.cinematics, [x.doc]);
  await fs.rm(x.movies, { recursive: true });
  const before = await fs.readFile(documentPath, 'utf8');
  const result = await publishCampaign(reopened, x.game, x.library);
  assert.equal(result.films, 1);
  const published = JSON.parse(await fs.readFile(x.content, 'utf8'));
  assert.equal(published.cinematics, undefined);
  assert.equal(await fs.readFile(documentPath, 'utf8'), before);
  const movie = JSON.parse(await fs.readFile(path.join(x.game, published.campaign.cinematics[0].file), 'utf8'));
  assert.equal(movie.shots[0].bubbles[0].kind, 'thought');
  assert.deepEqual(movie.shots[0].bubbles[0].tail, thought.tail);
}));
test('a project cannot save a linked cinematic missing from its JSON',()=>fixture(async root=>{const x=await setup(root),documents=new GameDocuments(x.profile);x.p.cinematics=[];await assert.rejects(documents.save(x.p,'',path.join(root,'incomplete.game.json')),/intégrée/);}));
test('republication of identical content is deterministic and non-duplicating',()=>fixture(async root=>{const x=await setup(root);await publishCampaign(x.p,x.game,x.library);const first=await fs.readFile(x.content,'utf8');await publishCampaign(x.p,x.game,x.library);assert.equal(await fs.readFile(x.content,'utf8'),first);assert.equal((await fs.readdir(path.join(x.game,'content/cinematics/studio'))).length,1);}));
test('Studio categories do not change the published cinematic',()=>fixture(async root=>{const x=await setup(root);x.p.cinematics=[x.doc];const first=await planCampaign(x.p,x.library);x.doc.category='Chapitre final';const second=await planCampaign(x.p,x.library);assert.equal(second.project.campaign!.cinematics[0].file,first.project.campaign!.cinematics[0].file);const published=second.files.find(file=>file.relative===second.project.campaign!.cinematics[0].file);assert.equal(JSON.parse(published!.text!).category,undefined);}));
test('archived steps leave the next publication while authoring content survives a save', () => fixture(async root => {
  const { p, doc, content, game, library, profile } = await setup(root);
  await fs.writeFile(path.join(game, 'content/design/game-project.schema.json'), JSON.stringify(GAME_SCHEMA));
  await publishCampaign(p, game, library);
  const catalog = await fs.readFile(content);
  const filmFile = path.join(game, JSON.parse(catalog.toString()).campaign.cinematics[0].file);

  setContentArchived(p, 'cinematics', doc.id, true);
  setContentArchived(p, 'levels', p.levels[0].id, true);
  const file = path.join(root, 'archive.game.json');
  const documents = new GameDocuments(profile);
  await documents.save(p, '', file);
  const reopened = (await documents.open(file)).project;
  assert.deepEqual(reopened.contentArchives, { cinematics: [doc.id], levels: [p.levels[0].id] });
  assert.deepEqual(reopened.levels, p.levels);
  assert.deepEqual(reopened.cinematics, p.cinematics);
  assert.equal(reopened.campaign!.steps.some(step => step.kind === 'cinematic'), false);

  const result = await publishCampaign(reopened, game, library);
  assert.equal(result.films, 0);
  assert.equal(result.cleanedOrphans, 1);
  const published = JSON.parse(await fs.readFile(content, 'utf8'));
  assert.equal(published.contentArchives, undefined);
  assert.deepEqual(published.levels.map((level: { id: string }) => level.id), p.levels.slice(1).map(level => level.id));
  assert.deepEqual(published.campaign.cinematics, []);
  await assert.rejects(fs.stat(filmFile), { code: 'ENOENT' });
}));
test('campaign archive helpers count, list placement/references, and withdraw steps without deleting content', () => fixture(async root => {
  const { p, doc, library } = await setup(root);
  const spareFilm = newCinematic();
  spareFilm.id = 'cin_spare';
  spareFilm.title = 'Réserve film';
  p.cinematics!.push(spareFilm);
  p.campaign!.cinematics.push({ ...p.campaign!.cinematics[0], id: 'film_intro_alias', file: 'intro-alias.json' });
  const spareLevel = p.levels[1];
  p.campaign!.steps = [
    p.campaign!.steps[0],
    { id: 'step_level_0', kind: 'level', levelId: p.levels[0].id },
    { id: 'step_end', kind: 'end' },
    { id: 'step_intro_repeat', kind: 'cinematic', cinematicId: 'film_intro_alias', skippable: true },
  ];
  p.levels[0].events = [{
    id: 'evt_film',
    name: 'Déclencheur',
    enabled: true,
    trigger: { kind: 'level_start', value: 0, ref: '' },
    conditions: [],
    once: true,
    cooldown: 0.1,
    maxExecutions: 1,
    actions: [{ type: 'cinematic', delay: 0, cinematicId: 'film_intro', skippable: true }],
  }];
  setContentArchived(p, 'cinematics', doc.id, true);
  setContentArchived(p, 'cinematics', spareFilm.id, true);
  setContentArchived(p, 'levels', spareLevel.id, true);

  assert.deepEqual(countArchivedContent(p), { cinematics: 2, levels: 1, total: 3 });
  assert.deepEqual(p.campaign!.steps.map(step => step.id), ['step_level_0', 'step_end']);
  assert.equal(p.campaign!.cinematics[0].documentId, doc.id);
  assert.equal((await planCampaign(p, library)).check.films, 1);

  const entries = listCampaignArchiveEntries(p);
  const introEntry = entries.find(entry => entry.kind === 'cinematics' && entry.id === doc.id)!;
  const firstLevelEntry = entries.find(entry => entry.kind === 'levels' && entry.id === p.levels[0].id)!;
  const spareFilmEntry = entries.find(entry => entry.kind === 'cinematics' && entry.id === spareFilm.id)!;
  const spareLevelEntry = entries.find(entry => entry.kind === 'levels' && entry.id === spareLevel.id)!;

  assert.equal(entries[0].id, p.levels[0].id);
  assert.deepEqual(introEntry.stepIndices, []);
  assert.equal(introEntry.afterEnd, false);
  assert.equal(introEntry.archived, true);
  assert.deepEqual(introEntry.externalReferences, [`${p.levels[0].title} / Déclencheur`]);
  assert.deepEqual(firstLevelEntry.stepIndices, [0]);
  assert.equal(firstLevelEntry.archived, false);
  assert.deepEqual(spareFilmEntry.stepIndices, []);
  assert.equal(spareFilmEntry.archived, true);
  assert.deepEqual(spareLevelEntry.stepIndices, []);
  assert.equal(spareLevelEntry.archived, true);

  setContentArchived(p, 'cinematics', doc.id, false);
  assert.deepEqual(p.campaign!.steps.map(step => step.id), ['step_level_0', 'step_end']);
  assert.equal(removeContentFromCampaign(p, 'cinematics', doc.id), 0);
  assert.equal(removeContentFromCampaign(p, 'levels', p.levels[0].id), 1);
  assert.equal(p.campaign!.steps.length, 1);
  assert.equal(p.campaign!.steps[0].kind, 'end');
  assert.equal(p.cinematics!.some(film => film.id === doc.id), true);
  assert.equal(p.levels.some(level => level.id === p.levels[0].id), true);
  assert.deepEqual(countArchivedContent(p), { cinematics: 1, levels: 1, total: 2 });
}));
test('an existing archive on the last placed level opens and saves with an empty campaign', () => fixture(async root => {
  const { p, doc, library, profile } = await setup(root);
  const lastLevel = p.levels[0];
  p.campaign!.steps = p.campaign!.steps.filter(step => step.kind === 'cinematic' || step.kind === 'level' && step.levelId === lastLevel.id);
  p.contentArchives = { cinematics: [doc.id], levels: [lastLevel.id] };
  const file = path.join(root, 'existing.game.json');
  const source = JSON.stringify(p);
  await fs.writeFile(file, source);
  const documents = new GameDocuments(profile);
  const opened = await documents.open(file);
  assert.deepEqual(opened.project.campaign!.steps, []);
  assert.equal(await fs.readFile(file, 'utf8'), source);
  await assert.rejects(planCampaign(opened.project, library), /Ajoute au moins un niveau/);

  setContentArchived(opened.project, 'levels', lastLevel.id, false);
  await documents.save(opened.project, opened.token);
  const reopened = (await documents.open(file)).project;
  assert.deepEqual(reopened.campaign!.steps, []);
  assert.deepEqual(reopened.contentArchives, { cinematics: [doc.id], levels: [] });
  assert.equal(reopened.levels.length, p.levels.length);
}));
test('changing a film updates its readable canonical file in place without leaving orphan blobs',()=>fixture(async root=>{
 const x=await setup(root);
 await publishCampaign(x.p,x.game,x.library);
 const first=JSON.parse(await fs.readFile(x.content,'utf8')).campaign.cinematics[0].file;
 assert.equal(first,'content/cinematics/studio/film_intro.cinematic.json');
 x.doc.title='Nouveau titre';
 const next=await publishCampaign(x.p,x.game,x.library);
 assert.equal(next.diff.filmsUpdated,1);
 const second=JSON.parse(await fs.readFile(x.content,'utf8')).campaign.cinematics[0].file;
 assert.equal(second,first);
 assert.equal(JSON.parse(await fs.readFile(path.join(x.game,second),'utf8')).title,'Nouveau titre');
 assert.deepEqual(await fs.readdir(path.join(x.game,'content/cinematics/studio')),['film_intro.cinematic.json']);
}));
test('missing film aborts before any active content write',()=>fixture(async root=>{const x=await setup(root);x.p.cinematics=[];await assert.rejects(publishCampaign(x.p,x.game,x.library),/absente du projet/);assert.equal(await fs.readFile(x.content,'utf8'),'{"old":true}');}));
test('invalid film aborts without publishing',()=>fixture(async root=>{const x=await setup(root);x.p.cinematics=[{} as any];await assert.rejects(publishCampaign(x.p,x.game,x.library));assert.equal(await fs.readFile(x.content,'utf8'),'{"old":true}');}));
test('missing asset aborts before writes',()=>fixture(async root=>{const x=await setup(root);await fs.unlink(path.join(x.library,'decor.png'));await assert.rejects(publishCampaign(x.p,x.game,x.library),/Ressource/);assert.equal(await fs.readFile(x.content,'utf8'),'{"old":true}');}));
test('changed image updates atomically at its canonical path and second publish is up to date',()=>fixture(async root=>{
 const x=await setup(root);x.p.cinematics=[x.doc];x.p.levels[0].terrainImage='library://decor.png';
 x.p.levels[0].restoredTerrainImage='library://decor.png';
 x.p.levels[0].title='library://decor.png';x.doc.title='library://decor.png';
 await publishCampaign(x.p,x.game,x.library);
 const before=await fs.readFile(x.content,'utf8');
 const changed=Buffer.concat([PIXEL_PNG,Buffer.from('updated image')]);await fs.writeFile(path.join(x.library,'decor.png'),changed);
 const author=JSON.stringify(x.p),sourceFilm=await fs.readFile(path.join(x.movies,'intro.json'),'utf8');
 const preflight=await planCampaign(x.p,x.library,x.game);
 assert.equal(preflight.upToDate,false);
 assert.equal(preflight.diff.assetsUpdated,1);
 assert.equal(preflight.project.levels[0].terrainImage,'library://decor.png');
 assert.equal(await fs.readFile(x.content,'utf8'),before);
 assert.deepEqual(await fs.readFile(path.join(x.game,'LunariaArtLibrary/decor.png')),PIXEL_PNG);
 const applied=await applyCampaignPlan(preflight,x.game);
 assert.equal(applied.diff.assetsUpdated,1);
 const published=JSON.parse(await fs.readFile(x.content,'utf8')),film=JSON.parse(await fs.readFile(path.join(x.game,published.campaign.cinematics[0].file),'utf8'));
 assert.equal(published.levels[0].terrainImage,'library://decor.png');
 assert.equal(published.levels[0].restoredTerrainImage,'library://decor.png');
 assert.equal(published.balance.plants[0].visual.sprite.asset,'library://decor.png');
 assert.equal(film.shots[0].background.asset,'library://decor.png');
 assert.equal(published.levels[0].title,'library://decor.png');assert.equal(film.title,'library://decor.png');
 assert.deepEqual(await fs.readFile(path.join(x.game,'LunariaArtLibrary/decor.png')),changed);
 assert.equal(await fs.readFile(x.content+'.bak','utf8'),before);
 assert.equal(JSON.stringify(x.p),author);assert.equal(await fs.readFile(path.join(x.movies,'intro.json'),'utf8'),sourceFilm);
 assert.deepEqual(await fs.readFile(path.join(x.library,'decor.png')),changed);
 await assert.rejects(fs.stat(path.join(x.game,'LunariaArtLibrary/studio_versions')),{code:'ENOENT'});
 const secondPlan=await planCampaign(x.p,x.library,x.game);
 assert.equal(secondPlan.upToDate,true);
 assert.equal(secondPlan.diff.assetsUnchanged,1);
 assert.equal(secondPlan.diff.contentChanged,false);
}));
test('changed audio updates atomically at its canonical path for cinematic cues and presentation catalogue',()=>fixture(async root=>{
 const x=await setup(root),ref='library://song.ogg';x.p.cinematics=[x.doc];
 x.doc.shots[0].audio={asset:ref,volume:1,loop:true};
 x.p.presentation!.audio=[{id:'song',name:'Song',asset:ref,bus:'music',volume:1,loop:true,pitchVariation:0,maxInstances:1}];
 await fs.writeFile(path.join(x.library,'song.ogg'),'old audio');await publishCampaign(x.p,x.game,x.library);
 await fs.writeFile(path.join(x.library,'song.ogg'),'new audio');
 const result=await publishCampaign(x.p,x.game,x.library);
 assert.equal(result.diff.assetsUpdated,1);
 const published=JSON.parse(await fs.readFile(x.content,'utf8')),film=JSON.parse(await fs.readFile(path.join(x.game,published.campaign.cinematics[0].file),'utf8'));
 assert.equal(published.presentation.audio[0].asset,ref);
 assert.equal(film.shots[0].audio.asset,ref);assert.equal(x.doc.shots[0].audio.asset,ref);
 assert.equal(await fs.readFile(path.join(x.game,'LunariaArtLibrary/song.ogg'),'utf8'),'new audio');
}));
test('orphan Studio films and legacy studio_versions assets are reported in diff and cleaned after commit',()=>fixture(async root=>{
 const x=await setup(root);
 await publishCampaign(x.p,x.game,x.library);
 const orphanFilm=path.join(x.game,'content/cinematics/studio/dead_hash.cinematic.json');
 const versionedDir=path.join(x.game,'LunariaArtLibrary/studio_versions');
 const orphanImg=path.join(versionedDir,'dead_hash.png');
 await fs.mkdir(versionedDir,{recursive:true});
 await fs.writeFile(orphanFilm,'{"obsolete":true}');
 await fs.writeFile(orphanFilm+'.import','import-meta');
 await fs.writeFile(orphanImg,'legacy-bytes');
 await fs.writeFile(orphanImg+'.import','import-meta');
 const plan=await planCampaign(x.p,x.library,x.game);
 assert.equal(plan.upToDate,false);
 assert.equal(plan.diff.orphanFilms,1);
 assert.equal(plan.diff.orphanVersionedAssets,1);
 const keepResult=await applyCampaignPlan(plan,x.game,{pruneOrphans:false});
 assert.equal(keepResult.cleanedOrphans,0);
 assert.ok(await fs.stat(orphanFilm));
 assert.ok(await fs.stat(orphanImg));
 const cleanResult=await applyCampaignPlan(plan,x.game,{pruneOrphans:true});
 assert.equal(cleanResult.cleanedOrphans,2);
 await assert.rejects(fs.stat(orphanFilm),{code:'ENOENT'});
 await assert.rejects(fs.stat(orphanFilm+'.import'),{code:'ENOENT'});
 await assert.rejects(fs.stat(orphanImg),{code:'ENOENT'});
 await assert.rejects(fs.stat(orphanImg+'.import'),{code:'ENOENT'});
 await assert.rejects(fs.stat(versionedDir),{code:'ENOENT'});
}));
test('failed commit rolls back overwritten media, created files and preserves orphans',()=>fixture(async root=>{
 const x=await setup(root);await publishCampaign(x.p,x.game,x.library);
 const before=await fs.readFile(x.content,'utf8');
 const orphanFilm=path.join(x.game,'content/cinematics/studio/orphan.cinematic.json');
 await fs.writeFile(orphanFilm,'{"keep":true}');
 await fs.unlink(x.content+'.bak');await fs.mkdir(x.content+'.bak');
 await fs.writeFile(path.join(x.library,'decor.png'),Buffer.concat([PIXEL_PNG,Buffer.from('changed')]));
 x.p.levels[0].terrainImage='library://new_terrain.png';
 await fs.writeFile(path.join(x.library,'new_terrain.png'),PIXEL_PNG);
 await assert.rejects(publishCampaign(x.p,x.game,x.library));
 assert.equal(await fs.readFile(x.content,'utf8'),before);
 assert.deepEqual(await fs.readFile(path.join(x.game,'LunariaArtLibrary/decor.png')),PIXEL_PNG);
 await assert.rejects(fs.stat(path.join(x.game,'LunariaArtLibrary/new_terrain.png')),{code:'ENOENT'});
 assert.ok(await fs.stat(orphanFilm));
 await assert.rejects(fs.stat(path.join(x.game,'.lunaria-campaign-publish.lock')),{code:'ENOENT'});
}));
test('pure compiler sanitizes readable movie paths and avoids Windows reserved names',()=>{
 const used=new Set<string>();
 assert.equal(publishedMoviePath('film_intro',used),'content/cinematics/studio/film_intro.cinematic.json');
 assert.equal(publishedMoviePath('FILM_INTRO',used),'content/cinematics/studio/FILM_INTRO_2.cinematic.json');
 assert.equal(publishedMoviePath('con',used),'content/cinematics/studio/film.cinematic.json');
 assert.equal(publishedMoviePath('Été / 01!',used),'content/cinematics/studio/Ete_01.cinematic.json');
 const compiled=compilePublishedCampaign(fixturePresentation(project(),'library://decor.png'));
 assert.equal(compiled.project.levels.length,40);
 assert.equal(compiled.project.cinematics,undefined);
});
test('symlinked source asset escaping library is refused',t=>fixture(async root=>{const x=await setup(root);await fs.unlink(path.join(x.library,'decor.png'));await fs.writeFile(path.join(root,'private.png'),'secret');if(!await symlinkOrSkip(t,path.join(root,'private.png'),path.join(x.library,'decor.png')))return;await assert.rejects(publishCampaign(x.p,x.game,x.library),/Ressource/);}));
test('symlinked target folder is refused even if it is internal',t=>fixture(async root=>{const x=await setup(root);await fs.mkdir(path.join(x.game,'other'));if(!await symlinkOrSkip(t,path.join(x.game,'other'),path.join(x.game,'LunariaArtLibrary'),'dir'))return;await assert.rejects(publishCampaign(x.p,x.game,x.library),/non régulière/);assert.equal(await fs.readFile(x.content,'utf8'),'{"old":true}');}));
test('publication rejects old engine and existing publication lock',()=>fixture(async root=>{const x=await setup(root);await fs.writeFile(path.join(x.game,'.lunaria-campaign-publish.lock'),'other publisher');await assert.rejects(publishCampaign(x.p,x.game,x.library),/publication/);await fs.unlink(path.join(x.game,'.lunaria-campaign-publish.lock'));await fs.unlink(path.join(x.game,'app/controllers/campaign_flow.gd'));await assert.rejects(publishCampaign(x.p,x.game,x.library),/V1.10/);}));
test('level-only campaign needs no movie folder but still publishes its presentation library',()=>fixture(async root=>{const x=await setup(root);const p=fixturePresentation(project(),'library://decor.png');const r=await publishCampaign(p,x.game,x.library);assert.equal(r.films,0);assert.equal(r.assets,1);assert.equal(r.levels,40);}));

test('two source files containing the same cinematic share a catalog entry and preserve distinct steps',()=>fixture(async root=>{const x=await setup(root);await fs.copyFile(path.join(x.movies,'intro.json'),path.join(x.movies,'copy.json'));x.p.campaign!.cinematics.push({id:'film_copy',title:'Copie',file:'copy.json',documentId:x.doc.id});x.p.campaign!.steps.push({id:'step_copy',kind:'cinematic',cinematicId:'film_copy',skippable:false});const r=await planCampaign(x.p,x.library);assert.equal(r.check.films,1);assert.equal(r.check.steps,43);assert.equal(r.project.campaign!.steps.at(-1)!.kind,'cinematic');assert.equal((r.project.campaign!.steps.at(-1) as any).cinematicId,'film_intro');assert.equal(x.p.campaign!.cinematics.length,2);assert.equal(r.check.assets,1);}));
