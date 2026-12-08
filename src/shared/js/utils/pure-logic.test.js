import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSupabaseUrl,
  normalizeConservationStatus,
  selectBirdOfTheDay,
  filterAndSortSpecies,
  paginateItems,
  validateUploadFile,
  parseSseChunk,
  renderSafeMarkdown,
  computeLearningStats,
  computeRegistrationAnalytics,
  formatGeminiApiError,
  resolveBirdImagePublicUrl,
  matchSpeciesForQuery,
  buildBirdieCompanionMeta,
  shouldShowStarterSuggestions,
  shouldShowSplashGate,
  computeEagleSplashPose,
  isUuidString,
  formatFileSizeLabel,
  resolveQuizAttemptAnswers,
  validateExternalHttpUrl,
  computeTargetImageDimensions,
  reconcileBirdIdentificationResult,
  formatBirdIdentificationMarkdown,
  buildQuizSummaryData,
  deriveConversationTopicTitle,
  formatJournalStatusLabel,
  buildProfileViewModel,
  filterQuizAttemptsByDifficulty,
  formatQuizAttemptDate,
  computeCollectionsPreview,
  resolveThemeState,
  evaluateInitialReveal,
  isCompletelyOutsideViewport,
  isNearPageBottom,
  parseExploreUrlState,
  buildExploreUrl,
  buildSpeciesDetailUrl,
  resolveExploreBackUrl,
  hasConservationCardImage,
  sortConservationResourcesByImage,
  buildFavoriteButtonState,
  shouldHandleFavoriteBroadcast,
  applyFavoriteSetChange,
  shuffleQuizQuestions,
  GEMINI_TEXT_MODEL_CHAIN,
  GEMINI_VISION_MODEL_CHAIN,
  inferImageMimeType,
  executeGeminiWithFallback,
  sanitizeConversationTitle,
} from './pure-logic.js';
import { normalizeTheme } from '../services/theme-service.js';

test('normalizeSupabaseUrl handles project ref and full URL', () => {
  assert.equal(normalizeSupabaseUrl('pmasmzpntzjaxyjpqjke'), 'https://pmasmzpntzjaxyjpqjke.supabase.co');
  assert.equal(normalizeSupabaseUrl('https://pmasmzpntzjaxyjpqjke.supabase.co/'), 'https://pmasmzpntzjaxyjpqjke.supabase.co');
  assert.equal(normalizeSupabaseUrl(''), '');
});

test('selectBirdOfTheDay deterministically selects published species by date', () => {
  const species = [
    { id: '1', common_name: 'Philippine Eagle', is_published: true },
    { id: '2', common_name: 'Draft Species', is_published: false },
    { id: '3', common_name: 'Tamaraw Hornbill', is_published: true },
  ];
  const d1 = new Date('2026-11-28T03:00:00Z');
  const d2 = new Date('2026-11-28T11:00:00Z');
  const pick1 = selectBirdOfTheDay(species, d1);
  const pick2 = selectBirdOfTheDay(species, d2);
  assert.ok(pick1);
  assert.equal(pick1.id, pick2.id);
  assert.notEqual(pick1.id, '2');
  assert.equal(selectBirdOfTheDay([], d1), null);
});

test('filterAndSortSpecies searches, filters by status, and sorts properly', () => {
  const list = [
    { id: 'a', common_name: 'Zebra Dove', scientific_name: 'Geopelia striata', conservation_status: 'Least Concern', created_at: '2026-01-01' },
    { id: 'b', common_name: 'Philippine Eagle', scientific_name: 'Pithecophaga jefferyi', conservation_status: 'Critically Endangered', created_at: '2026-03-01' },
    { id: 'c', common_name: 'Cebu Flowerpecker', scientific_name: 'Dicaeum quadricolor', conservation_status: 'Critically Endangered', created_at: '2026-02-01' },
  ];
  const cr = filterAndSortSpecies(list, { status: 'Critically Endangered', sort: 'name-asc' });
  assert.deepEqual(cr.map((x) => x.id), ['c', 'b']);

  const search = filterAndSortSpecies(list, { query: 'pithecophaga' });
  assert.equal(search.length, 1);
  assert.equal(search[0].id, 'b');

  const byStatus = filterAndSortSpecies(list, { sort: 'status' });
  assert.equal(byStatus[2].id, 'a');
});

