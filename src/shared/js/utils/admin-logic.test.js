import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_ADMIN_SPECIES_STATUSES,
  resolveAdminSpeciesFormStatus,
  getUserInitials,
  computeAdminArchiveSummary,
  filterAdminSpecies,
  filterAdminQuizQuestions,
  formatAdminRelativeDate,
  formatAdminDateTime,
  normalizeAdminTheme,
  getNextAdminTheme,
  getAdminThemeToggleMeta,
  buildTrendBuckets,
  formatSpeciesOptionLabel,
  filterSpeciesOptions,
  findSpeciesById,
  buildQuizQuestionSavePayload,
  pickRandomOptionIndex,
  applySpeciesToQuizOptions,
  isAdminAccount,
  filterRegularUsers,
  countRegularRegisteredUsers,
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

test('species status helpers limit form options to 4 statuses and filter abbreviated DB values', () => {
  assert.deepEqual(ALLOWED_ADMIN_SPECIES_STATUSES, [
    'Critically Endangered',
    'Endangered',
    'Vulnerable',
    'Near Threatened',
  ]);
  assert.equal(ALLOWED_ADMIN_SPECIES_STATUSES.includes('Least Concern'), false);

  assert.equal(resolveAdminSpeciesFormStatus('cr'), 'Critically Endangered');
  assert.equal(resolveAdminSpeciesFormStatus('Vulnerable'), 'Vulnerable');
  assert.equal(resolveAdminSpeciesFormStatus('Least Concern'), 'Endangered');
  assert.equal(resolveAdminSpeciesFormStatus(''), 'Endangered');

  const mixedSpecies = [
    { id: '1', common_name: 'Eagle', conservation_status: 'CR', is_published: true },
    { id: '2', common_name: 'Hornbill', conservation_status: 'Vulnerable', is_published: true },
  ];
  assert.equal(filterAdminSpecies(mixedSpecies, { statusFilter: 'Critically Endangered' }).length, 1);
});

test('buildTrendBuckets strictly excludes future dates across monthly, daily, weekly, and yearly periods', () => {
  const fixedNow = new Date('2026-12-05T12:00:00Z');

  const usersWithFuture = [
    { id: 'past-1', created_at: '2026-10-15T08:00:00Z' },
    { id: 'past-2', created_at: '2026-12-03T23:14:00Z' },
    { id: 'future-tomorrow', created_at: '2026-12-06T09:00:00Z' },
    { id: 'future-next-month', created_at: '2027-01-10T10:00:00Z' },
    { id: 'future-next-year', created_at: '2028-05-20T12:00:00Z' },
  ];

  // 1. Monthly test: must end strictly on current month (Dec 2026), no future months (Jan 2027+)
  const monthly = buildTrendBuckets(usersWithFuture, 'monthly', fixedNow);
  assert.ok(monthly.length >= 3);
  const lastMonthly = monthly[monthly.length - 1];
  assert.equal(lastMonthly.key, '2026-12');
  assert.ok(lastMonthly.label.includes('Dec 2026'));
  assert.equal(lastMonthly.count, 1); // Only past-2, not future-tomorrow or later
  for (const b of monthly) {
    const [y, m] = b.key.split('-').map(Number);
    assert.ok(y < 2026 || (y === 2026 && m <= 12), `Future month leaked: ${b.key}`);
    assert.ok(!b.label.includes('2027'));
    assert.ok(!b.label.includes('2028'));
  }

  // 2. Daily test: must end strictly on today (Dec 5, 2026), never tomorrow (Dec 6) or beyond
  const daily = buildTrendBuckets(usersWithFuture, 'daily', fixedNow);
  assert.equal(daily.length, 7);
  const lastDaily = daily[daily.length - 1];
  assert.equal(lastDaily.key, '2026-12-05');
  assert.ok(lastDaily.label.includes('Dec 5'));
  for (const b of daily) {
    const [y, m, d] = b.key.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    assert.ok(dt.getTime() <= new Date(2026, 11, 5).getTime(), `Future day leaked: ${b.key}`);
    assert.notEqual(b.key, '2026-12-06');
  }

  // 3. Weekly test: must end strictly today, never next week
  const weekly = buildTrendBuckets(usersWithFuture, 'weekly', fixedNow);
  assert.equal(weekly.length, 4);
  const lastWeekly = weekly[weekly.length - 1];
  assert.ok(lastWeekly.label.includes('Dec 5'));

  // 4. Yearly test: must end strictly on current year (2026), never 2027 or 2028
  const yearly = buildTrendBuckets(usersWithFuture, 'yearly', fixedNow);
  assert.deepEqual(yearly.map((b) => b.key), ['2024', '2025', '2026']);
  const lastYearly = yearly[yearly.length - 1];
  assert.equal(lastYearly.key, '2026');
  assert.equal(lastYearly.count, 2); // past-1 and past-2 only
  for (const b of yearly) {
    assert.ok(Number(b.key) <= 2026, `Future year leaked: ${b.key}`);
  }
});

