import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getUserInitials,
  computeAdminArchiveSummary,
  filterAdminSpecies,
  filterAdminQuizQuestions,
  formatAdminRelativeDate,
  formatAdminDateTime,
  normalizeAdminTheme,
  getNextAdminTheme,
  getAdminThemeToggleMeta,
} from './admin-logic.js';

test('getUserInitials derives crisp initials from names and emails', () => {
  assert.equal(getUserInitials('Elena Santos'), 'ES');
  assert.equal(getUserInitials('Administrator'), 'AD');
  assert.equal(getUserInitials('admin@bantayibon.com'), 'AD');
  assert.equal(getUserInitials(''), 'AD');
});

test('computeAdminArchiveSummary computes draft counts and published ratio safely', () => {
  const summary = computeAdminArchiveSummary({
    publishedSpecies: 18,
    totalSpecies: 24,
    totalConservation: 6,
    totalContacts: 8,
    totalLaws: 4,
    totalHelp: 10,
  });
  assert.equal(summary.publishedSpecies, 18);
  assert.equal(summary.draftSpecies, 6);
  assert.equal(summary.publishedRatio, 75);
  assert.equal(summary.totalLibraryItems, 28);

  const empty = computeAdminArchiveSummary({ publishedSpecies: null, totalSpecies: null });
  assert.equal(empty.publishedSpecies, 0);
  assert.equal(empty.draftSpecies, 0);
  assert.equal(empty.publishedRatio, 0);
});

test('filterAdminSpecies and filterAdminQuizQuestions filter across search, status, and publish state', () => {
  const species = [
    { id: '1', common_name: 'Philippine Eagle', scientific_name: 'Pithecophaga jefferyi', conservation_status: 'Critically Endangered', habitat: 'Rainforest', is_published: true },
    { id: '2', common_name: 'Cebu Flowerpecker', scientific_name: 'Dicaeum quadricolor', conservation_status: 'Critically Endangered', habitat: 'Limestone forest', is_published: false },
    { id: '3', common_name: 'Rufous Hornbill', scientific_name: 'Buceros hydrocorax', conservation_status: 'Vulnerable', habitat: 'Canopy', is_published: true },
  ];

  assert.equal(filterAdminSpecies(species, { statusFilter: 'Critically Endangered' }).length, 2);
  assert.equal(filterAdminSpecies(species, { statusFilter: 'Critically Endangered', publishFilter: 'draft' }).length, 1);
  assert.equal(filterAdminSpecies(species, { searchTerm: 'buceros' })[0].id, '3');

  const questions = [
    { id: 'q1', question_text: 'Where does the Philippine Eagle nest?', difficulty: 'easy', is_active: true },
    { id: 'q2', question_text: 'Which Republic Act protects wildlife?', difficulty: 'hard', is_active: false },
  ];

  assert.equal(filterAdminQuizQuestions(questions, { diffFilter: 'easy' }).length, 1);
  assert.equal(filterAdminQuizQuestions(questions, { activeFilter: 'inactive' })[0].id, 'q2');
  assert.equal(filterAdminQuizQuestions(questions, { searchTerm: 'eagle' }).length, 1);
});

test('date formatters handle valid and invalid timestamps cleanly', () => {
  assert.equal(formatAdminRelativeDate(''), 'Unavailable');
  assert.equal(formatAdminRelativeDate('not-a-date'), 'Unavailable');
  assert.ok(formatAdminRelativeDate('2026-11-28T10:00:00Z').includes('2026'));
  assert.ok(formatAdminDateTime('2026-11-28T10:00:00Z').includes('2026'));
});

test('admin theme helpers normalize, toggle, and describe light/dark states', () => {
  assert.equal(normalizeAdminTheme(null), 'dark');
  assert.equal(normalizeAdminTheme('dusk'), 'dark');
  assert.equal(normalizeAdminTheme('light'), 'light');
  assert.equal(normalizeAdminTheme('day'), 'light');
  assert.equal(getNextAdminTheme('dark'), 'light');
  assert.equal(getNextAdminTheme('light'), 'dark');

  const darkMeta = getAdminThemeToggleMeta('dark');
  assert.equal(darkMeta.fullLabel, 'Dark Mode');
  assert.equal(darkMeta.ariaLabel, 'Switch to Light mode');
  assert.equal(darkMeta.ariaPressed, 'true');

  const lightMeta = getAdminThemeToggleMeta('light');
  assert.equal(lightMeta.fullLabel, 'Light Mode');
  assert.equal(lightMeta.ariaLabel, 'Switch to Dark mode');
  assert.equal(lightMeta.ariaPressed, 'false');
});