test('paginateItems clamps page boundaries cleanly', () => {
  const items = Array.from({ length: 25 }, (_, i) => i + 1);
  const p2 = paginateItems(items, 2, 10);
  assert.equal(p2.page, 2);
  assert.equal(p2.totalPages, 3);
  assert.deepEqual(p2.items, [11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  assert.equal(p2.hasPrev, true);
  assert.equal(p2.hasNext, true);
});

test('validateUploadFile validates supported formats and size limits', () => {
  assert.equal(validateUploadFile({ name: 'eagle.jpg', type: 'image/jpeg', size: 1024 }).valid, true);
  assert.equal(validateUploadFile({ name: 'notes.pdf', type: 'application/pdf', size: 1024 }).valid, true);
  assert.equal(validateUploadFile({ name: 'script.exe', type: 'application/x-msdownload', size: 1024 }).valid, false);
  assert.equal(validateUploadFile({ name: 'huge.png', type: 'image/png', size: 10 * 1024 * 1024 }).valid, false);
  assert.equal(validateUploadFile({ name: 'notes.pdf', type: 'application/pdf', size: 1024 }, { allowDocuments: false }).valid, false);
});

test('parseSseChunk handles split frames and multiple events in one read', () => {
  const part1 = 'event: token\ndata: {"text":"Hello "}\n\nevent: tok';
  const r1 = parseSseChunk('', part1);
  assert.equal(r1.events.length, 1);
  assert.equal(r1.events[0].event, 'token');
  assert.equal(r1.events[0].data.text, 'Hello ');

  const part2 = 'en\ndata: {"text":"Eagle"}\n\nevent: done\ndata: {"conversationId":"c1"}\n\n';
  const r2 = parseSseChunk(r1.remainder, part2);
  assert.equal(r2.events.length, 2);
  assert.equal(r2.events[0].data.text, 'Eagle');
  assert.equal(r2.events[1].event, 'done');
  assert.equal(r2.remainder, '');
});

test('renderSafeMarkdown strips unsafe HTML and blocks javascript URLs', () => {
  const html = renderSafeMarkdown(
    'See *Pithecophaga jefferyi* and [bad](javascript:alert(1)) or [profile](/src/pages/species-detail/species-detail.html?id=1)\n\n<script>alert(1)</script>'
  );
  assert.ok(html.includes('<em>Pithecophaga jefferyi</em>'));
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('javascript:'));
  assert.ok(html.includes('href="/src/pages/species-detail/species-detail.html?id=1"'));
});

test('computeLearningStats and computeRegistrationAnalytics aggregate real arrays', () => {
  const stats = computeLearningStats([
    { difficulty: 'easy', total_questions: 5, correct_answers: 4, created_at: '2026-11-20T00:00:00Z' },
    { difficulty: 'hard', total_questions: 5, correct_answers: 5, created_at: '2026-11-25T00:00:00Z' },
  ], 3);
  assert.equal(stats.totalAttempts, 2);
  assert.equal(stats.averageScore, 90);
  assert.equal(stats.highestScore, 100);
  assert.equal(stats.favoritesCount, 3);

  const reg = computeRegistrationAnalytics(
    [
      { id: '1', role: 'user', created_at: '2026-11-28T01:00:00Z' },
      { id: '2', role: 'user', created_at: '2026-11-27T12:00:00Z' },
      { id: '3', role: 'admin', created_at: '2026-11-01T12:00:00Z' },
      { id: 'future', role: 'user', created_at: '2026-11-29T12:00:00Z' }, // strictly in the future relative to now
    ],
    { rangeFilter: 'today', now: new Date('2026-11-28T10:00:00Z') }
  );
  assert.equal(reg.totalUsers, 4);
  assert.equal(reg.regularUsersCount, 3);
  assert.equal(reg.todayCount, 1);
  assert.equal(reg.filteredCount, 1);
  assert.equal(reg.filteredUsers.some((u) => u.id === 'future'), false);
});

test('normalizeTheme maps legacy day/dusk and light/dark values cleanly', () => {
  assert.equal(normalizeTheme('day'), 'light');
  assert.equal(normalizeTheme('light'), 'light');
  assert.equal(normalizeTheme('dusk'), 'dark');
  assert.equal(normalizeTheme('dark'), 'dark');
  assert.equal(normalizeTheme('unknown'), 'light');
  assert.equal(normalizeTheme(null), 'light');
});

test('formatGeminiApiError classifies auth, quota, invalid payload, and transient errors', () => {
  const invalidArg = formatGeminiApiError({ status: 400, message: 'INVALID_ARGUMENT: Unknown name' });
  assert.equal(invalidArg.retryable, false);
  assert.ok(invalidArg.message.includes('invalid request'));

  const quota = formatGeminiApiError({ status: 429, message: 'RESOURCE_EXHAUSTED' });
  assert.equal(quota.retryable, true);
  assert.ok(quota.message.toLowerCase().includes('rate-limited'));

  const auth = formatGeminiApiError({ status: 403, message: 'PERMISSION_DENIED' });
  assert.equal(auth.retryable, false);
  assert.ok(auth.message.includes('Settings > Secrets'));

  const unavailable = formatGeminiApiError({ status: 503, message: 'Service unavailable' });
  assert.equal(unavailable.retryable, true);
});

test('matchSpeciesForQuery and buildBirdieCompanionMeta generate visual cards, actions, and 2-3 follow-ups', () => {
  const catalog = [
    {
      id: 'sp-eagle',
      common_name: 'Philippine Eagle',
      scientific_name: 'Pithecophaga jefferyi',
      conservation_status: 'Critically Endangered',
      habitat: 'Dipterocarp rainforest',
      image_path: 'eagle.jpg',
    },
    {
      id: 'sp-dove',
      common_name: 'Luzon Bleeding-heart',
      scientific_name: 'Gallicolumba luzonica',
      conservation_status: 'Near Threatened',
      habitat: 'Forest floor',
      image_path: 'https://example.com/dove.jpg',
    },
  ];

  assert.equal(
    resolveBirdImagePublicUrl('eagle.jpg', 'odaddguibuviddwgwdqy'),
    'https://odaddguibuviddwgwdqy.supabase.co/storage/v1/object/public/bird-images/eagle.jpg'
  );
  assert.equal(resolveBirdImagePublicUrl('https://example.com/dove.jpg', 'odaddguibuviddwgwdqy'), 'https://example.com/dove.jpg');

  const direct = matchSpeciesForQuery(catalog, 'What makes the Philippine Eagle unique?');
  assert.equal(direct.length, 1);
  assert.equal(direct[0].id, 'sp-eagle');

  const continuous = matchSpeciesForQuery(catalog, 'Where does it nest?', 'Earlier we discussed Philippine Eagle.');
  assert.equal(continuous[0].id, 'sp-eagle');

  const meta = buildBirdieCompanionMeta({
    queryText: 'What makes the Philippine Eagle unique?',
    responseText: 'It lives in rainforest canopies.',
    matchedSpecies: direct,
    supabaseUrl: 'odaddguibuviddwgwdqy',
  });
  assert.equal(meta.speciesCards.length, 1);
  assert.ok(meta.speciesCards[0].imageUrl.includes('/bird-images/eagle.jpg'));
  assert.ok(meta.followUps.length >= 2 && meta.followUps.length <= 3);
  assert.ok(meta.actions.some((a) => a.label.includes('Philippine Eagle')));
  assert.ok(meta.actions.some((a) => a.label === 'Explore Birds'));
});

test('shouldShowStarterSuggestions mirrors chat page and widget suggestion rules', () => {
  assert.equal(
    shouldShowStarterSuggestions({ isConversationOpen: false, hasFocusedInput: true, hasPlacedQuestion: false, inputValue: '' }),
    false
  );
  assert.equal(
    shouldShowStarterSuggestions({ isConversationOpen: true, hasFocusedInput: false, hasPlacedQuestion: false, inputValue: '' }),
    false
  );
  assert.equal(
    shouldShowStarterSuggestions({ isConversationOpen: true, hasFocusedInput: true, hasPlacedQuestion: false, inputValue: '' }),
    true
  );
  assert.equal(
    shouldShowStarterSuggestions({ isConversationOpen: true, hasFocusedInput: true, hasPlacedQuestion: false, inputValue: '   ' }),
    true
  );
  assert.equal(
    shouldShowStarterSuggestions({ isConversationOpen: true, hasFocusedInput: true, hasPlacedQuestion: false, inputValue: 'Eagle' }),
    false
  );
  assert.equal(
    shouldShowStarterSuggestions({ isConversationOpen: true, hasFocusedInput: true, hasPlacedQuestion: true, inputValue: '' }),
    false
  );
});

test('shouldShowSplashGate shows only on initial non-auth entry without reduced motion', () => {
  assert.equal(shouldShowSplashGate({ pageKey: 'home' }), true);
  assert.equal(shouldShowSplashGate({ pageKey: 'home', hasSeenInSession: true }), false);
  assert.equal(shouldShowSplashGate({ pageKey: 'home', prefersReducedMotion: true }), false);
  assert.equal(shouldShowSplashGate({ pageKey: 'home', search: '?skipSplash=1' }), false);
  assert.equal(shouldShowSplashGate({ pageKey: 'home', search: '?next=/profile' }), false);
  assert.equal(shouldShowSplashGate({ pageKey: 'login' }), false);
  assert.equal(shouldShowSplashGate({ pageKey: 'admin-dashboard' }), false);
});

test('computeEagleSplashPose transitions from soaring flight to upright letter I perch', () => {
  const start = computeEagleSplashPose(0);
  assert.ok(start.xVw < -20);
  assert.ok(start.yVh < -15);
  assert.equal(start.wingFold, 0);
  assert.equal(start.iGlow, 0);

  const midFlight = computeEagleSplashPose(0.3);
  assert.ok(midFlight.xVw > start.xVw);
  assert.equal(midFlight.wingFold, 0);

  const landed = computeEagleSplashPose(1);
  assert.equal(landed.xVw, 0);
  assert.equal(landed.yVh, 0);
  assert.equal(landed.scale, 1);
  assert.equal(landed.bodyTiltDeg, 0);
  assert.equal(landed.wingFold, 1);
  assert.equal(landed.crestPerk, 1);
  assert.equal(landed.iGlow, 1);
});

test('isUuidString, formatFileSizeLabel, and resolveQuizAttemptAnswers resolve option texts and species names without exposing UUIDs', () => {
  assert.equal(isUuidString('c0000000-0000-0000-0000-000000000003'), true);
  assert.equal(isUuidString('Rufous Hornbill'), false);
  assert.equal(formatFileSizeLabel(512), '512 B');
  assert.equal(formatFileSizeLabel(2048), '2 KB');
  assert.equal(formatFileSizeLabel(2 * 1024 * 1024), '2.0 MB');

  const resolved = resolveQuizAttemptAnswers({
    answers: [
      {
        id: 'ans-1',
        question_id: 'b0000000-0000-0000-0000-000000000001',
        selected_option_id: 'c0000000-0000-0000-0000-000000000003',
        is_correct: false,
      },
      {
        id: 'ans-2',
        question_id: 'b0000000-0000-0000-0000-000000000002',
        selected_option_id: 'a0000000-0000-0000-0000-000000000001',
        correct_option_id: 'c0000000-0000-0000-0000-000000000099',
        is_correct: false,
      },
      {
        id: 'ans-3',
        question_id: 'b0000000-0000-0000-0000-000000000003',
        selected_option_id: '99999999-9999-9999-9999-999999999999',
        is_correct: true,
      },
    ],
    questions: [
      {
        id: 'b0000000-0000-0000-0000-000000000001',
        question_text: 'What is the official National Bird of the Philippines?',
        explanation: 'Proclamation No. 615 declared the Philippine Eagle.',
      },
      {
        id: 'b0000000-0000-0000-0000-000000000002',
        question_text: 'Which species is featured?',
        species_id: 'a0000000-0000-0000-0000-000000000005',
      },
      {
        id: 'b0000000-0000-0000-0000-000000000003',
        question_text: 'Fallback test question?',
      },
    ],
    options: [
      {
        id: 'c0000000-0000-0000-0000-000000000001',
        question_id: 'b0000000-0000-0000-0000-000000000001',
        option_text: 'Philippine Eagle (Pithecophaga jefferyi)',
      },
      {
        id: 'c0000000-0000-0000-0000-000000000003',
        question_id: 'b0000000-0000-0000-0000-000000000001',
        option_text: 'Rufous Hornbill (Kalaw)',
      },
      {
        id: 'c0000000-0000-0000-0000-000000000099',
        question_id: 'b0000000-0000-0000-0000-000000000002',
        option_text: 'a0000000-0000-0000-0000-000000000005',
      },
    ],
    answerKeys: [
      {
        question_id: 'b0000000-0000-0000-0000-000000000001',
        correct_option_id: 'c0000000-0000-0000-0000-000000000001',
      },
    ],
    speciesList: [
      {
        id: 'a0000000-0000-0000-0000-000000000001',
        common_name: 'Philippine Eagle',
        scientific_name: 'Pithecophaga jefferyi',
      },
      {
        id: 'a0000000-0000-0000-0000-000000000005',
        common_name: 'Luzon Bleeding-heart',
        scientific_name: 'Gallicolumba luzonica',
      },
    ],
  });

  assert.equal(resolved[0].question_text, 'What is the official National Bird of the Philippines?');
  assert.equal(resolved[0].selected_option_text, 'Rufous Hornbill (Kalaw)');
  assert.equal(resolved[0].correct_option_text, 'Philippine Eagle (Pithecophaga jefferyi)');
  assert.equal(resolved[0].explanation, 'Proclamation No. 615 declared the Philippine Eagle.');

  assert.equal(resolved[1].selected_option_text, 'Philippine Eagle (Pithecophaga jefferyi)');
  assert.equal(resolved[1].correct_option_text, 'Luzon Bleeding-heart (Gallicolumba luzonica)');
  assert.equal(resolved[1].species_name, 'Luzon Bleeding-heart (Gallicolumba luzonica)');

  assert.equal(isUuidString(resolved[2].selected_option_text), false);
  assert.equal(resolved[2].selected_option_text, 'Recorded answer unavailable');
});

test('validateExternalHttpUrl enforces valid http/https URLs and allows empty inputs', () => {
  assert.deepEqual(validateExternalHttpUrl(''), { valid: true, url: null, error: null });
  assert.deepEqual(validateExternalHttpUrl('   '), { valid: true, url: null, error: null });
  const ok = validateExternalHttpUrl('https://www.birdlife.org/philippines');
  assert.equal(ok.valid, true);
  assert.equal(ok.url, 'https://www.birdlife.org/philippines');

  assert.equal(validateExternalHttpUrl('javascript:alert(1)').valid, false);
  assert.equal(validateExternalHttpUrl('not-a-url').valid, false);
  assert.equal(validateExternalHttpUrl('https://localhost').valid, false);
});

test('computeTargetImageDimensions scales oversized images proportionally and skips compact ones', () => {
  assert.deepEqual(computeTargetImageDimensions(800, 600, 1280), {
    width: 800,
    height: 600,
    resized: false,
  });
  assert.deepEqual(computeTargetImageDimensions(4000, 2000, 1280), {
    width: 1280,
    height: 640,
    resized: true,
  });
});

test('reconcileBirdIdentificationResult anchors database matches, caps confidence below 100, and handles non-bird images', () => {
  const catalog = [
    {
      id: 'a0000000-0000-0000-0000-000000000006',
      common_name: 'Rufous Hornbill',
      scientific_name: 'Buceros hydrocorax',
      conservation_status: 'Vulnerable',
      image_path: 'hornbill.jpg',
    },
  ];

  const dbMatched = reconcileBirdIdentificationResult(
    {
      containsBird: true,
      imageQuality: 'clear',
      matchedDatabaseSpeciesId: 'a0000000-0000-0000-0000-000000000006',
      commonName: 'Rufous Hornbill',
      scientificName: 'Buceros hydrocorax',
      confidencePercent: 100,
      confidenceLevel: 'high',
      observedTraits: ['Large red bill and flat casque', 'Creamy white tail'],
      explanation: 'Distinctive red bill with flat casque and rufous-brown head.',
      similarSpecies: [
        { commonName: 'Writhed Hornbill', scientificName: 'Rhabdotorrhinus leucocephalus', distinction: 'Has a wrinkled red-and-yellow bill and dark tail band' },
      ],
    },
    catalog,
    'https://example.supabase.co'
  );
  assert.equal(dbMatched.databaseVerification, 'verified_database_match');
  assert.equal(dbMatched.confidencePercent, 95);
  assert.equal(dbMatched.conservationStatus, 'Vulnerable');
  assert.ok(dbMatched.detailUrl.includes('a0000000-0000-0000-0000-000000000006'));
  assert.ok(formatBirdIdentificationMarkdown(dbMatched).includes('Verified against the Bantay Ibon species database'));

  const generalOnly = reconcileBirdIdentificationResult(
    {
      containsBird: true,
      imageQuality: 'blurry_or_distant',
      commonName: 'Eurasian Tree Sparrow',
      scientificName: 'Passer montanus',
      confidencePercent: 88,
      observedTraits: ['Black cheek spot', 'Chestnut crown'],
      explanation: 'Common urban sparrow in the Philippines not listed in local threatened database.',
    },
    catalog
  );
  assert.equal(generalOnly.databaseVerification, 'ai_general_knowledge_only');
  assert.equal(generalOnly.detailUrl, null);
  assert.equal(generalOnly.confidencePercent, 75);
  assert.ok(formatBirdIdentificationMarkdown(generalOnly).includes('not found in the local Bantay Ibon species database'));

  const nonBird = reconcileBirdIdentificationResult(
    {
      containsBird: false,
      explanation: 'This photo shows a potted fern with no bird present.',
      confidencePercent: 90,
    },
    catalog
  );
  assert.equal(nonBird.containsBird, false);
  assert.equal(nonBird.confidencePercent, 0);
  assert.equal(nonBird.speciesId, null);
});

test('buildQuizSummaryData computes real scores, level labels, and dates without rank subtitle', () => {
  const high = buildQuizSummaryData(
    {
      difficulty: 'medium',
      total_questions: 20,
      correct_answers: 20,
      percentage: 100,
      created_at: '2026-03-12T10:30:00.000Z',
    },
    []
  );
  assert.equal(high.percentage, 100);
  assert.equal(high.correctAnswers, 20);
  assert.equal(high.incorrectAnswers, 0);
  assert.equal(high.totalQuestions, 20);
  assert.equal(high.formattedLevel, 'Medium Level');
  assert.equal(high.retryHref, '/src/pages/quiz-session/quiz-session.html?difficulty=medium');
  assert.equal(high.completedDateLabel, '03/12/2026');
  assert.equal(high.rankTitle, 'Master Ornithologist');
  assert.equal(high.rankProgress, 100);
  assert.ok(high.feedback.includes('Hard Level'));

  const partial = buildQuizSummaryData(
    {
      difficulty: 'easy',
      total_questions: 10,
      score: 7,
      completed_at: '2026-11-05T08:00:00.000Z',
    },
    []
  );
  assert.equal(partial.percentage, 70);
  assert.equal(partial.correctAnswers, 7);
  assert.equal(partial.incorrectAnswers, 3);
  assert.equal(partial.formattedLevel, 'Easy Level');
  assert.equal(partial.completedDateLabel, '11/05/2026');
});

test('deriveConversationTopicTitle generates concise titles based on overall context', () => {
  // Test case 1: User asks vague question, but assistant mentions Philippine Eagle and habitat threats
  const conv1 = [
    { role: 'user', content: 'hello can you help me' },
    { role: 'assistant', content: 'Yes! The Philippine Eagle is critically endangered due to lowland dipterocarp deforestation in Mindanao.' }
  ];
  assert.equal(deriveConversationTopicTitle(conv1), 'Philippine Eagle Habitat & Nesting');

  // Test case 2: Discussion about RA 9147 wildlife laws
  const conv2 = [
    { role: 'user', content: 'What happens if someone captures an eagle?' },
    { role: 'assistant', content: 'Under Republic Act 9147, hunting or possessing critically endangered wildlife incurs strict penalties and fines.' }
  ];
  assert.equal(deriveConversationTopicTitle(conv2), 'Philippine Eagle Protection & Rescue');

  // Test case 3: Palawan bird sighting and identification
  const conv3 = [
    { role: 'user', content: 'I saw a colorful bird in Puerto Princesa' },
    { role: 'assistant', content: 'In Palawan, you might have spotted the Palawan Peacock-Pheasant or a Blue Paradise Flycatcher. Notice its plumage and tail feathers.' }
  ];
  assert.equal(deriveConversationTopicTitle(conv3), 'Palawan Peacock-Pheasant Identification');

  // Test case 4: Migratory birds in Candaba
  const conv4 = [
    { role: 'user', content: 'Where do migratory shorebirds stop over in Central Luzon?' },
    { role: 'assistant', content: 'Candaba Swamps in Pampanga is a crucial staging ground along the East Asian-Australasian Flyway.' }
  ];
  assert.equal(deriveConversationTopicTitle(conv4), 'Candaba Migratory Waterbirds');

  // Test case 5: Empty or fallback
  assert.equal(deriveConversationTopicTitle([]), 'Bird Conversation');
  assert.equal(deriveConversationTopicTitle('', 'Custom Fallback'), 'Custom Fallback');
});

test('formatJournalStatusLabel and buildProfileViewModel compute consistent profile metrics', () => {
  assert.equal(formatJournalStatusLabel('user_confirmed'), 'Confirmed');
  assert.equal(formatJournalStatusLabel('ai_suggested'), 'AI Suggested');
  assert.equal(formatJournalStatusLabel('unidentified'), 'Unidentified');
  assert.equal(formatJournalStatusLabel(''), 'Unidentified');

  const vm = buildProfileViewModel({
    user: {
      email: 'birder@example.com',
      created_at: '2026-02-15T08:00:00Z',
      user_metadata: { full_name: 'Juan Dela Cruz' },
    },
    profile: { full_name: 'Maria Clara' },
    attempts: [
      { difficulty: 'easy', total_questions: 10, correct_answers: 8, created_at: '2026-03-01T10:00:00Z' },
      { difficulty: 'hard', total_questions: 10, correct_answers: 10, created_at: '2026-03-02T10:00:00Z' },
    ],
    favorites: [{ id: 'f1' }, { id: 'f2' }, { id: 'f3' }],
    journalEntries: [{ id: 'j1' }, { id: 'j2' }],
  });

  assert.equal(vm.fullName, 'Maria Clara');
  assert.equal(vm.email, 'birder@example.com');
  assert.equal(vm.initials, 'MC');
  assert.equal(vm.favoritesCount, 3);
  assert.equal(vm.journalCount, 2);
  assert.equal(vm.stats.totalAttempts, 2);
  assert.equal(vm.stats.averageScore, 90);
  assert.equal(vm.stats.highestScore, 100);
  assert.ok(vm.joinedDate.includes('2026'));

  const fallbackVm = buildProfileViewModel({});
  assert.equal(fallbackVm.fullName, 'Bantay Ibon Learner');
  assert.equal(fallbackVm.initials, 'BI');
  assert.equal(fallbackVm.joinedDate, 'Unavailable');
  assert.equal(fallbackVm.favoritesCount, 0);
  assert.equal(fallbackVm.journalCount, 0);
});

test('filterQuizAttemptsByDifficulty, formatQuizAttemptDate, and computeCollectionsPreview function accurately', () => {
  const attempts = [
    { id: '1', difficulty: 'easy', score: 10 },
    { id: '2', difficulty: 'hard', score: 9 },
    { id: '3', difficulty: 'medium', score: 8 },
    { id: '4', difficulty: 'hard', score: 10 },
  ];

  assert.equal(filterQuizAttemptsByDifficulty(attempts, 'all').length, 4);
  assert.equal(filterQuizAttemptsByDifficulty(attempts, 'hard').length, 2);
  assert.equal(filterQuizAttemptsByDifficulty(attempts, 'easy').length, 1);
  assert.equal(filterQuizAttemptsByDifficulty(attempts, 'medium').length, 1);
  assert.equal(filterQuizAttemptsByDifficulty(attempts, 'unknown').length, 0);

  const formatted = formatQuizAttemptDate('2026-12-03T09:00:00Z');
  assert.equal(formatted, '03/12/2026');
  assert.equal(formatQuizAttemptDate(''), 'Unavailable');

  const preview = computeCollectionsPreview(['s1', 's2', 's3', 's4', 's5', 's6', 's7'], 4);
  assert.equal(preview.displayed.length, 4);
  assert.equal(preview.total, 7);
  assert.equal(preview.remaining, 3);
  assert.equal(preview.hasMore, true);

  const smallPreview = computeCollectionsPreview(['s1', 's2'], 4);
  assert.equal(smallPreview.displayed.length, 2);
  assert.equal(smallPreview.remaining, 0);
  assert.equal(smallPreview.hasMore, false);
});

test('resolveThemeState maps theme tokens, legacy data-light attributes, and colorScheme consistently', () => {
  assert.deepEqual(resolveThemeState('dark'), { theme: 'dark', legacyLight: 'dusk', colorScheme: 'dark' });
  assert.deepEqual(resolveThemeState('dusk'), { theme: 'dark', legacyLight: 'dusk', colorScheme: 'dark' });
  assert.deepEqual(resolveThemeState('light'), { theme: 'light', legacyLight: 'day', colorScheme: 'light' });
  assert.deepEqual(resolveThemeState('day'), { theme: 'light', legacyLight: 'day', colorScheme: 'light' });
  assert.deepEqual(resolveThemeState(null), { theme: 'light', legacyLight: 'day', colorScheme: 'light' });
});

test('evaluateInitialReveal and isCompletelyOutsideViewport support bidirectional scroll reveals', () => {
  const vh = 900;
  // Visible inside initial viewport -> reveal immediately
  assert.equal(evaluateInitialReveal({ top: 120, bottom: 400 }, vh), 'reveal');
  assert.equal(evaluateInitialReveal({ top: -100, bottom: 120 }, vh), 'reveal');

  // Completely above viewport (e.g. scrolled down load or hash jump) -> observe for scroll-up
  assert.equal(evaluateInitialReveal({ top: -450, bottom: 0 }, vh), 'observe');
  assert.equal(evaluateInitialReveal({ top: -600, bottom: -120 }, vh), 'observe');

  // Below reveal threshold -> observe for scroll-down
  assert.equal(evaluateInitialReveal({ top: 880, bottom: 1200 }, vh), 'observe');

  // Completely outside check (never hide partially visible cards)
  assert.equal(isCompletelyOutsideViewport({ top: -200, bottom: 0 }, vh), true);
  assert.equal(isCompletelyOutsideViewport({ top: 900, bottom: 1150 }, vh), true);
  assert.equal(isCompletelyOutsideViewport({ top: 880, bottom: 1150 }, vh), false);
  assert.equal(isCompletelyOutsideViewport({ top: -50, bottom: 40 }, vh), false);

  assert.equal(isNearPageBottom({ innerHeight: 900, scrollY: 1080, scrollHeight: 2000 }), true);
  assert.equal(isNearPageBottom({ innerHeight: 900, scrollY: 500, scrollHeight: 2000 }), false);
});

test('Explore URL state helpers preserve page, search, filters, and safe return links', () => {
  assert.deepEqual(parseExploreUrlState(''), {
    page: 1,
    query: '',
    status: 'all',
    sort: 'name-asc',
  });

  assert.deepEqual(parseExploreUrlState('?page=7&q=eagle&status=Endangered&sort=status'), {
    page: 7,
    query: 'eagle',
    status: 'Endangered',
    sort: 'status',
  });

  assert.deepEqual(parseExploreUrlState('?page=-3&sort=invalid'), {
    page: 1,
    query: '',
    status: 'all',
    sort: 'name-asc',
  });

  assert.equal(buildExploreUrl({ page: 1, query: '', status: 'all', sort: 'name-asc' }), '/src/pages/explore/explore.html');
  const url = buildExploreUrl({ page: 7, query: 'hornbill', status: 'Vulnerable', sort: 'name-desc' });
  assert.equal(url, '/src/pages/explore/explore.html?page=7&q=hornbill&status=Vulnerable&sort=name-desc');

  const detailUrl = buildSpeciesDetailUrl('sp-42', url);
  assert.ok(detailUrl.startsWith('/src/pages/species-detail/species-detail.html?id=sp-42&return='));
  const parsedDetail = new URL(detailUrl, 'https://bantay-ibon.local');
  assert.equal(parsedDetail.searchParams.get('return'), url);

  // Reject unsafe return URLs
  assert.equal(buildSpeciesDetailUrl('sp-42', 'https://evil.example/phish'), '/src/pages/species-detail/species-detail.html?id=sp-42');
  assert.equal(resolveExploreBackUrl({ returnParam: '//evil.com' }), '/src/pages/explore/explore.html');

  // Resolve back URL from returnParam, referrer, or saved Explore URL
  assert.equal(resolveExploreBackUrl({ returnParam: url }), url);
  assert.equal(
    resolveExploreBackUrl({ referrer: 'http://localhost:3000/src/pages/explore/explore.html?page=5&status=Endangered' }),
    '/src/pages/explore/explore.html?page=5&status=Endangered'
  );
  assert.equal(
    resolveExploreBackUrl({ referrer: 'http://localhost:3000/src/pages/home/home.html', savedExploreUrl: '/src/pages/explore/explore.html?page=9' }),
    '/src/pages/explore/explore.html?page=9'
  );
  assert.equal(resolveExploreBackUrl({}), '/src/pages/explore/explore.html');
});

test('hasConservationCardImage and sortConservationResourcesByImage place cards with images first without dropping imageless cards', () => {
  assert.equal(hasConservationCardImage({ image_path: 'wetlands.jpg' }), true);
  assert.equal(hasConservationCardImage({ image_path: 'https://cdn.example.com/forest.png' }), true);
  assert.equal(hasConservationCardImage({ image_path: null }), false);
  assert.equal(hasConservationCardImage({ image_path: '' }), false);
  assert.equal(hasConservationCardImage({ image_path: '   ' }), false);
  assert.equal(hasConservationCardImage({ image_path: 'null' }), false);
  assert.equal(hasConservationCardImage(null), false);

  const input = [
    { id: 'c1', title: 'No Image A', category: 'Policy', image_path: null, sort_order: 1 },
    { id: 'c2', title: 'With Image A', category: 'Habitats', image_path: 'habitat-a.jpg', sort_order: 2 },
    { id: 'c3', title: 'No Image B', category: 'Community', image_path: '   ', sort_order: 3 },
    { id: 'c4', title: 'With Image B', category: 'Policy', image_path: 'https://example.com/b.webp', sort_order: 4 },
    { id: 'c5', title: 'No Image C', category: 'Habitats', image_path: '', sort_order: 5 },
  ];

  const sorted = sortConservationResourcesByImage(input);
  assert.deepEqual(
    sorted.map((item) => item.id),
    ['c2', 'c4', 'c1', 'c3', 'c5']
  );
  // Original array must remain unmutated
  assert.deepEqual(
    input.map((item) => item.id),
    ['c1', 'c2', 'c3', 'c4', 'c5']
  );
  assert.deepEqual(sortConservationResourcesByImage([]), []);
});

test('buildFavoriteButtonState, shouldHandleFavoriteBroadcast, and applyFavoriteSetChange work deterministically', () => {
  const saved = buildFavoriteButtonState('Philippine Eagle', true);
  assert.equal(saved.isFavorited, true);
  assert.equal(saved.ariaPressed, 'true');
  assert.equal(saved.ariaLabel, 'Remove Philippine Eagle from favorite species');
  assert.equal(saved.title, 'Saved to Favorite Species');

  const unsaved = buildFavoriteButtonState('Philippine Eagle', false);
  assert.equal(unsaved.isFavorited, false);
  assert.equal(unsaved.ariaPressed, 'false');
  assert.equal(unsaved.ariaLabel, 'Save Philippine Eagle to favorite species');
  assert.equal(unsaved.title, 'Save to Favorite Species');

  assert.equal(shouldHandleFavoriteBroadcast({ speciesId: 'sp-1', senderId: 'tab-a' }, 'tab-a'), false);
  assert.equal(shouldHandleFavoriteBroadcast({ speciesId: 'sp-1', senderId: 'tab-b' }, 'tab-a'), true);
  assert.equal(shouldHandleFavoriteBroadcast({ fromPageShow: true }, 'tab-a'), true);
  assert.equal(shouldHandleFavoriteBroadcast(null, 'tab-a'), true);

  const initial = new Set(['sp-1']);
  const added = applyFavoriteSetChange(initial, 'sp-2', true);
  assert.equal(initial.has('sp-2'), false);
  assert.equal(added.has('sp-1'), true);
  assert.equal(added.has('sp-2'), true);

  const removed = applyFavoriteSetChange(added, 'sp-1', false);
  assert.equal(removed.has('sp-1'), false);
  assert.equal(removed.has('sp-2'), true);
});

test('shuffleQuizQuestions deduplicates questions, avoids consecutive repeats, and preserves all items', () => {
  assert.deepEqual(shuffleQuizQuestions([]), []);

  const single = [{ id: 'q1', question_text: 'One' }];
  assert.deepEqual(shuffleQuizQuestions(single).map((q) => q.id), ['q1']);

  const withDupes = [
    { id: 'q1', question_text: 'Q1' },
    { id: 'q2', question_text: 'Q2' },
    { id: 'q1', question_text: 'Q1 duplicate' },
    { id: 'q3', question_text: 'Q3' },
    { id: 'q4', question_text: 'Q4' },
  ];
  const game1 = shuffleQuizQuestions(withDupes);
  assert.equal(game1.length, 4);
  assert.deepEqual([...new Set(game1.map((q) => q.id))].sort(), ['q1', 'q2', 'q3', 'q4']);
  // Input array must remain unmutated
  assert.equal(withDupes.length, 5);

  // Even with a pathological constant rng that would always produce the same permutation,
  // consecutive games with >= 2 questions must never repeat the previous order.
  const twoQuestions = [
    { id: 'q1', question_text: 'Q1' },
    { id: 'q2', question_text: 'Q2' },
  ];
  const constantRng = () => 0.99; // identity permutation under Fisher-Yates
  const first = shuffleQuizQuestions(twoQuestions, { previousOrderIds: [], rng: constantRng });
  assert.deepEqual(first.map((q) => q.id), ['q1', 'q2']);
  const second = shuffleQuizQuestions(twoQuestions, {
    previousOrderIds: first.map((q) => q.id),
    rng: constantRng,
  });
  assert.deepEqual(second.map((q) => q.id), ['q2', 'q1']);
  const third = shuffleQuizQuestions(twoQuestions, {
    previousOrderIds: second.map((q) => q.id),
    rng: constantRng,
  });
  assert.deepEqual(third.map((q) => q.id), ['q1', 'q2']);

  // Verify 5-question consecutive games never repeat the previous order
  const fiveQuestions = [
    { id: 'a' },
    { id: 'b' },
    { id: 'c' },
    { id: 'd' },
    { id: 'e' },
  ];
  let prevIds = [];
  for (let i = 0; i < 10; i += 1) {
    const next = shuffleQuizQuestions(fiveQuestions, { previousOrderIds: prevIds });
    const nextIds = next.map((q) => q.id);
    assert.equal(nextIds.length, 5);
    assert.deepEqual([...nextIds].sort(), ['a', 'b', 'c', 'd', 'e']);
    assert.notDeepEqual(nextIds, prevIds);
    prevIds = nextIds;
  }
});

test('inferImageMimeType and executeGeminiWithFallback handle 503 failovers, non-retryable errors, and aborts cleanly', async () => {
  assert.equal(inferImageMimeType('user/bird.png'), 'image/png');
  assert.equal(inferImageMimeType('user/bird.WEBP'), 'image/webp');
  assert.equal(inferImageMimeType('user/bird.jpg'), 'image/jpeg');
  assert.equal(inferImageMimeType('user/unknown'), 'image/jpeg');
  assert.ok(GEMINI_TEXT_MODEL_CHAIN.length >= 3);
  assert.ok(GEMINI_VISION_MODEL_CHAIN.length >= 3);
  assert.equal(GEMINI_TEXT_MODEL_CHAIN[0].model, 'gemini-3.1-flash-lite');
  assert.equal(GEMINI_VISION_MODEL_CHAIN[0].model, 'gemini-3.1-flash-lite');
  for (const step of [...GEMINI_TEXT_MODEL_CHAIN, ...GEMINI_VISION_MODEL_CHAIN]) {
    if (step.model.startsWith('gemini-4-')) {
      assert.notEqual(step.thinkingLevel, 'MINIMAL');
    }
  }

  const tried = [];
  const delays = [];
  const result = await executeGeminiWithFallback({
    attempts: [
      { model: 'm1', thinkingLevel: 'MINIMAL' },
      { model: 'm2', thinkingLevel: 'MINIMAL' },
      { model: 'm3', thinkingLevel: 'LOW' },
    ],
    sleepFn: async (ms) => {
      delays.push(ms);
    },
    baseDelayMs: 100,
    executeAttempt: async (step) => {
      tried.push(step.model);
      if (step.model === 'm1') {
        const err = new Error('UNAVAILABLE');
        err.status = 503;
        throw err;
      }
      if (step.model === 'm2') {
        const err = new Error('RESOURCE_EXHAUSTED');
        err.status = 429;
        throw err;
      }
      return 'ok-from-m3';
    },
  });
  assert.equal(result, 'ok-from-m3');
  assert.deepEqual(tried, ['m1', 'm2', 'm3']);
  assert.deepEqual(delays, [100, 160]);

  const nonRetryTried = [];
  await assert.rejects(
    () =>
      executeGeminiWithFallback({
        attempts: [{ model: 'm1' }, { model: 'm2' }],
        sleepFn: async () => {},
        executeAttempt: async (step) => {
          nonRetryTried.push(step.model);
          const err = new Error('API_KEY_INVALID');
          err.status = 403;
          throw err;
        },
      }),
    /API_KEY_INVALID/
  );
  assert.deepEqual(nonRetryTried, ['m1']);

  const partialOutputTried = [];
  await assert.rejects(
    () =>
      executeGeminiWithFallback({
        attempts: [{ model: 'm1' }, { model: 'm2' }],
        sleepFn: async () => {},
        executeAttempt: async (step) => {
          partialOutputTried.push(step.model);
          const err = new Error('stream dropped');
          err.status = 503;
          err.__nonRetryableAfterOutput = true;
          throw err;
        },
      }),
    /stream dropped/
  );
  assert.deepEqual(partialOutputTried, ['m1']);
});

test('sanitizeConversationTitle strips Concise Title and label prefixes cleanly', () => {
  assert.equal(
    sanitizeConversationTitle('Concise Title: Philippine Eagle Overview.'),
    'Philippine Eagle Overview'
  );
  assert.equal(
    sanitizeConversationTitle('Concise Title:\nPhilippine Eagle Overview'),
    'Philippine Eagle Overview'
  );
  assert.equal(
    sanitizeConversationTitle('Title: "Palawan Peacock-Pheasant Sighting"'),
    'Palawan Peacock-Pheasant Sighting'
  );
  assert.equal(sanitizeConversationTitle('Concise Title:'), 'Bird Conversation');
  assert.equal(sanitizeConversationTitle('   ', 'Custom Topic'), 'Custom Topic');
  assert.equal(
    sanitizeConversationTitle('Migratory Birds in Candaba'),
    'Migratory Birds in Candaba'
  );
});