test('species dropdown helpers sort, filter dynamically, format labels, and look up by ID', () => {
  const species = [
    { id: 'sp-2', common_name: 'Sulu Hornbill', scientific_name: 'Anthracoceros montani', conservation_status: 'Critically Endangered', is_published: true },
    { id: 'sp-1', common_name: 'Cebu Flowerpecker', scientific_name: 'Dicaeum quadricolor', conservation_status: 'Critically Endangered', is_published: false },
    { id: 'sp-3', common_name: 'Philippine Eagle', scientific_name: 'Pithecophaga jefferyi', conservation_status: 'Critically Endangered', is_published: true },
  ];

  // Unfiltered sorted alphabetically by common_name
  const allSorted = filterSpeciesOptions(species, '');
  assert.deepEqual(allSorted.map((s) => s.id), ['sp-1', 'sp-3', 'sp-2']);

  // Dynamic filtering by common_name and scientific_name
  assert.deepEqual(filterSpeciesOptions(species, 'eagle').map((s) => s.id), ['sp-3']);
  assert.deepEqual(filterSpeciesOptions(species, 'dicaeum').map((s) => s.id), ['sp-1']);
  assert.deepEqual(filterSpeciesOptions(species, '   HORNBILL  ').map((s) => s.id), ['sp-2']);
  assert.deepEqual(filterSpeciesOptions(species, 'nonexistent-bird'), []);

  // Formatting label
  const formatted = formatSpeciesOptionLabel(species[2]);
  assert.equal(formatted.commonName, 'Philippine Eagle');
  assert.equal(formatted.scientificName, 'Pithecophaga jefferyi');
  assert.equal(formatted.displayText, 'Philippine Eagle (Pithecophaga jefferyi)');
  assert.equal(formatted.isPublished, true);
  assert.equal(formatSpeciesOptionLabel(species[1]).isPublished, false);

  // Lookup by ID
  assert.equal(findSpeciesById(species, 'sp-3')?.common_name, 'Philippine Eagle');
  assert.equal(findSpeciesById(species, null), null);
  assert.equal(findSpeciesById(species, 'missing-id'), null);
});

test('buildQuizQuestionSavePayload handles optional nullable species_id cleanly', () => {
  const withSpecies = buildQuizQuestionSavePayload({
    questionText: '  What is the national bird? ',
    questionType: 'multiple_choice',
    difficulty: 'easy',
    speciesId: 'a0000000-0000-0000-0000-000000000001',
    isActive: true,
    explanation: '  Declared in 1995.  ',
  });
  assert.equal(withSpecies.species_id, 'a0000000-0000-0000-0000-000000000001');
  assert.equal(withSpecies.question_text, 'What is the national bird?');
  assert.equal(withSpecies.explanation, 'Declared in 1995.');

  const generalQuestion = buildQuizQuestionSavePayload({
    questionText: 'Which Republic Act protects wildlife?',
    questionType: 'multiple_choice',
    difficulty: 'hard',
    speciesId: null,
    isActive: false,
    explanation: '',
  });
  assert.equal(generalQuestion.species_id, null);
  assert.equal(generalQuestion.explanation, null);

  const clearedSpecies = buildQuizQuestionSavePayload({
    questionText: 'General question',
    speciesId: '   ',
  });
  assert.equal(clearedSpecies.species_id, null);
});

test('pickRandomOptionIndex randomizes across options and avoids repeating previousIndex', () => {
  assert.equal(pickRandomOptionIndex(0), -1);
  assert.equal(pickRandomOptionIndex(1), 0);

  // Without previousIndex: maps rng across 0..3
  assert.equal(pickRandomOptionIndex(4, { rng: () => 0.0 }), 0);
  assert.equal(pickRandomOptionIndex(4, { rng: () => 0.3 }), 1);
  assert.equal(pickRandomOptionIndex(4, { rng: () => 0.6 }), 2);
  assert.equal(pickRandomOptionIndex(4, { rng: () => 0.99 }), 3);

  // With previousIndex = 1: candidates are [0, 2, 3], never repeats 1
  for (const r of [0, 0.2, 0.4, 0.6, 0.8, 0.99]) {
    const picked = pickRandomOptionIndex(4, { previousIndex: 1, rng: () => r });
    assert.notEqual(picked, 1);
    assert.ok(picked >= 0 && picked < 4);
  }
});

test('applySpeciesToQuizOptions inserts into empty slot, marks correct, and requires confirmation before overwriting', () => {
  const blankOptions = [
    { text: '', isCorrect: true },
    { text: '', isCorrect: false },
    { text: '', isCorrect: false },
    { text: '', isCorrect: false },
  ];

  // Empty target slot (index 2): applies immediately and moves correct flag to index 2
  const applied = applySpeciesToQuizOptions(blankOptions, 'Philippine Eagle', 2);
  assert.equal(applied.status, 'applied');
  assert.equal(applied.options[2].text, 'Philippine Eagle');
  assert.equal(applied.options[2].isCorrect, true);
  assert.equal(applied.options[0].isCorrect, false);

  // Non-empty target slot (index 1): requires confirmation without overwriting
  const populated = [
    { text: 'Maya Bird', isCorrect: true },
    { text: 'Rufous Hornbill', isCorrect: false },
    { text: '', isCorrect: false },
    { text: '', isCorrect: false },
  ];
  const needsConfirm = applySpeciesToQuizOptions(populated, 'Philippine Cockatoo', 1);
  assert.equal(needsConfirm.status, 'needs_confirmation');
  assert.equal(needsConfirm.existingText, 'Rufous Hornbill');
  assert.equal(needsConfirm.options[1].text, 'Rufous Hornbill');
  assert.equal(needsConfirm.options[0].isCorrect, true);

  // Confirmed overwrite: replaces target text and marks target as correct
  const confirmed = applySpeciesToQuizOptions(populated, 'Philippine Cockatoo', 1, { confirmed: true });
  assert.equal(confirmed.status, 'applied');
  assert.equal(confirmed.options[1].text, 'Philippine Cockatoo');
  assert.equal(confirmed.options[1].isCorrect, true);
  assert.equal(confirmed.options[0].isCorrect, false);
  assert.equal(confirmed.options[0].text, 'Maya Bird');
});

test('regular user count excludes all administrators by role or admin_users list and returns 0 when none exist', () => {
  // Admin only -> 0 regular users
  assert.equal(
    countRegularRegisteredUsers([{ id: 'admin-1', role: 'admin' }]),
    0
  );
  assert.equal(
    countRegularRegisteredUsers([{ id: 'admin-2', role: 'user' }], ['admin-2']),
    0
  );
  assert.equal(countRegularRegisteredUsers([], ['admin-1']), 0);

  // Mixed profiles: excludes role='admin' (any casing) and admin_users IDs, counts null/'user' roles
  const mixed = [
    { id: 'u1', role: 'user' },
    { id: 'u2', role: null },
    { id: 'a1', role: 'admin' },
    { id: 'a2', role: 'ADMIN' },
    { id: 'a3', role: 'user' }, // promoted via admin_users table
    { id: 'u3', role: 'user' },
  ];
  assert.equal(isAdminAccount(mixed[2]), true);
  assert.equal(isAdminAccount(mixed[4], ['a3']), true);
  assert.equal(isAdminAccount(mixed[0], ['a3']), false);

  const regularOnly = filterRegularUsers(mixed, ['a1', 'a3']);
  assert.deepEqual(regularOnly.map((u) => u.id), ['u1', 'u2', 'u3']);
  assert.equal(countRegularRegisteredUsers(mixed, ['a1', 'a3']), 3);

  // Adding and removing a regular user updates count accurately
  const afterRegister = [...mixed, { id: 'u4', role: 'user' }];
  assert.equal(countRegularRegisteredUsers(afterRegister, ['a1', 'a3']), 4);
  const afterRemove = afterRegister.filter((u) => u.id !== 'u2');
  assert.equal(countRegularRegisteredUsers(afterRemove, ['a1', 'a3']), 3);
});




