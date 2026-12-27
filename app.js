import {
  SKILLS,
  VOCAB_CATEGORIES,
  UNITS,
  LESSONS,
  READINGS,
  VOCAB,
  getAllQuestions,
} from './data.js';

const STORAGE_KEY = 'hanbit.study.v1';
const STATE_VERSION = 1;
const ALL_QUESTIONS = getAllQuestions();
const QUESTION_MAP = new Map(ALL_QUESTIONS.map((q) => [q.id, q]));
const LESSON_MAP = new Map(LESSONS.map((l) => [l.id, l]));
const UNIT_MAP = new Map(UNITS.map((u) => [u.id, u]));
const READING_MAP = new Map(READINGS.map((r) => [r.id, r]));
const VOCAB_MAP = new Map(VOCAB.map((v) => [v.id, v]));

// ======================== UTILITIES ========================
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftDateKey(dateKey, deltaDays) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return getLocalDateKey(dt);
}

function formatShortDate(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatWeekdayInitial(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { weekday: 'narrow' });
}

function shuffleArray(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function iconSvg(name, size = 18) {
  const paths = {
    speaker:
      '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 6a8.5 8.5 0 0 1 0 12"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    arrowLeft: '<path d="M19 12H5"/><path d="m11 18-6-6 6-6"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16.5H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M4 5.5V22"/>',
    spark:
      '<path d="M12 3v4M12 17v4M4.9 6.5l2.8 2.8M16.3 14.7l2.8 2.8M3 12h4M17 12h4"/>',
    cards:
      '<rect x="4" y="6" width="13" height="14" rx="2"/><path d="M8 4h10a2 2 0 0 1 2 2v11"/>',
    refresh:
      '<path d="M3 12a9 9 0 0 1 15.5-6.3L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.3L3 16"/><path d="M3 21v-5h5"/>',
    eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>',
    alert:
      '<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><circle cx="12" cy="16" r="0.8" fill="currentColor" stroke="none"/>',
    close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  };
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ''}</svg>`;
}

function cssEscape(value) {
  if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(String(value));
  return String(value).replace(/["\\]/g, '\\$&');
}

// Re-rendering the study canvas should not drop keyboard focus. These signatures
// let renderCurrentRoute put focus back on the equivalent control afterwards.
function getFocusSignature(element) {
  if (!(element instanceof HTMLElement)) return null;
  if (element.id) return `#${cssEscape(element.id)}`;
  const action = element.getAttribute('data-action');
  if (!action) return null;
  const identityAttrs = [
    'data-question-id',
    'data-choice-index',
    'data-phrase',
    'data-level',
    'data-mode',
    'data-category',
    'data-status',
    'data-word-id',
    'data-reading-id',
    'data-lesson-id',
    'data-known',
    'data-sentence-id',
    'data-text',
  ];
  let selector = `[data-action="${cssEscape(action)}"]`;
  for (const attr of identityAttrs) {
    if (element.hasAttribute(attr)) selector += `[${attr}="${cssEscape(element.getAttribute(attr))}"]`;
  }
  return selector;
}

function focusQuizCard(questionId) {
  const card = Array.from(document.querySelectorAll('[data-question-card]')).find(
    (el) => el.getAttribute('data-question-card') === questionId
  );
  if (!card) return;
  const feedback = card.querySelector('.quiz-feedback');
  if (feedback) {
    feedback.focus({ preventScroll: true });
    return;
  }
  const firstChoice = card.querySelector('input[type="radio"]:not(:disabled)');
  if (firstChoice) firstChoice.focus({ preventScroll: true });
  else card.focus({ preventScroll: true });
}

// ======================== STATE LAYER ========================
function createDefaultState() {
  return {
    version: STATE_VERSION,
    completedLessons: [],
    completedReadings: [],
    knownWords: [],
    questionStats: {},
    mistakes: [],
    dailyActivity: {},
    practiceSessionsCompleted: 0,
    matchRoundsCompleted: 0,
    lastVisitedRoute: '#/today',
  };
}

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function loadState() {
  const base = createDefaultState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!isPlainObject(parsed) || parsed.version !== STATE_VERSION) {
      return base;
    }

    const completedLessons = Array.isArray(parsed.completedLessons)
      ? parsed.completedLessons.filter((id) => LESSON_MAP.has(id))
      : [];
    const completedReadings = Array.isArray(parsed.completedReadings)
      ? parsed.completedReadings.filter((id) => READING_MAP.has(id))
      : [];
    const knownWords = Array.isArray(parsed.knownWords)
      ? parsed.knownWords.filter((id) => VOCAB_MAP.has(id))
      : [];
    const mistakes = Array.isArray(parsed.mistakes)
      ? parsed.mistakes.filter((id) => QUESTION_MAP.has(id))
      : [];

    const questionStats = {};
    if (isPlainObject(parsed.questionStats)) {
      for (const [qId, stat] of Object.entries(parsed.questionStats)) {
        if (QUESTION_MAP.has(qId) && isPlainObject(stat)) {
          questionStats[qId] = {
            attempts: Number.isFinite(stat.attempts) ? Math.max(0, stat.attempts) : 0,
            correct: Number.isFinite(stat.correct) ? Math.max(0, stat.correct) : 0,
            skill: typeof stat.skill === 'string' ? stat.skill : QUESTION_MAP.get(qId).skill,
          };
        }
      }
    }

    const dailyActivity = {};
    if (isPlainObject(parsed.dailyActivity)) {
      for (const [day, entry] of Object.entries(parsed.dailyActivity)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(day) && isPlainObject(entry)) {
          dailyActivity[day] = {
            actions: Number.isFinite(entry.actions) ? Math.max(0, entry.actions) : 0,
            answered: Number.isFinite(entry.answered) ? Math.max(0, entry.answered) : 0,
            correct: Number.isFinite(entry.correct) ? Math.max(0, entry.correct) : 0,
          };
        }
      }
    }

    return {
      version: STATE_VERSION,
      completedLessons: [...new Set(completedLessons)],
      completedReadings: [...new Set(completedReadings)],
      knownWords: [...new Set(knownWords)],
      questionStats,
      mistakes: [...new Set(mistakes)],
      dailyActivity,
      practiceSessionsCompleted: Number.isFinite(parsed.practiceSessionsCompleted)
        ? Math.max(0, parsed.practiceSessionsCompleted)
        : 0,
      matchRoundsCompleted: Number.isFinite(parsed.matchRoundsCompleted)
        ? Math.max(0, parsed.matchRoundsCompleted)
        : 0,
      lastVisitedRoute:
        typeof parsed.lastVisitedRoute === 'string' ? parsed.lastVisitedRoute : '#/today',
    };
  } catch {
    return base;
  }
}

let state = loadState();

function saveState() {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage might be restricted in private mode; keep in-memory state working cleanly.
  }
}

function recordDailyAction({ answered = 0, correct = 0, actions = 1 } = {}) {
  const today = getLocalDateKey();
  const prev = state.dailyActivity[today] || { actions: 0, answered: 0, correct: 0 };
  state.dailyActivity[today] = {
    actions: prev.actions + actions,
    answered: prev.answered + answered,
    correct: prev.correct + correct,
  };
}

function recordQuestionAttempt(question, isCorrect) {
  const prev = state.questionStats[question.id] || {
    attempts: 0,
    correct: 0,
    skill: question.skill,
  };
  state.questionStats[question.id] = {
    attempts: prev.attempts + 1,
    correct: prev.correct + (isCorrect ? 1 : 0),
    skill: question.skill,
  };

  if (isCorrect) {
    state.mistakes = state.mistakes.filter((id) => id !== question.id);
  } else if (!state.mistakes.includes(question.id)) {
    state.mistakes = [...state.mistakes, question.id];
  }

  recordDailyAction({ answered: 1, correct: isCorrect ? 1 : 0, actions: 1 });
  saveState();
}

function toggleLessonComplete(lessonId) {
  if (!LESSON_MAP.has(lessonId)) return;
  if (state.completedLessons.includes(lessonId)) {
    state.completedLessons = state.completedLessons.filter((id) => id !== lessonId);
  } else {
    state.completedLessons = [...state.completedLessons, lessonId];
    recordDailyAction({ actions: 1 });
  }
  saveState();
}

function toggleReadingComplete(readingId) {
  if (!READING_MAP.has(readingId)) return;
  if (state.completedReadings.includes(readingId)) {
    state.completedReadings = state.completedReadings.filter((id) => id !== readingId);
  } else {
    state.completedReadings = [...state.completedReadings, readingId];
    recordDailyAction({ actions: 1 });
  }
  saveState();
}

function setWordKnown(wordId, shouldKnow) {
  if (!VOCAB_MAP.has(wordId)) return;
  const currentlyKnown = state.knownWords.includes(wordId);
  if (shouldKnow && !currentlyKnown) {
    state.knownWords = [...state.knownWords, wordId];
    recordDailyAction({ actions: 1 });
  } else if (!shouldKnow && currentlyKnown) {
    state.knownWords = state.knownWords.filter((id) => id !== wordId);
  }
  saveState();
}

function getNextRecommendedLesson() {
  return LESSONS.find((l) => !state.completedLessons.includes(l.id)) || null;
}

function getNextRecommendedReading() {
  return READINGS.find((r) => !state.completedReadings.includes(r.id)) || null;
}

function computeProgressMetrics() {
  let totalAttempts = 0;
  let totalCorrect = 0;
  const skillBuckets = {};
  for (const s of SKILLS) {
    skillBuckets[s.id] = { attempts: 0, correct: 0 };
  }

  for (const stat of Object.values(state.questionStats)) {
    totalAttempts += stat.attempts;
    totalCorrect += stat.correct;
    if (skillBuckets[stat.skill]) {
      skillBuckets[stat.skill].attempts += stat.attempts;
      skillBuckets[stat.skill].correct += stat.correct;
    }
  }

  const accuracy = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : null;

  // Compute day streak: consecutive days with actions >= 1 ending today (or yesterday if today is still 0)
  const today = getLocalDateKey();
  const yesterday = shiftDateKey(today, -1);
  let cursor = null;
  if ((state.dailyActivity[today]?.actions || 0) > 0) {
    cursor = today;
  } else if ((state.dailyActivity[yesterday]?.actions || 0) > 0) {
    cursor = yesterday;
  }

  let streak = 0;
  while (cursor && (state.dailyActivity[cursor]?.actions || 0) > 0) {
    streak += 1;
    cursor = shiftDateKey(cursor, -1);
  }

  // Last 14 days
  const last14 = [];
  for (let offset = -13; offset <= 0; offset += 1) {
    const key = shiftDateKey(today, offset);
    const entry = state.dailyActivity[key] || { actions: 0, answered: 0, correct: 0 };
    last14.push({
      dateKey: key,
      label: formatShortDate(key),
      weekday: formatWeekdayInitial(key),
      isToday: offset === 0,
      actions: entry.actions,
      answered: entry.answered,
      correct: entry.correct,
    });
  }

  const skillMastery = SKILLS.map((skill) => {
    const bucket = skillBuckets[skill.id];
    const pct = bucket.attempts > 0 ? Math.round((bucket.correct / bucket.attempts) * 100) : 0;
    return {
      ...skill,
      attempts: bucket.attempts,
      correct: bucket.correct,
      percent: pct,
    };
  });

  return {
    lessonsDone: state.completedLessons.length,
    lessonsTotal: LESSONS.length,
    readingsDone: state.completedReadings.length,
    readingsTotal: READINGS.length,
    knownWords: state.knownWords.length,
    totalWords: VOCAB.length,
    totalAttempts,
    totalCorrect,
    accuracy,
    streak,
    last14,
    skillMastery,
    mistakesCount: state.mistakes.length,
  };
}

// ======================== AUDIO ENGINE (Web Speech API) ========================
const audioState = {
  playbackToken: 0,
  isPlayingAll: false,
  activeSentenceId: null,
  activeTimer: null,
  bannerDismissed: false,
  noticeText: '',
  voicesReady: false,
};

function getKoreanVoice() {
  if (!('speechSynthesis' in window)) return { supported: false, voice: null, voicesLoaded: false };
  const voices = window.speechSynthesis.getVoices() || [];
  const koVoice =
    voices.find((v) => v.lang && v.lang.toLowerCase() === 'ko-kr') ||
    voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('ko')) ||
    null;
  return {
    supported: true,
    voice: koVoice,
    voicesLoaded: voices.length > 0,
  };
}

if ('speechSynthesis' in window && typeof window.speechSynthesis.addEventListener === 'function') {
  window.speechSynthesis.addEventListener('voiceschanged', () => {
    audioState.voicesReady = true;
  });
}

function showAudioNotice(message) {
  audioState.noticeText = message;
  audioState.bannerDismissed = false;
  const banner = document.getElementById('audio-banner');
  if (!banner) return;
  if (!message) {
    banner.hidden = true;
    banner.innerHTML = '';
    return;
  }
  banner.hidden = false;
  banner.innerHTML = `
    <div class="audio-banner-inner">
      <span class="audio-banner-icon">${iconSvg('alert', 16)}</span>
      <span class="audio-banner-text">${escapeHtml(message)}</span>
      <button type="button" class="audio-banner-close" data-action="dismiss-audio-banner" aria-label="Dismiss audio notice">
        ${iconSvg('close', 15)}
      </button>
    </div>
  `;
}

function syncSpeakingHighlights() {
  document.querySelectorAll('[data-sentence-id]').forEach((el) => {
    const isActive = el.getAttribute('data-sentence-id') === audioState.activeSentenceId;
    el.classList.toggle('is-speaking', isActive);
  });

  document.querySelectorAll('[data-action="play-all-reading"], [data-action="play-all-guided"]').forEach((btn) => {
    if (audioState.isPlayingAll) {
      btn.setAttribute('aria-pressed', 'true');
      btn.innerHTML = `${iconSvg('stop', 16)} <span>Stop audio</span>`;
    } else {
      btn.setAttribute('aria-pressed', 'false');
      btn.innerHTML = `${iconSvg('speaker', 16)} <span>Play all</span>`;
    }
  });
}

function stopAudio() {
  audioState.playbackToken += 1;
  audioState.isPlayingAll = false;
  audioState.activeSentenceId = null;
  if (audioState.activeTimer) {
    clearTimeout(audioState.activeTimer);
    audioState.activeTimer = null;
  }
  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser cancel quirk
    }
  }
  syncSpeakingHighlights();
}

function speakKorean(text, { sentenceId = null, onDone = null } = {}) {
  if (!text) return;
  stopAudio();
  const token = audioState.playbackToken;
  audioState.activeSentenceId = sentenceId;
  syncSpeakingHighlights();

  if (!('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance === 'undefined') {
    showAudioNotice(
      'Browser speech audio is unavailable here — follow the romanization line beneath each Korean word or sentence.'
    );
    audioState.activeTimer = setTimeout(() => {
      if (token !== audioState.playbackToken) return;
      audioState.activeSentenceId = null;
      syncSpeakingHighlights();
      if (onDone) onDone(token);
    }, 900);
    return;
  }

  const { voice, voicesLoaded } = getKoreanVoice();
  if (voicesLoaded && !voice) {
    showAudioNotice(
      'No Korean (ko-KR) voice is installed on this browser or system yet — use the romanization guide below each line.'
    );
    audioState.activeTimer = setTimeout(() => {
      if (token !== audioState.playbackToken) return;
      audioState.activeSentenceId = null;
      syncSpeakingHighlights();
      if (onDone) onDone(token);
    }, 1100);
    return;
  }

  try {
    const utterance = new window.SpeechSynthesisUtterance(text);
    utterance.lang = 'ko-KR';
    utterance.rate = 0.78;
    utterance.pitch = 1;
    if (voice) utterance.voice = voice;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (audioState.activeTimer) {
        clearTimeout(audioState.activeTimer);
        audioState.activeTimer = null;
      }
      if (token !== audioState.playbackToken) return;
      audioState.activeSentenceId = null;
      syncSpeakingHighlights();
      if (onDone) onDone(token);
    };

    utterance.onend = finish;
    utterance.onerror = () => {
      if (!audioState.bannerDismissed && !voice) {
        showAudioNotice(
          'Speech playback could not find a Korean voice here — the romanization guide remains available below each line.'
        );
      }
      finish();
    };

    // Safety guard in case headless environments neither fire onend nor onerror
    const fallbackMs = Math.min(7500, Math.max(1600, text.length * 160));
    audioState.activeTimer = setTimeout(finish, fallbackMs);

    window.speechSynthesis.speak(utterance);
  } catch {
    showAudioNotice(
      'Speech playback could not start in this browser — use the romanization guide below each line.'
    );
    audioState.activeSentenceId = null;
    syncSpeakingHighlights();
    if (onDone) onDone(token);
  }
}

function playSentenceSequence(sentences) {
  if (!Array.isArray(sentences) || sentences.length === 0) return;
  if (audioState.isPlayingAll) {
    stopAudio();
    return;
  }
  stopAudio();
  const sequenceToken = audioState.playbackToken;
  audioState.isPlayingAll = true;
  syncSpeakingHighlights();

  const step = (index) => {
    if (sequenceToken !== audioState.playbackToken) return;
    if (index >= sentences.length) {
      audioState.isPlayingAll = false;
      audioState.activeSentenceId = null;
      syncSpeakingHighlights();
      return;
    }

    const item = sentences[index];
    audioState.activeSentenceId = item.id;
    syncSpeakingHighlights();

    const scheduleNext = () => {
      if (sequenceToken !== audioState.playbackToken) return;
      audioState.activeTimer = setTimeout(() => step(index + 1), 320);
    };

    if (!('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance === 'undefined') {
      showAudioNotice(
        'Browser speech audio is unavailable here — stepping through sentences visually with the romanization guide.'
      );
      audioState.activeTimer = setTimeout(scheduleNext, 900);
      return;
    }

    const { voice, voicesLoaded } = getKoreanVoice();
    if (voicesLoaded && !voice) {
      showAudioNotice(
        'No Korean (ko-KR) voice is installed on this browser or system yet — highlighting each sentence with romanization instead.'
      );
      audioState.activeTimer = setTimeout(scheduleNext, 1100);
      return;
    }

    try {
      const utterance = new window.SpeechSynthesisUtterance(item.ko);
      utterance.lang = 'ko-KR';
      utterance.rate = 0.78;
      if (voice) utterance.voice = voice;

      let settled = false;
      const doneOne = () => {
        if (settled) return;
        settled = true;
        if (audioState.activeTimer) {
          clearTimeout(audioState.activeTimer);
          audioState.activeTimer = null;
        }
        scheduleNext();
      };

      utterance.onend = doneOne;
      utterance.onerror = () => {
        if (!voice) {
          showAudioNotice(
            'No Korean (ko-KR) voice detected — highlighting each sentence cleanly with romanization.'
          );
        }
        doneOne();
      };

      const fallbackMs = Math.min(7500, Math.max(1600, item.ko.length * 160));
      audioState.activeTimer = setTimeout(doneOne, fallbackMs);

      window.speechSynthesis.speak(utterance);
    } catch {
      scheduleNext();
    }
  };

  step(0);
}

// ======================== TRANSIENT UI STATE ========================
const inlineQuizState = {}; // [questionId]: { selected: number|null, checked: boolean, isCorrect: boolean }

const readingUi = {
  levelFilter: 'all', // 'all' | '1' | '2' | '3'
  showEnglish: false,
  showRomanization: true,
  activeGloss: null, // { phrase, ro, en, note }
  guidedShowEnglish: false,
};

const wordbookUi = {
  query: '',
  category: 'all',
  knownFilter: 'all', // 'all' | 'learning' | 'known'
  mode: 'library', // 'library' | 'flashcards'
  flashDeck: [],
  flashIndex: 0,
  flashRevealed: false,
  flashShowHint: false,
  flashReviewed: 0,
  flashKnownThisRound: 0,
};

const practiceUi = {
  view: 'hub', // 'hub' | 'guard' | 'quiz' | 'results' | 'match'
  mode: 'smart',
  guardInfo: null, // { mode, title, reason, nextLesson, nextReading }
  session: null, // { title, subtitle, mode, questions, currentIndex, selected, checked, answers }
  match: null, // { pairs, koCards, enCards, selectedKoId, selectedEnId, matchedIds, attempts, feedbackType, feedbackText }
};

// ======================== ROUTING ========================
function parseRoute() {
  const rawHash = window.location.hash || '#/today';
  const cleaned = rawHash.replace(/^#/, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length === 0 || parts[0] === 'today') {
    return { name: 'today', nav: 'today', title: 'Today' };
  }
  if (parts[0] === 'path') {
    return { name: 'path', nav: 'path', title: 'Learning path' };
  }
  if (parts[0] === 'lesson' && parts[1]) {
    return { name: 'lesson', nav: 'path', id: parts[1], title: 'Lesson' };
  }
  if (parts[0] === 'readings') {
    return { name: 'readings', nav: 'readings', title: 'Reading room' };
  }
  if (parts[0] === 'reading' && parts[1]) {
    return { name: 'reading', nav: 'readings', id: parts[1], title: 'Passage' };
  }
  if (parts[0] === 'practice') {
    return { name: 'practice', nav: 'practice', sub: parts[1] || null, title: 'Practice studio' };
  }
  if (parts[0] === 'wordbook') {
    return { name: 'wordbook', nav: 'wordbook', title: 'Wordbook' };
  }
  if (parts[0] === 'progress') {
    return { name: 'progress', nav: 'progress', title: 'Progress' };
  }
  return { name: 'notfound', nav: 'today', title: 'Not found' };
}

function updateNavActiveState(route) {
  document.querySelectorAll('[data-nav]').forEach((el) => {
    const isMatch = el.getAttribute('data-nav') === route.nav;
    el.classList.toggle('is-active', isMatch);
    if (isMatch) {
      el.setAttribute('aria-current', 'page');
    } else {
      el.removeAttribute('aria-current');
    }
  });

  const mobileContext = document.getElementById('mobile-context');
  if (mobileContext) {
    mobileContext.textContent = route.title;
  }
}

function renderSidebarSummary() {
  const host = document.getElementById('sidebar-summary');
  if (!host) return;
  const metrics = computeProgressMetrics();
  const nextLesson = getNextRecommendedLesson();
  const pct = Math.round((metrics.lessonsDone / metrics.lessonsTotal) * 100);
  const ctaHref = nextLesson ? `#/lesson/${nextLesson.id}` : '#/readings';
  const ctaLabel = nextLesson ? `Continue Lesson ${nextLesson.number}` : 'Open Reading Room';

  host.innerHTML = `
    <div class="sidebar-card">
      <div class="sidebar-card-head">
        <span>Study progress</span>
        <strong>${metrics.lessonsDone}/${metrics.lessonsTotal} lessons</strong>
      </div>
      <div class="sidebar-meter" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Course progress">
        <span style="width: ${pct}%"></span>
      </div>
      <p class="sidebar-card-sub">${metrics.readingsDone}/${metrics.readingsTotal} readings · ${metrics.knownWords} known words</p>
      <a class="sidebar-resume-btn" href="${escapeHtml(ctaHref)}">
        <span>${escapeHtml(ctaLabel)}</span>
        ${iconSvg('arrowRight', 15)}
      </a>
    </div>
  `;
}

// ======================== SHARED QUIZ RENDERER ========================
function renderQuestionBlock(question, qState, { mode = 'inline', index = 0, total = 1 } = {}) {
  const selected = qState?.selected ?? null;
  const checked = Boolean(qState?.checked);
  const isCorrect = checked && selected === question.answerIndex;

  const choicesHtml = question.choices
    .map((choiceText, choiceIdx) => {
      const isSelected = selected === choiceIdx;
      const isRightChoice = choiceIdx === question.answerIndex;
      let statusClass = '';
      if (checked) {
        if (isRightChoice) statusClass = 'is-correct-choice';
        else if (isSelected && !isRightChoice) statusClass = 'is-wrong-choice';
      } else if (isSelected) {
        statusClass = 'is-selected';
      }

      const inputId = `${mode}-${question.id}-opt-${choiceIdx}`;
      return `
        <label class="quiz-option ${statusClass}" for="${escapeHtml(inputId)}">
          <input
            type="radio"
            id="${escapeHtml(inputId)}"
            name="quiz-${escapeHtml(mode)}-${escapeHtml(question.id)}"
            value="${choiceIdx}"
            data-action="${mode === 'session' ? 'select-session-option' : 'select-inline-option'}"
            data-question-id="${escapeHtml(question.id)}"
            data-choice-index="${choiceIdx}"
            ${isSelected ? 'checked' : ''}
            ${checked ? 'disabled' : ''}
          >
          <span class="quiz-radio-dot" aria-hidden="true"></span>
          <span class="quiz-option-text">${escapeHtml(choiceText)}</span>
          ${
            checked && isRightChoice
              ? `<span class="quiz-option-badge ok">${iconSvg('check', 14)} Correct</span>`
              : checked && isSelected && !isRightChoice
                ? `<span class="quiz-option-badge err">${iconSvg('close', 14)} Your pick</span>`
                : ''
          }
        </label>
      `;
    })
    .join('');

  const feedbackHtml = checked
    ? `
      <div class="quiz-feedback ${isCorrect ? 'is-ok' : 'is-err'}" role="status" tabindex="-1">
        <p class="quiz-feedback-title">
          ${isCorrect ? 'Spot on!' : 'Not quite — look closely:'}
        </p>
        <p class="quiz-feedback-body">${escapeHtml(question.explanation)}</p>
      </div>
    `
    : '';

  let actionsHtml = '';
  if (mode === 'inline') {
    if (!checked) {
      actionsHtml = `
        <button
          type="button"
          class="btn btn-primary"
          data-action="check-inline-question"
          data-question-id="${escapeHtml(question.id)}"
          ${selected === null ? 'disabled' : ''}
        >
          Check answer
        </button>
      `;
    } else if (!isCorrect) {
      actionsHtml = `
        <button
          type="button"
          class="btn btn-secondary"
          data-action="retry-inline-question"
          data-question-id="${escapeHtml(question.id)}"
        >
          ${iconSvg('refresh', 15)} Try again
        </button>
      `;
    } else {
      actionsHtml = `
        <span class="inline-done-pill">${iconSvg('check', 15)} Answered cleanly</span>
      `;
    }
  } else {
    if (!checked) {
      actionsHtml = `
        <button
          type="button"
          class="btn btn-primary"
          data-action="check-session-question"
          ${selected === null ? 'disabled' : ''}
        >
          Check answer
        </button>
      `;
    } else {
      const nextLabel = index + 1 < total ? 'Next question' : 'See results';
      actionsHtml = `
        <button type="button" class="btn btn-primary" data-action="next-session-question">
          <span>${nextLabel}</span>
          ${iconSvg('arrowRight', 16)}
        </button>
      `;
    }
  }

  return `
    <article class="quiz-card" data-question-card="${escapeHtml(question.id)}" tabindex="-1">
      <div class="quiz-card-top">
        <span class="quiz-number">${mode === 'inline' ? `Check ${index + 1}` : `Question ${index + 1} of ${total}`}</span>
        <span class="skill-pill">${escapeHtml(question.skill)}</span>
      </div>
      <h3 class="quiz-prompt">${escapeHtml(question.prompt)}</h3>
      ${
        question.koDisplay
          ? `
            <div class="quiz-ko-box">
              <span class="quiz-ko-text" lang="ko">${escapeHtml(question.koDisplay)}</span>
              ${
                question.audioText
                  ? `<button type="button" class="icon-audio-btn" data-action="speak" data-text="${escapeHtml(question.audioText)}" aria-label="Listen to ${escapeHtml(question.audioText)}">${iconSvg('speaker', 17)}</button>`
                  : ''
              }
            </div>
          `
          : ''
      }
      <fieldset class="quiz-options">
        <legend class="sr-only">${escapeHtml(question.prompt)}</legend>
        ${choicesHtml}
      </fieldset>
      ${feedbackHtml}
      <div class="quiz-actions">${actionsHtml}</div>
    </article>
  `;
}

// ======================== PAGE: TODAY / HOME ========================
function renderTodayPage() {
  const metrics = computeProgressMetrics();
  const nextLesson = getNextRecommendedLesson();
  const nextReading = getNextRecommendedReading();
  const isBrandNew =
    metrics.lessonsDone === 0 &&
    metrics.readingsDone === 0 &&
    metrics.totalAttempts === 0 &&
    metrics.knownWords === 0;

  let heroTitle = 'Begin with zero Korean, one calm line at a time.';
  let heroLead =
    'Hanbit (한빛, “a gleam of light”) takes you from unfamiliar shapes to reading real Korean passages — with plain-English explanations, slow audio, and zero clutter.';
  let primaryHref = '#/lesson/l01';
  let primaryLabel = 'Start Lesson 1: Six Starter Vowels';
  let secondaryHref = '#/path';
  let secondaryLabel = 'Browse all 12 lessons';

  if (!isBrandNew && nextLesson) {
    heroTitle = `Welcome back. Ready for Lesson ${nextLesson.number}?`;
    heroLead = `You have completed ${metrics.lessonsDone} of ${metrics.lessonsTotal} lessons and ${metrics.readingsDone} of ${metrics.readingsTotal} graded readings. Next up: ${nextLesson.title} (${nextLesson.minutes} min).`;
    primaryHref = `#/lesson/${nextLesson.id}`;
    primaryLabel = `Continue Lesson ${nextLesson.number}: ${nextLesson.title}`;
    secondaryHref = '#/practice';
    secondaryLabel = 'Open Practice Studio';
  } else if (!isBrandNew && !nextLesson && nextReading) {
    heroTitle = 'All 12 foundations complete — keep reading!';
    heroLead = `You finished every starter lesson. Next recommended passage: ${nextReading.titleKo} (${nextReading.titleEn}).`;
    primaryHref = `#/reading/${nextReading.id}`;
    primaryLabel = `Read ${nextReading.titleKo}`;
    secondaryHref = '#/practice';
    secondaryLabel = 'Smart Mixed Practice';
  } else if (!isBrandNew && !nextLesson && !nextReading) {
    heroTitle = 'Every starter lesson and passage finished!';
    heroLead = 'Keep your Korean warm with Smart Practice, Korean↔English word matching, or flashcard reviews.';
    primaryHref = '#/practice';
    primaryLabel = 'Start an 8-question practice round';
    secondaryHref = '#/wordbook';
    secondaryLabel = 'Review Wordbook';
  }

  const unitPreviews = UNITS.map((u) => {
    const doneInUnit = u.lessonIds.filter((id) => state.completedLessons.includes(id)).length;
    const isCurrent = nextLesson && nextLesson.unitId === u.id;
    return `
      <a class="unit-mini-card ${isCurrent ? 'is-current' : ''}" href="#/path">
        <div class="unit-mini-top">
          <span class="unit-tag">Unit ${u.number}</span>
          <span class="unit-tally">${doneInUnit}/${u.lessonIds.length}</span>
        </div>
        <h3 class="unit-mini-title">${escapeHtml(u.title)}</h3>
        <p class="unit-mini-ko" lang="ko">${escapeHtml(u.koreanTitle)}</p>
      </a>
    `;
  }).join('');

  const featuredReading = nextReading || READINGS[0];

  return `
    <section class="today-hero journal-card taped-top">
      <div class="hero-copy">
        <p class="eyebrow">Today’s study desk · <span lang="ko">오늘의 공부</span></p>
        <h1 class="display-title">${escapeHtml(heroTitle)}</h1>
        <p class="hero-lead">${escapeHtml(heroLead)}</p>
        <div class="hero-actions">
          <a class="btn btn-primary" href="${escapeHtml(primaryHref)}">
            <span>${escapeHtml(primaryLabel)}</span>
            ${iconSvg('arrowRight', 16)}
          </a>
          <a class="btn btn-secondary" href="${escapeHtml(secondaryHref)}">${escapeHtml(secondaryLabel)}</a>
        </div>
      </div>

      <aside class="hero-block-specimen" aria-label="Hangul sample block">
        <div class="wongoji-stamp">
          <span class="specimen-label">First sound cue</span>
          <div class="specimen-glyph" lang="ko">한빛</div>
          <div class="specimen-meta">han · bit — “a gleam of light”</div>
          <button type="button" class="btn btn-quiet btn-sm" data-action="speak" data-text="한빛" aria-label="Hear 한빛">
            ${iconSvg('speaker', 15)} <span>Hear 한빛</span>
          </button>
        </div>
      </aside>
    </section>

    <section class="glance-strip" aria-label="Progress at a glance">
      <div class="glance-item">
        <span class="glance-label">Lessons</span>
        <strong class="glance-val">${metrics.lessonsDone} <span class="glance-denom">/ ${metrics.lessonsTotal}</span></strong>
      </div>
      <div class="glance-item">
        <span class="glance-label">Readings</span>
        <strong class="glance-val">${metrics.readingsDone} <span class="glance-denom">/ ${metrics.readingsTotal}</span></strong>
      </div>
      <div class="glance-item">
        <span class="glance-label">Known words</span>
        <strong class="glance-val">${metrics.knownWords} <span class="glance-denom">/ ${metrics.totalWords}</span></strong>
      </div>
      <div class="glance-item">
        <span class="glance-label">Day streak</span>
        <strong class="glance-val">${metrics.streak} <span class="glance-denom">${metrics.streak === 1 ? 'day' : 'days'}</span></strong>
      </div>
    </section>

    <section class="today-grid">
      <div class="journal-card next-step-card">
        <div class="section-head">
          <div>
            <p class="eyebrow">Recommended next step</p>
            <h2 class="section-title">${
              nextLesson
                ? `Lesson ${nextLesson.number}: ${escapeHtml(nextLesson.title)}`
                : `Passage ${featuredReading.number}: ${escapeHtml(featuredReading.titleKo)}`
            }</h2>
          </div>
          <span class="time-pill">${nextLesson ? `${nextLesson.minutes} min` : `${featuredReading.minutes} min`}</span>
        </div>
        ${
          nextLesson
            ? `
              <div class="next-hangul-pill" lang="ko">${escapeHtml(nextLesson.hangulBadge)}</div>
              <p class="body-text">${escapeHtml(nextLesson.objective)}</p>
              <div class="card-footer-row">
                <a class="btn btn-primary" href="#/lesson/${escapeHtml(nextLesson.id)}">
                  <span>Open lesson</span>
                  ${iconSvg('arrowRight', 15)}
                </a>
                <a class="text-link" href="#/path">See full 4-unit path</a>
              </div>
            `
            : `
              <p class="body-text">${escapeHtml(featuredReading.intro)}</p>
              <div class="card-footer-row">
                <a class="btn btn-primary" href="#/reading/${escapeHtml(featuredReading.id)}">
                  <span>Read passage</span>
                  ${iconSvg('arrowRight', 15)}
                </a>
                <a class="text-link" href="#/readings">Browse all 9 readings</a>
              </div>
            `
        }
      </div>

      <div class="journal-card studio-preview-card">
        <p class="eyebrow">Daily study tools</p>
        <h2 class="section-title">Practice &amp; Reading Desk</h2>
        <div class="studio-links">
          <a class="studio-row" href="#/readings">
            <div>
              <strong>Reading Room (9 graded passages)</strong>
              <span>Sentence audio, clickable glosses &amp; translation toggle</span>
            </div>
            ${iconSvg('arrowRight', 16)}
          </a>
          <a class="studio-row" href="#/practice">
            <div>
              <strong>Practice Studio (${ALL_QUESTIONS.length} questions + match game)</strong>
              <span>${
                metrics.mistakesCount > 0
                  ? `${metrics.mistakesCount} missed ${metrics.mistakesCount === 1 ? 'item' : 'items'} queued for review`
                  : 'Adaptive 8-question sessions & 6-pair word match'
              }</span>
            </div>
            ${iconSvg('arrowRight', 16)}
          </a>
          <a class="studio-row" href="#/wordbook">
            <div>
              <strong>Wordbook (${VOCAB.length} beginner words)</strong>
              <span>Searchable library &amp; quick flashcard review</span>
            </div>
            ${iconSvg('arrowRight', 16)}
          </a>
        </div>
      </div>
    </section>

    <section class="journal-card path-preview-section">
      <div class="section-head">
        <div>
          <p class="eyebrow">Curriculum overview</p>
          <h2 class="section-title">Four units from zero to reading</h2>
        </div>
        <a class="btn btn-secondary btn-sm" href="#/path">Open Learning Path</a>
      </div>
      <div class="unit-mini-grid">
        ${unitPreviews}
      </div>
    </section>
  `;
}

// ======================== PAGE: LEARNING PATH ========================
function renderPathPage() {
  const nextLesson = getNextRecommendedLesson();
  const completedCount = state.completedLessons.length;

  const unitsHtml = UNITS.map((unit) => {
    const lessonsInUnit = unit.lessonIds.map((id) => LESSON_MAP.get(id)).filter(Boolean);
    const doneInUnit = lessonsInUnit.filter((l) => state.completedLessons.includes(l.id)).length;

    const lessonsHtml = lessonsInUnit
      .map((lesson) => {
        const isDone = state.completedLessons.includes(lesson.id);
        const isNext = nextLesson && nextLesson.id === lesson.id;
        let statusPill = '<span class="status-pill status-open">Open to explore</span>';
        if (isDone) {
          statusPill = `<span class="status-pill status-done">${iconSvg('check', 13)} Completed</span>`;
        } else if (isNext) {
          statusPill = '<span class="status-pill status-next">Up next</span>';
        }

        return `
          <article class="lesson-path-card ${isDone ? 'is-done' : ''} ${isNext ? 'is-next' : ''}">
            <div class="lesson-path-top">
              <span class="lesson-num">Lesson ${String(lesson.number).padStart(2, '0')}</span>
              ${statusPill}
            </div>
            <div class="lesson-hangul-line" lang="ko">${escapeHtml(lesson.hangulBadge)}</div>
            <h3 class="lesson-path-title">${escapeHtml(lesson.title)}</h3>
            <p class="lesson-path-desc">${escapeHtml(lesson.objective)}</p>
            <div class="lesson-path-foot">
              <span class="time-pill">${lesson.minutes} min</span>
              <a class="btn ${isNext ? 'btn-primary' : 'btn-secondary'} btn-sm" href="#/lesson/${escapeHtml(lesson.id)}">
                <span>${isDone ? 'Review' : isNext ? 'Start lesson' : 'Open'}</span>
                ${iconSvg('arrowRight', 14)}
              </a>
            </div>
          </article>
        `;
      })
      .join('');

    return `
      <section class="unit-block journal-card">
        <header class="unit-header">
          <div>
            <p class="eyebrow">Unit ${unit.number} · <span lang="ko">${escapeHtml(unit.koreanTitle)}</span></p>
            <h2 class="unit-title">${escapeHtml(unit.title)}</h2>
            <p class="unit-desc">${escapeHtml(unit.description)}</p>
          </div>
          <div class="unit-progress-badge">${doneInUnit} / ${lessonsInUnit.length} done</div>
        </header>
        <div class="lesson-path-grid">
          ${lessonsHtml}
        </div>
      </section>
    `;
  }).join('');

  return `
    <header class="page-header">
      <div>
        <p class="eyebrow">Structured sequence · ${completedCount} of ${LESSONS.length} completed</p>
        <h1 class="display-title">Learning Path</h1>
        <p class="page-lead">Follow the recommended order from Lesson 1 to Lesson 12. Every lesson stays open so you can revisit any topic freely whenever you like.</p>
      </div>
      ${
        nextLesson
          ? `<a class="btn btn-primary" href="#/lesson/${escapeHtml(nextLesson.id)}"><span>Jump to Lesson ${nextLesson.number}</span> ${iconSvg('arrowRight', 15)}</a>`
          : `<a class="btn btn-primary" href="#/readings"><span>Explore Reading Room</span> ${iconSvg('arrowRight', 15)}</a>`
      }
    </header>
    <div class="units-stack">${unitsHtml}</div>
  `;
}

// ======================== PAGE: LESSON READER ========================
function renderAnatomySvg(layoutType) {
  if (layoutType === 'side') {
    return `
      <svg viewBox="0 0 92 74" width="92" height="74" class="anatomy-svg" aria-hidden="true">
        <rect x="6" y="6" width="80" height="62" rx="8" fill="#FCF9F2" stroke="rgba(28,42,36,0.2)"/>
        <rect x="13" y="13" width="31" height="48" rx="5" fill="#DFECE3" stroke="#1F4A3C" stroke-dasharray="3 2"/>
        <rect x="49" y="13" width="30" height="48" rx="5" fill="#F3E2D8" stroke="#C95D42"/>
        <text x="28.5" y="42" text-anchor="middle" font-size="14" font-weight="700" fill="#1F4A3C">C</text>
        <text x="64" y="42" text-anchor="middle" font-size="14" font-weight="700" fill="#C95D42">V</text>
      </svg>
    `;
  }
  if (layoutType === 'stack') {
    return `
      <svg viewBox="0 0 92 74" width="92" height="74" class="anatomy-svg" aria-hidden="true">
        <rect x="6" y="6" width="80" height="62" rx="8" fill="#FCF9F2" stroke="rgba(28,42,36,0.2)"/>
        <rect x="14" y="12" width="64" height="23" rx="5" fill="#DFECE3" stroke="#1F4A3C" stroke-dasharray="3 2"/>
        <rect x="14" y="40" width="64" height="22" rx="5" fill="#F3E2D8" stroke="#C95D42"/>
        <text x="46" y="28" text-anchor="middle" font-size="13" font-weight="700" fill="#1F4A3C">C</text>
        <text x="46" y="55" text-anchor="middle" font-size="13" font-weight="700" fill="#C95D42">V</text>
      </svg>
    `;
  }
  return `
    <svg viewBox="0 0 92 74" width="92" height="74" class="anatomy-svg" aria-hidden="true">
      <rect x="6" y="6" width="80" height="62" rx="8" fill="#FCF9F2" stroke="rgba(28,42,36,0.2)"/>
      <rect x="13" y="12" width="31" height="28" rx="4" fill="#DFECE3" stroke="#1F4A3C" stroke-dasharray="3 2"/>
      <rect x="49" y="12" width="30" height="28" rx="4" fill="#F3E2D8" stroke="#C95D42"/>
      <rect x="13" y="44" width="66" height="18" rx="4" fill="#F7ECD8" stroke="#C88728"/>
      <text x="28.5" y="30" text-anchor="middle" font-size="12" font-weight="700" fill="#1F4A3C">C</text>
      <text x="64" y="30" text-anchor="middle" font-size="12" font-weight="700" fill="#C95D42">V</text>
      <text x="46" y="57" text-anchor="middle" font-size="11" font-weight="700" fill="#8C5912">받침</text>
    </svg>
  `;
}

function renderLessonSection(section) {
  if (section.type === 'prose') {
    return `
      <section class="lesson-section journal-card">
        <h2 class="section-title">${escapeHtml(section.title)}</h2>
        ${section.paragraphs.map((p) => `<p class="body-text">${escapeHtml(p)}</p>`).join('')}
      </section>
    `;
  }

  if (section.type === 'tiles') {
    const itemsHtml = section.items
      .map(
        (item) => `
          <div class="hangul-tile">
            <div class="tile-top">
              <span class="tile-tag">${escapeHtml(item.tag)}</span>
              <button
                type="button"
                class="icon-audio-btn"
                data-action="speak"
                data-text="${escapeHtml(item.audioText || item.ko)}"
                aria-label="Listen to ${escapeHtml(item.ko)}"
              >
                ${iconSvg('speaker', 16)}
              </button>
            </div>
            <div class="tile-ko" lang="ko">${escapeHtml(item.ko)}</div>
            <div class="tile-ro">${escapeHtml(item.ro)}</div>
            <div class="tile-sound">${escapeHtml(item.sound)}</div>
            <div class="tile-meaning">${escapeHtml(item.meaning)}</div>
          </div>
        `
      )
      .join('');

    return `
      <section class="lesson-section journal-card">
        <h2 class="section-title">${escapeHtml(section.title)}</h2>
        ${section.intro ? `<p class="section-intro">${escapeHtml(section.intro)}</p>` : ''}
        <div class="tiles-grid">${itemsHtml}</div>
      </section>
    `;
  }

  if (section.type === 'anatomy') {
    const blocksHtml = section.blocks
      .map(
        (b) => `
          <div class="anatomy-card">
            <div class="anatomy-visual">
              ${renderAnatomySvg(b.layoutType)}
              <div class="anatomy-result" lang="ko">${escapeHtml(b.result)}</div>
            </div>
            <div class="anatomy-parts">${escapeHtml(b.parts)}</div>
            <p class="anatomy-caption">${escapeHtml(b.caption)}</p>
          </div>
        `
      )
      .join('');

    return `
      <section class="lesson-section journal-card">
        <h2 class="section-title">${escapeHtml(section.title)}</h2>
        ${section.intro ? `<p class="section-intro">${escapeHtml(section.intro)}</p>` : ''}
        <div class="anatomy-grid">${blocksHtml}</div>
      </section>
    `;
  }

  if (section.type === 'comparison') {
    const pairsHtml = section.pairs
      .map(
        (pair) => `
          <div class="compare-pair">
            <div class="compare-half compare-left">
              <div class="compare-ko" lang="ko">${escapeHtml(pair.leftKo)}</div>
              <div class="compare-ro">${escapeHtml(pair.leftRo)}</div>
              <p class="compare-note">${escapeHtml(pair.leftNote)}</p>
            </div>
            <div class="compare-half compare-right">
              <div class="compare-ko" lang="ko">${escapeHtml(pair.rightKo)}</div>
              <div class="compare-ro">${escapeHtml(pair.rightRo)}</div>
              <p class="compare-note">${escapeHtml(pair.rightNote)}</p>
            </div>
          </div>
        `
      )
      .join('');

    return `
      <section class="lesson-section journal-card">
        <h2 class="section-title">${escapeHtml(section.title)}</h2>
        ${section.intro ? `<p class="section-intro">${escapeHtml(section.intro)}</p>` : ''}
        <div class="compare-stack">${pairsHtml}</div>
      </section>
    `;
  }

  if (section.type === 'tip') {
    return `
      <aside class="lesson-tip-card taped-top">
        <p class="eyebrow">Tutor’s notebook tip</p>
        <h2 class="tip-title">${escapeHtml(section.title)}</h2>
        <p class="body-text">${escapeHtml(section.body)}</p>
        ${
          section.exampleKo
            ? `
              <div class="tip-example">
                <div>
                  <div class="tip-ko" lang="ko">${escapeHtml(section.exampleKo)}</div>
                  <div class="tip-ro">${escapeHtml(section.exampleRo)}</div>
                  <div class="tip-en">${escapeHtml(section.exampleEn)}</div>
                </div>
                <button
                  type="button"
                  class="icon-audio-btn"
                  data-action="speak"
                  data-text="${escapeHtml(section.exampleKo)}"
                  aria-label="Listen to example ${escapeHtml(section.exampleKo)}"
                >
                  ${iconSvg('speaker', 16)}
                </button>
              </div>
            `
            : ''
        }
      </aside>
    `;
  }

  if (section.type === 'guidedPassage') {
    const rowsHtml = section.sentences
      .map(
        (s, idx) => `
          <div class="sentence-card" data-sentence-id="${escapeHtml(s.id)}">
            <div class="sentence-head">
              <span class="sentence-num">Line ${idx + 1}</span>
              <button
                type="button"
                class="icon-audio-btn"
                data-action="speak-sentence"
                data-sentence-id="${escapeHtml(s.id)}"
                data-text="${escapeHtml(s.ko)}"
                aria-label="Listen to line ${idx + 1}: ${escapeHtml(s.ko)}"
              >
                ${iconSvg('speaker', 16)}
              </button>
            </div>
            <p class="sentence-ko" lang="ko">${escapeHtml(s.ko)}</p>
            <p class="sentence-ro">${escapeHtml(s.ro)}</p>
            ${readingUi.guidedShowEnglish ? `<p class="sentence-en">${escapeHtml(s.en)}</p>` : ''}
            <p class="sentence-breakdown">${escapeHtml(s.breakdown)}</p>
          </div>
        `
      )
      .join('');

    return `
      <section class="lesson-section journal-card">
        <div class="section-head">
          <div>
            <h2 class="section-title">${escapeHtml(section.title)}</h2>
            <p class="section-intro">${escapeHtml(section.intro)}</p>
          </div>
        </div>
        <div class="reading-toolbar">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            data-action="play-all-guided"
            aria-pressed="${audioState.isPlayingAll ? 'true' : 'false'}"
          >
            ${audioState.isPlayingAll ? `${iconSvg('stop', 16)} <span>Stop audio</span>` : `${iconSvg('speaker', 16)} <span>Play all</span>`}
          </button>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-action="toggle-guided-english"
            aria-pressed="${readingUi.guidedShowEnglish ? 'true' : 'false'}"
          >
            ${iconSvg('eye', 16)} <span>${readingUi.guidedShowEnglish ? 'Hide English' : 'Show English'}</span>
          </button>
        </div>
        <div class="sentences-list">${rowsHtml}</div>
      </section>
    `;
  }

  return '';
}

function renderLessonPage(lessonId) {
  const lesson = LESSON_MAP.get(lessonId);
  if (!lesson) {
    return renderNotFoundPage(`Lesson "${lessonId}" was not found.`, '#/path', 'Return to Learning Path');
  }

  const unit = UNIT_MAP.get(lesson.unitId);
  const isDone = state.completedLessons.includes(lesson.id);
  const lessonIdx = LESSONS.findIndex((l) => l.id === lesson.id);
  const prevLesson = lessonIdx > 0 ? LESSONS[lessonIdx - 1] : null;
  const nextLesson = lessonIdx < LESSONS.length - 1 ? LESSONS[lessonIdx + 1] : null;

  const sectionsHtml = lesson.sections.map(renderLessonSection).join('');
  const checksHtml = lesson.checks
    .map((q, idx) => renderQuestionBlock(q, inlineQuizState[q.id], { mode: 'inline', index: idx, total: lesson.checks.length }))
    .join('');

  return `
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a class="text-link" href="#/path">${iconSvg('arrowLeft', 15)} Learning path</a>
      <span aria-hidden="true">/</span>
      <span>Unit ${unit?.number || ''} · Lesson ${lesson.number} of ${LESSONS.length}</span>
    </nav>

    <header class="lesson-hero journal-card">
      <div class="lesson-hero-meta">
        <span class="unit-tag">Unit ${unit?.number || ''} · ${escapeHtml(unit?.title || '')}</span>
        <span class="time-pill">${lesson.minutes} min</span>
      </div>
      <div class="lesson-hero-hangul" lang="ko">${escapeHtml(lesson.hangulBadge)}</div>
      <h1 class="display-title">${escapeHtml(lesson.title)}</h1>
      <p class="hero-lead">${escapeHtml(lesson.objective)}</p>
      <div class="lesson-hero-actions">
        <button
          type="button"
          class="btn ${isDone ? 'btn-completed' : 'btn-primary'}"
          data-action="toggle-lesson-complete"
          data-lesson-id="${escapeHtml(lesson.id)}"
          aria-pressed="${isDone ? 'true' : 'false'}"
        >
          ${iconSvg('check', 16)}
          <span>${isDone ? 'Completed — mark incomplete' : 'Mark lesson complete'}</span>
        </button>
      </div>
    </header>

    <div class="lesson-flow">
      ${sectionsHtml}
    </div>

    <section class="checks-section">
      <div class="checks-head">
        <p class="eyebrow">Quick checks</p>
        <h2 class="section-title">Check what stuck (3 short questions)</h2>
        <p class="body-text">Select an option, check your answer, and read the note underneath — even when you miss one, you can try again right here.</p>
      </div>
      <div class="checks-stack">${checksHtml}</div>
    </section>

    <footer class="lesson-bottom-bar journal-card">
      <div class="lesson-bottom-left">
        <button
          type="button"
          class="btn ${isDone ? 'btn-completed' : 'btn-primary'}"
          data-action="toggle-lesson-complete"
          data-lesson-id="${escapeHtml(lesson.id)}"
          aria-pressed="${isDone ? 'true' : 'false'}"
        >
          ${iconSvg('check', 16)}
          <span>${isDone ? 'Lesson completed' : 'Mark lesson complete'}</span>
        </button>
      </div>
      <div class="lesson-bottom-nav">
        ${
          prevLesson
            ? `<a class="btn btn-secondary" href="#/lesson/${escapeHtml(prevLesson.id)}">${iconSvg('arrowLeft', 15)} Lesson ${prevLesson.number}</a>`
            : ''
        }
        ${
          nextLesson
            ? `<a class="btn btn-primary" href="#/lesson/${escapeHtml(nextLesson.id)}">Next: Lesson ${nextLesson.number} ${iconSvg('arrowRight', 15)}</a>`
            : `<a class="btn btn-primary" href="#/readings">Open Reading Room ${iconSvg('arrowRight', 15)}</a>`
        }
      </div>
    </footer>
  `;
}

// ======================== PAGE: READING ROOM & READER ========================
function renderReadingsListPage() {
  const levels = [
    { id: 'all', label: 'All passages' },
    { id: '1', label: 'Level 1 · First words' },
    { id: '2', label: 'Level 2 · Short reads' },
    { id: '3', label: 'Level 3 · Little stories' },
  ];

  const filterButtons = levels
    .map(
      (lv) => `
        <button
          type="button"
          class="filter-pill ${readingUi.levelFilter === lv.id ? 'is-active' : ''}"
          data-action="filter-reading-level"
          data-level="${lv.id}"
          aria-pressed="${readingUi.levelFilter === lv.id ? 'true' : 'false'}"
        >
          ${escapeHtml(lv.label)}
        </button>
      `
    )
    .join('');

  const filtered = READINGS.filter(
    (r) => readingUi.levelFilter === 'all' || String(r.level) === readingUi.levelFilter
  );

  const cardsHtml = filtered
    .map((r) => {
      const isDone = state.completedReadings.includes(r.id);
      return `
        <article class="reading-card journal-card ${isDone ? 'is-done' : ''}">
          <div class="reading-card-top">
            <span class="level-badge level-${r.level}">Level ${r.level} · ${escapeHtml(r.levelLabel)}</span>
            ${
              isDone
                ? `<span class="status-pill status-done">${iconSvg('check', 13)} Finished</span>`
                : `<span class="time-pill">${r.minutes} min</span>`
            }
          </div>
          <h2 class="reading-card-ko" lang="ko">${escapeHtml(r.titleKo)}</h2>
          <p class="reading-card-en">${escapeHtml(r.titleEn)}</p>
          <p class="body-text">${escapeHtml(r.intro)}</p>
          <div class="reading-card-meta">
            <span>${r.sentences.length} sentences · ${r.questions.length} questions</span>
          </div>
          <div class="reading-card-foot">
            <a class="btn ${isDone ? 'btn-secondary' : 'btn-primary'} btn-sm" href="#/reading/${escapeHtml(r.id)}">
              <span>${isDone ? 'Read again' : 'Start reading'}</span>
              ${iconSvg('arrowRight', 14)}
            </a>
          </div>
        </article>
      `;
    })
    .join('');

  return `
    <header class="page-header">
      <div>
        <p class="eyebrow">Graded passages · ${state.completedReadings.length} of ${READINGS.length} finished</p>
        <h1 class="display-title">Reading Room</h1>
        <p class="page-lead">Nine original Korean stories across three gentle levels. Tap any highlighted Korean phrase for a quick gloss, listen sentence by sentence, and reveal English only when you want it.</p>
      </div>
    </header>

    <div class="filter-bar" role="group" aria-label="Filter passages by level">
      ${filterButtons}
    </div>

    <div class="readings-grid">${cardsHtml}</div>
  `;
}

function buildSentenceWithGlosses(sentenceText, glosses) {
  if (!Array.isArray(glosses) || glosses.length === 0) {
    return escapeHtml(sentenceText);
  }
  const sorted = [...glosses].sort((a, b) => b.phrase.length - a.phrase.length);
  const segments = [];
  let cursor = 0;

  while (cursor < sentenceText.length) {
    let matched = null;
    for (const g of sorted) {
      if (sentenceText.startsWith(g.phrase, cursor)) {
        matched = g;
        break;
      }
    }
    if (matched) {
      const isSelected = readingUi.activeGloss?.phrase === matched.phrase;
      segments.push(
        `<button type="button" class="gloss-token ${isSelected ? 'is-active' : ''}" data-action="select-gloss" data-phrase="${escapeHtml(matched.phrase)}">${escapeHtml(matched.phrase)}</button>`
      );
      cursor += matched.phrase.length;
    } else {
      let nextIdx = sentenceText.length;
      for (const g of sorted) {
        const idx = sentenceText.indexOf(g.phrase, cursor + 1);
        if (idx !== -1 && idx < nextIdx) nextIdx = idx;
      }
      segments.push(escapeHtml(sentenceText.slice(cursor, nextIdx)));
      cursor = nextIdx;
    }
  }

  return segments.join('');
}

function renderReadingDetailPage(readingId) {
  const reading = READING_MAP.get(readingId);
  if (!reading) {
    return renderNotFoundPage(`Passage "${readingId}" was not found.`, '#/readings', 'Back to Reading Room');
  }

  const isDone = state.completedReadings.includes(reading.id);
  const idx = READINGS.findIndex((r) => r.id === reading.id);
  const nextReading = idx < READINGS.length - 1 ? READINGS[idx + 1] : null;

  const sentencesHtml = reading.sentences
    .map(
      (s, sIdx) => `
        <article class="sentence-card" data-sentence-id="${escapeHtml(s.id)}">
          <div class="sentence-head">
            <span class="sentence-num">Sentence ${sIdx + 1}</span>
            <button
              type="button"
              class="icon-audio-btn"
              data-action="speak-sentence"
              data-sentence-id="${escapeHtml(s.id)}"
              data-text="${escapeHtml(s.ko)}"
              aria-label="Listen to sentence ${sIdx + 1}: ${escapeHtml(s.ko)}"
            >
              ${iconSvg('speaker', 16)}
            </button>
          </div>
          <p class="sentence-ko" lang="ko">${buildSentenceWithGlosses(s.ko, reading.glosses)}</p>
          ${readingUi.showRomanization ? `<p class="sentence-ro">${escapeHtml(s.ro)}</p>` : ''}
          ${readingUi.showEnglish ? `<p class="sentence-en">${escapeHtml(s.en)}</p>` : ''}
        </article>
      `
    )
    .join('');

  const activeGloss =
    readingUi.activeGloss && reading.glosses.some((g) => g.phrase === readingUi.activeGloss.phrase)
      ? reading.glosses.find((g) => g.phrase === readingUi.activeGloss.phrase)
      : null;

  const glossPanelHtml = activeGloss
    ? `
      <div class="gloss-inspector" role="region" aria-label="Selected phrase gloss">
        <div class="gloss-inspector-head">
          <span class="eyebrow">Selected gloss</span>
          <div class="gloss-head-actions">
            <button type="button" class="icon-audio-btn" data-action="speak" data-text="${escapeHtml(activeGloss.phrase)}" aria-label="Listen to ${escapeHtml(activeGloss.phrase)}">
              ${iconSvg('speaker', 15)}
            </button>
            <button type="button" class="btn btn-quiet btn-sm" data-action="clear-gloss" aria-label="Close gloss">
              ${iconSvg('close', 14)}
            </button>
          </div>
        </div>
        <div class="gloss-ko" lang="ko">${escapeHtml(activeGloss.phrase)}</div>
        <div class="gloss-ro">${escapeHtml(activeGloss.ro)}</div>
        <div class="gloss-en">${escapeHtml(activeGloss.en)}</div>
        <p class="gloss-note">${escapeHtml(activeGloss.note)}</p>
      </div>
    `
    : `
      <div class="gloss-inspector is-idle">
        <p class="eyebrow">Word &amp; phrase gloss</p>
        <p class="body-text">Tap any underlined Korean phrase inside the story to see its pronunciation, meaning, and grammar clue right here.</p>
      </div>
    `;

  const noticeHtml = reading.wordsToNotice
    .map(
      (item) => `
        <div class="notice-word-card">
          <div class="notice-word-head">
            <div>
              <strong class="notice-ko" lang="ko">${escapeHtml(item.ko)}</strong>
              <span class="notice-ro">${escapeHtml(item.ro)}</span>
            </div>
            <button type="button" class="icon-audio-btn" data-action="speak" data-text="${escapeHtml(item.ko)}" aria-label="Listen to ${escapeHtml(item.ko)}">
              ${iconSvg('speaker', 15)}
            </button>
          </div>
          <div class="notice-en">${escapeHtml(item.en)}</div>
          <p class="notice-why">${escapeHtml(item.why)}</p>
        </div>
      `
    )
    .join('');

  const questionsHtml = reading.questions
    .map((q, qIdx) =>
      renderQuestionBlock(q, inlineQuizState[q.id], { mode: 'inline', index: qIdx, total: reading.questions.length })
    )
    .join('');

  return `
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a class="text-link" href="#/readings">${iconSvg('arrowLeft', 15)} Reading room</a>
      <span aria-hidden="true">/</span>
      <span>Level ${reading.level} · Passage ${reading.number} of ${READINGS.length}</span>
    </nav>

    <header class="reading-hero journal-card">
      <div class="reading-hero-top">
        <span class="level-badge level-${reading.level}">Level ${reading.level} · ${escapeHtml(reading.levelLabel)}</span>
        <span class="time-pill">${reading.minutes} min read</span>
      </div>
      <h1 class="display-title reading-title-ko" lang="ko">${escapeHtml(reading.titleKo)}</h1>
      <p class="reading-title-en">${escapeHtml(reading.titleEn)}</p>
      <p class="hero-lead">${escapeHtml(reading.intro)}</p>

      <div class="reading-toolbar">
        <button
          type="button"
          class="btn btn-primary"
          data-action="play-all-reading"
          data-reading-id="${escapeHtml(reading.id)}"
          aria-pressed="${audioState.isPlayingAll ? 'true' : 'false'}"
        >
          ${audioState.isPlayingAll ? `${iconSvg('stop', 16)} <span>Stop audio</span>` : `${iconSvg('speaker', 16)} <span>Play all</span>`}
        </button>
        <button
          type="button"
          class="btn btn-secondary"
          data-action="toggle-reading-english"
          aria-pressed="${readingUi.showEnglish ? 'true' : 'false'}"
        >
          ${iconSvg('eye', 16)} <span>${readingUi.showEnglish ? 'Hide English translation' : 'Show English translation'}</span>
        </button>
        <button
          type="button"
          class="btn btn-quiet"
          data-action="toggle-reading-romanization"
          aria-pressed="${readingUi.showRomanization ? 'true' : 'false'}"
        >
          <span>${readingUi.showRomanization ? 'Hide romanization' : 'Show romanization'}</span>
        </button>
      </div>
    </header>

    <div class="reading-layout">
      <section class="reading-passage-col" aria-label="Korean passage">
        <div class="sentences-list">${sentencesHtml}</div>
      </section>
      <aside class="reading-side-col">
        ${glossPanelHtml}
      </aside>
    </div>

    <section class="journal-card notice-section">
      <p class="eyebrow">Words to notice</p>
      <h2 class="section-title">Key expressions in this passage</h2>
      <div class="notice-grid">${noticeHtml}</div>
    </section>

    <section class="checks-section">
      <div class="checks-head">
        <p class="eyebrow">Comprehension check</p>
        <h2 class="section-title">Did the passage make sense? (${reading.questions.length} questions)</h2>
      </div>
      <div class="checks-stack">${questionsHtml}</div>
    </section>

    <footer class="lesson-bottom-bar journal-card">
      <div class="lesson-bottom-left">
        <button
          type="button"
          class="btn ${isDone ? 'btn-completed' : 'btn-primary'}"
          data-action="toggle-reading-complete"
          data-reading-id="${escapeHtml(reading.id)}"
          aria-pressed="${isDone ? 'true' : 'false'}"
        >
          ${iconSvg('check', 16)}
          <span>${isDone ? 'Finished — mark unread' : 'Finish reading'}</span>
        </button>
        ${
          isDone
            ? `<button type="button" class="btn btn-secondary" data-action="read-again" data-reading-id="${escapeHtml(reading.id)}">${iconSvg('refresh', 15)} Read again fresh</button>`
            : ''
        }
      </div>
      <div class="lesson-bottom-nav">
        <a class="btn btn-secondary" href="#/readings">All passages</a>
        ${
          nextReading
            ? `<a class="btn btn-primary" href="#/reading/${escapeHtml(nextReading.id)}">Next passage ${iconSvg('arrowRight', 15)}</a>`
            : ''
        }
      </div>
    </footer>
  `;
}

// ======================== PAGE: PRACTICE STUDIO ========================
function getMaxUnlockedLessonIndex() {
  if (state.completedLessons.length === 0) return 1; // Starter Lessons 1-2 open on Day 1
  let highest = 0;
  for (const id of state.completedLessons) {
    const idx = LESSONS.findIndex((l) => l.id === id);
    if (idx > highest) highest = idx;
  }
  return Math.min(LESSONS.length - 1, highest + 1);
}

function buildSmartSessionQuestions() {
  const maxLessonIdx = getMaxUnlockedLessonIndex();
  const completedReadingSet = new Set(state.completedReadings);

  const eligible = ALL_QUESTIONS.filter((q) => {
    if (q.source === 'reading' && q.readingId) {
      return completedReadingSet.has(q.readingId) || state.completedLessons.length >= 9;
    }
    return (q.minLessonIndex ?? 0) <= maxLessonIdx;
  });

  // Prioritize: 1) mistakes in eligible, 2) unanswered, 3) rest
  const mistakePool = shuffleArray(eligible.filter((q) => state.mistakes.includes(q.id)));
  const unseenPool = shuffleArray(
    eligible.filter((q) => !state.mistakes.includes(q.id) && !state.questionStats[q.id])
  );
  const seenPool = shuffleArray(
    eligible.filter((q) => !state.mistakes.includes(q.id) && Boolean(state.questionStats[q.id]))
  );

  const picked = [];
  const usedIds = new Set();
  const addFrom = (arr, limit = 8) => {
    for (const q of arr) {
      if (picked.length >= limit) break;
      if (!usedIds.has(q.id)) {
        picked.push(q);
        usedIds.add(q.id);
      }
    }
  };

  addFrom(mistakePool, 3);
  addFrom(unseenPool, 8);
  addFrom(mistakePool, 8);
  addFrom(seenPool, 8);

  if (picked.length < 8) {
    addFrom(shuffleArray(ALL_QUESTIONS), 8);
  }

  return shuffleArray(picked).slice(0, 8);
}

function evaluateSkillGuard(mode) {
  const lessonsDone = state.completedLessons.length;
  const hasSentenceFoundation =
    ['l07', 'l08', 'l09'].every((id) => state.completedLessons.includes(id)) ||
    state.completedLessons.includes('l10') ||
    state.completedLessons.includes('l11');
  const hasReadingFoundation = state.completedReadings.length > 0 || lessonsDone >= 6;

  if (mode === 'sentences' && !hasSentenceFoundation) {
    return {
      mode,
      title: 'Sentences unlock smoothly after Unit 3',
      reason:
        'Sentence practice uses action verbs, topic/subject markers (은/는, 이/가), and polite endings taught in Lessons 9–11. Right now you are still building your Hangeul foundation — trying Sentences early can feel confusing.',
      recommendationText: 'Start with Lesson 1 or try Hangeul / Words practice first.',
      nextLesson: getNextRecommendedLesson() || LESSONS[0],
    };
  }

  if (mode === 'reading' && !hasReadingFoundation) {
    return {
      mode,
      title: 'Reading practice fits best after Hangeul basics',
      reason:
        'Reading comprehension checks draw from short Korean sentences and Reading Room passages. Finish Unit 2 (Lesson 6, 받침) or explore your first passage in the Reading Room first so these checks feel rewarding.',
      recommendationText: 'Try Reading 1 (카페에서) with audio & glosses, or keep moving along the Learning Path.',
      nextLesson: getNextRecommendedLesson() || LESSONS[0],
      nextReading: READINGS[0],
    };
  }

  return null;
}

function buildSkillSessionQuestions(mode) {
  const maxLessonIdx = getMaxUnlockedLessonIndex();
  const skillPool = ALL_QUESTIONS.filter((q) => q.skill === mode);

  const nearLevel = skillPool.filter((q) => (q.minLessonIndex ?? 0) <= Math.max(maxLessonIdx, 2));
  const pool = nearLevel.length >= 8 ? nearLevel : skillPool;

  const unseen = shuffleArray(pool.filter((q) => !state.questionStats[q.id]));
  const seen = shuffleArray(pool.filter((q) => Boolean(state.questionStats[q.id])));
  const combined = [...unseen, ...seen];

  if (combined.length < 8) {
    for (const q of shuffleArray(skillPool)) {
      if (!combined.some((x) => x.id === q.id)) combined.push(q);
    }
  }
  return combined.slice(0, 8);
}

function startQuizSession(mode, { bypassGuard = false } = {}) {
  if (mode === 'mistakes') {
    const mistakeQuestions = state.mistakes.map((id) => QUESTION_MAP.get(id)).filter(Boolean);
    if (mistakeQuestions.length === 0) {
      practiceUi.view = 'guard';
      practiceUi.guardInfo = {
        mode: 'mistakes',
        title: 'No mistakes waiting in your queue',
        reason:
          'Whenever you miss a question in a lesson check, reading check, or practice session, Hanbit collects it here so you can come back and clear it.',
        recommendationText: 'Run a Smart Mixed session to test what you know so far.',
        nextLesson: null,
        isEmptyMistakes: true,
      };
      renderCurrentRoute();
      const emptyGuardCard = document.querySelector('.guard-card');
      if (emptyGuardCard) emptyGuardCard.focus({ preventScroll: true });
      return;
    }

    practiceUi.view = 'quiz';
    practiceUi.mode = 'mistakes';
    practiceUi.session = {
      title: 'Review My Mistakes',
      subtitle: `${mistakeQuestions.length} queued ${mistakeQuestions.length === 1 ? 'item' : 'items'} — answer correctly to clear from your queue`,
      mode: 'mistakes',
      questions: mistakeQuestions.slice(0, 8),
      currentIndex: 0,
      selected: null,
      checked: false,
      answers: [],
    };
    renderCurrentRoute();
    window.scrollTo({ top: 0, behavior: 'auto' });
    focusQuizCard(practiceUi.session.questions[0].id);
    return;
  }

  if (!bypassGuard && (mode === 'sentences' || mode === 'reading')) {
    const guard = evaluateSkillGuard(mode);
    if (guard) {
      practiceUi.view = 'guard';
      practiceUi.guardInfo = guard;
      renderCurrentRoute();
      const guardCard = document.querySelector('.guard-card');
      if (guardCard) guardCard.focus({ preventScroll: true });
      return;
    }
  }

  const skillMeta = SKILLS.find((s) => s.id === mode);
  const questions = mode === 'smart' ? buildSmartSessionQuestions() : buildSkillSessionQuestions(mode);
  const unlockedNote =
    state.completedLessons.length === 0
      ? 'Starter focus (Lessons 1–2)'
      : `Adapted to ${state.completedLessons.length} completed ${state.completedLessons.length === 1 ? 'lesson' : 'lessons'}`;

  practiceUi.view = 'quiz';
  practiceUi.mode = mode;
  practiceUi.session = {
    title: mode === 'smart' ? 'Smart Mixed Practice' : `${skillMeta?.label || mode} Practice`,
    subtitle: mode === 'smart' ? unlockedNote : `${skillMeta?.subtitle || ''} · ${questions.length} questions`,
    mode,
    questions,
    currentIndex: 0,
    selected: null,
    checked: false,
    answers: [],
  };
  renderCurrentRoute();
  window.scrollTo({ top: 0, behavior: 'auto' });
  focusQuizCard(practiceUi.session.questions[0].id);
}

function startMatchGame() {
  const maxLessonIdx = Math.max(2, getMaxUnlockedLessonIndex());
  const unlockedVocab = VOCAB.filter((v) => {
    const lIdx = LESSONS.findIndex((l) => l.id === v.lessonId);
    return lIdx <= maxLessonIdx;
  });
  const pool = unlockedVocab.length >= 12 ? unlockedVocab : VOCAB.slice(0, 18);
  const pairs = shuffleArray(pool).slice(0, 6);

  practiceUi.view = 'match';
  practiceUi.match = {
    pairs,
    koCards: shuffleArray(pairs),
    enCards: shuffleArray(pairs),
    selectedKoId: null,
    selectedEnId: null,
    matchedIds: [],
    attempts: 0,
    feedbackType: 'idle', // 'idle' | 'ok' | 'err'
    feedbackText: 'Select one Korean word and its matching English meaning.',
    completedRecorded: false,
  };
  renderCurrentRoute();
  window.scrollTo({ top: 0, behavior: 'auto' });
  const firstMatch = document.querySelector('.match-ko:not(:disabled)');
  if (firstMatch) firstMatch.focus({ preventScroll: true });
}

function renderPracticeHub() {
  const mistakesCount = state.mistakes.length;
  const maxIdx = getMaxUnlockedLessonIndex();
  const smartContext =
    state.completedLessons.length === 0
      ? 'Ready for day one: draws gently from starter vowels, consonants, and first words.'
      : `Adapted around Lessons 1–${maxIdx + 1}${state.completedReadings.length ? ` plus your ${state.completedReadings.length} finished readings` : ''}${mistakesCount ? ` and ${mistakesCount} review items` : ''}.`;

  return `
    <header class="page-header">
      <div>
        <p class="eyebrow">${ALL_QUESTIONS.length} questions in pool · adaptive sessions</p>
        <h1 class="display-title">Practice Studio</h1>
        <p class="page-lead">Choose a calm 8-question drill, target a single skill, clear missed questions, or match Korean and English word cards.</p>
      </div>
    </header>

    <section class="practice-featured-grid">
      <article class="journal-card practice-hero-card taped-top">
        <p class="eyebrow">Recommended session</p>
        <h2 class="section-title">Smart Mixed Practice (8 questions)</h2>
        <p class="body-text">${escapeHtml(smartContext)}</p>
        <div class="card-footer-row">
          <button type="button" class="btn btn-primary" data-action="start-practice" data-mode="smart">
            <span>Start Smart Mix</span>
            ${iconSvg('arrowRight', 15)}
          </button>
        </div>
      </article>

      <article class="journal-card practice-hero-card">
        <p class="eyebrow">Different way to practice</p>
        <h2 class="section-title">Korean ↔ English Word Match</h2>
        <p class="body-text">Match 6 shuffled Korean words to their English meanings in a quick low-pressure board.</p>
        <div class="card-footer-row">
          <button type="button" class="btn btn-secondary" data-action="start-match">
            ${iconSvg('cards', 16)}
            <span>Play 6-pair match</span>
          </button>
        </div>
      </article>
    </section>

    <section class="journal-card">
      <p class="eyebrow">Focus by skill</p>
      <h2 class="section-title">Skill-specific 8-question drills</h2>
      <div class="skills-launch-grid">
        ${SKILLS.map(
          (skill) => `
            <article class="skill-launch-card">
              <h3>${escapeHtml(skill.label)}</h3>
              <p>${escapeHtml(skill.subtitle)}</p>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                data-action="start-practice"
                data-mode="${escapeHtml(skill.id)}"
              >
                <span>Practice ${escapeHtml(skill.label)}</span>
                ${iconSvg('arrowRight', 14)}
              </button>
            </article>
          `
        ).join('')}
      </div>
    </section>

    <section class="journal-card mistakes-banner-card">
      <div>
        <p class="eyebrow">Mistake review queue</p>
        <h2 class="section-title">Review my mistakes (${mistakesCount})</h2>
        <p class="body-text">${
          mistakesCount > 0
            ? `You have ${mistakesCount} missed ${mistakesCount === 1 ? 'question' : 'questions'} waiting. Answer each correctly to clear it from your queue.`
            : 'Nothing queued yet. Any question you miss anywhere in Hanbit automatically gathers here for gentle retry.'
        }</p>
      </div>
      <button type="button" class="btn ${mistakesCount > 0 ? 'btn-primary' : 'btn-secondary'}" data-action="start-practice" data-mode="mistakes">
        <span>${mistakesCount > 0 ? `Review ${Math.min(8, mistakesCount)} mistakes` : 'Open queue'}</span>
        ${iconSvg('arrowRight', 15)}
      </button>
    </section>
  `;
}

function renderPracticeGuard() {
  const g = practiceUi.guardInfo;
  if (!g) return renderPracticeHub();

  return `
    <div class="practice-topbar">
      <button type="button" class="btn btn-quiet btn-sm" data-action="practice-back-hub">
        ${iconSvg('arrowLeft', 15)} Back to Practice Studio
      </button>
    </div>

    <article class="journal-card guard-card" tabindex="-1">
      <p class="eyebrow">Gentle suggestion</p>
      <h1 class="display-title">${escapeHtml(g.title)}</h1>
      <p class="body-text">${escapeHtml(g.reason)}</p>
      <p class="body-text"><strong>Recommended next step:</strong> ${escapeHtml(g.recommendationText)}</p>
      <div class="guard-actions">
        ${
          g.isEmptyMistakes
            ? `<button type="button" class="btn btn-primary" data-action="start-practice" data-mode="smart">Try Smart Mixed Practice</button>`
            : g.nextReading
              ? `<a class="btn btn-primary" href="#/reading/${escapeHtml(g.nextReading.id)}">Open Reading 1: ${escapeHtml(g.nextReading.titleKo)}</a>`
              : g.nextLesson
                ? `<a class="btn btn-primary" href="#/lesson/${escapeHtml(g.nextLesson.id)}">Go to Lesson ${g.nextLesson.number}: ${escapeHtml(g.nextLesson.title)}</a>`
                : ''
        }
        ${
          !g.isEmptyMistakes
            ? `
              <button type="button" class="btn btn-secondary" data-action="start-practice-force" data-mode="${escapeHtml(g.mode)}">
                Preview ${escapeHtml(g.mode)} questions anyway
              </button>
            `
            : ''
        }
      </div>
    </article>
  `;
}

function renderPracticeQuiz() {
  const s = practiceUi.session;
  if (!s) return renderPracticeHub();

  const question = s.questions[s.currentIndex];
  const progressPct = Math.round(((s.currentIndex + (s.checked ? 1 : 0)) / s.questions.length) * 100);
  const qState = {
    selected: s.selected,
    checked: s.checked,
  };

  return `
    <div class="practice-topbar">
      <button type="button" class="btn btn-quiet btn-sm" data-action="practice-back-hub">
        ${iconSvg('arrowLeft', 15)} End session
      </button>
      <span class="practice-mode-label">${escapeHtml(s.title)}</span>
    </div>

    <div class="session-progress-wrap">
      <div class="session-progress-meta">
        <span>${escapeHtml(s.subtitle)}</span>
        <strong>${s.currentIndex + 1} / ${s.questions.length}</strong>
      </div>
      <div class="session-progress-bar" role="progressbar" aria-valuenow="${progressPct}" aria-valuemin="0" aria-valuemax="100" aria-label="Practice session progress">
        <span style="width: ${progressPct}%"></span>
      </div>
    </div>

    ${renderQuestionBlock(question, qState, {
      mode: 'session',
      index: s.currentIndex,
      total: s.questions.length,
    })}
  `;
}

function renderPracticeResults() {
  const s = practiceUi.session;
  if (!s) return renderPracticeHub();

  const total = s.answers.length;
  const correctCount = s.answers.filter((a) => a.isCorrect).length;
  const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  const missedInSession = s.answers.filter((a) => !a.isCorrect);

  const missedListHtml = missedInSession.length
    ? `
      <div class="results-missed">
        <h2 class="section-title">Items to review (${missedInSession.length})</h2>
        <div class="missed-review-list">
          ${missedInSession
            .map(
              (item) => `
                <article class="missed-review-item">
                  <p class="missed-q">${escapeHtml(item.question.prompt)}</p>
                  ${item.question.koDisplay ? `<div class="missed-ko" lang="ko">${escapeHtml(item.question.koDisplay)}</div>` : ''}
                  <p class="missed-ans">Correct answer: <strong>${escapeHtml(item.question.choices[item.question.answerIndex])}</strong></p>
                  <p class="missed-exp">${escapeHtml(item.question.explanation)}</p>
                </article>
              `
            )
            .join('')}
        </div>
      </div>
    `
    : `
      <div class="results-clean-note">
        <p>Every question in this round was answered cleanly — nicely done!</p>
      </div>
    `;

  return `
    <section class="journal-card results-card" tabindex="-1">
      <p class="eyebrow">Session complete</p>
      <h1 class="display-title">${correctCount} / ${total} correct (${pct}%)</h1>
      <p class="hero-lead">${
        pct >= 85
          ? 'Steady, confident recall. Your progress and skill mastery have been updated.'
          : 'Good work practicing — every checked answer strengthens recognition and updates your queue.'
      }</p>

      <div class="results-actions">
        <button type="button" class="btn btn-primary" data-action="start-practice" data-mode="${escapeHtml(s.mode)}">
          ${iconSvg('refresh', 15)} Practice another round
        </button>
        ${
          state.mistakes.length > 0
            ? `<button type="button" class="btn btn-secondary" data-action="start-practice" data-mode="mistakes">Review my mistakes (${state.mistakes.length})</button>`
            : ''
        }
        <button type="button" class="btn btn-quiet" data-action="practice-back-hub">Back to Practice Studio</button>
      </div>

      ${missedListHtml}
    </section>
  `;
}

function renderMatchGame() {
  const m = practiceUi.match;
  if (!m) return renderPracticeHub();

  const isComplete = m.matchedIds.length === m.pairs.length;
  const accuracy = m.attempts > 0 ? Math.round((m.matchedIds.length / m.attempts) * 100) : 100;

  const koColHtml = m.koCards
    .map((word) => {
      const matched = m.matchedIds.includes(word.id);
      const selected = m.selectedKoId === word.id;
      return `
        <div class="match-row">
          <button
            type="button"
            class="match-card match-ko ${matched ? 'is-matched' : ''} ${selected ? 'is-selected' : ''}"
            data-action="select-match-ko"
            data-word-id="${escapeHtml(word.id)}"
            aria-pressed="${selected ? 'true' : 'false'}"
            ${matched ? 'disabled' : ''}
          >
            <span class="match-ko-text" lang="ko">${escapeHtml(word.ko)}</span>
            ${matched ? `<span class="match-check">${iconSvg('check', 15)}</span>` : ''}
          </button>
          <button
            type="button"
            class="icon-audio-btn"
            data-action="speak"
            data-text="${escapeHtml(word.ko)}"
            aria-label="Listen to ${escapeHtml(word.ko)}"
          >
            ${iconSvg('speaker', 15)}
          </button>
        </div>
      `;
    })
    .join('');

  const enColHtml = m.enCards
    .map((word) => {
      const matched = m.matchedIds.includes(word.id);
      const selected = m.selectedEnId === word.id;
      return `
        <button
          type="button"
          class="match-card match-en ${matched ? 'is-matched' : ''} ${selected ? 'is-selected' : ''}"
          data-action="select-match-en"
          data-word-id="${escapeHtml(word.id)}"
          aria-pressed="${selected ? 'true' : 'false'}"
          ${matched ? 'disabled' : ''}
        >
          <span>${escapeHtml(word.en)}</span>
          ${matched ? `<span class="match-check">${iconSvg('check', 15)}</span>` : ''}
        </button>
      `;
    })
    .join('');

  return `
    <div class="practice-topbar">
      <button type="button" class="btn btn-quiet btn-sm" data-action="practice-back-hub">
        ${iconSvg('arrowLeft', 15)} Back to Practice Studio
      </button>
      <span class="practice-mode-label">Korean ↔ English Matching</span>
    </div>

    <section class="journal-card match-board-card">
      <div class="match-header">
        <div>
          <p class="eyebrow">6-pair matching round</p>
          <h1 class="section-title">Pair each Korean word with its English meaning</h1>
        </div>
        <div class="match-stats">
          <span class="match-stat-pill">Matched: <strong>${m.matchedIds.length} / ${m.pairs.length}</strong></span>
          <span class="match-stat-pill">Attempts: <strong>${m.attempts}</strong></span>
        </div>
      </div>

      <div class="match-feedback is-${m.feedbackType}" role="status">
        ${escapeHtml(m.feedbackText)}
      </div>

      <div class="match-columns">
        <div class="match-column" aria-label="Korean words">
          <h2 class="match-col-label">Korean</h2>
          <div class="match-list">${koColHtml}</div>
        </div>
        <div class="match-column" aria-label="English meanings">
          <h2 class="match-col-label">English</h2>
          <div class="match-list">${enColHtml}</div>
        </div>
      </div>

      ${
        isComplete
          ? `
            <div class="match-complete-bar">
              <div>
                <strong>Round complete!</strong>
                <span>Matched all ${m.pairs.length} pairs in ${m.attempts} attempts (${accuracy}% accuracy).</span>
              </div>
              <button type="button" class="btn btn-primary" data-action="start-match">
                ${iconSvg('refresh', 15)} Play another round
              </button>
            </div>
          `
          : `
            <div class="match-footer-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-action="start-match">
                ${iconSvg('refresh', 14)} Deal new 6 pairs
              </button>
            </div>
          `
      }
    </section>
  `;
}

function renderPracticePage() {
  if (practiceUi.view === 'guard') return renderPracticeGuard();
  if (practiceUi.view === 'quiz') return renderPracticeQuiz();
  if (practiceUi.view === 'results') return renderPracticeResults();
  if (practiceUi.view === 'match') return renderMatchGame();
  return renderPracticeHub();
}

// ======================== PAGE: WORDBOOK ========================
function getFilteredVocab() {
  const q = wordbookUi.query.trim().toLowerCase();
  return VOCAB.filter((w) => {
    if (wordbookUi.category !== 'all' && w.category !== wordbookUi.category) return false;
    const isKnown = state.knownWords.includes(w.id);
    if (wordbookUi.knownFilter === 'known' && !isKnown) return false;
    if (wordbookUi.knownFilter === 'learning' && isKnown) return false;
    if (!q) return true;
    return (
      w.ko.toLowerCase().includes(q) ||
      w.ro.toLowerCase().includes(q) ||
      w.en.toLowerCase().includes(q) ||
      w.note.toLowerCase().includes(q)
    );
  });
}

function renderWordbookListMarkup(filtered) {
  if (filtered.length === 0) {
    return `
      <div class="journal-card empty-state-card">
        <h2 class="section-title">No matching words</h2>
        <p class="body-text">No vocabulary entries matched your current search or filter.</p>
        <button type="button" class="btn btn-secondary" data-action="clear-wordbook-filters">Reset filters</button>
      </div>
    `;
  }

  return `
    <div class="vocab-grid">
      ${filtered
        .map((w) => {
          const isKnown = state.knownWords.includes(w.id);
          const lesson = LESSON_MAP.get(w.lessonId);
          return `
            <article class="vocab-card ${isKnown ? 'is-known' : ''}" data-word-card="${escapeHtml(w.id)}">
              <div class="vocab-card-top">
                <span class="vocab-source">Lesson ${lesson ? lesson.number : ''}</span>
                <button
                  type="button"
                  class="icon-audio-btn"
                  data-action="speak"
                  data-text="${escapeHtml(w.ko)}"
                  aria-label="Listen to ${escapeHtml(w.ko)}"
                >
                  ${iconSvg('speaker', 15)}
                </button>
              </div>
              <div class="vocab-ko" lang="ko">${escapeHtml(w.ko)}</div>
              <div class="vocab-ro">${escapeHtml(w.ro)}</div>
              <div class="vocab-en">${escapeHtml(w.en)}</div>
              <p class="vocab-note">${escapeHtml(w.note)}</p>
              <div class="vocab-example">
                <span lang="ko">${escapeHtml(w.exampleKo)}</span>
                <small>${escapeHtml(w.exampleEn)}</small>
              </div>
              <button
                type="button"
                class="btn ${isKnown ? 'btn-completed' : 'btn-secondary'} btn-sm vocab-know-btn"
                data-action="toggle-word-known"
                data-word-id="${escapeHtml(w.id)}"
                aria-pressed="${isKnown ? 'true' : 'false'}"
              >
                ${isKnown ? `${iconSvg('check', 14)} Known` : 'I know this'}
              </button>
            </article>
          `;
        })
        .join('')}
    </div>
  `;
}

function startFlashcardsRound() {
  const filtered = getFilteredVocab();
  const learningFirst = filtered.filter((w) => !state.knownWords.includes(w.id));
  const pool = learningFirst.length > 0 ? learningFirst : filtered.length > 0 ? filtered : VOCAB;
  wordbookUi.mode = 'flashcards';
  wordbookUi.flashDeck = shuffleArray(pool).slice(0, 12);
  wordbookUi.flashIndex = 0;
  wordbookUi.flashRevealed = false;
  wordbookUi.flashShowHint = false;
  wordbookUi.flashReviewed = 0;
  wordbookUi.flashKnownThisRound = 0;
  renderCurrentRoute();
  const revealButton = document.querySelector('[data-action="flashcard-reveal"]');
  if (revealButton) revealButton.focus({ preventScroll: true });
}

function renderFlashcardsView() {
  const deck = wordbookUi.flashDeck;
  if (!deck || deck.length === 0 || wordbookUi.flashIndex >= deck.length) {
    return `
      <section class="journal-card flashcard-done-card">
        <p class="eyebrow">Flashcard review complete</p>
        <h2 class="display-title">Reviewed ${wordbookUi.flashReviewed} cards</h2>
        <p class="hero-lead">You marked ${wordbookUi.flashKnownThisRound} cards as known in this round. Total known words: ${state.knownWords.length} / ${VOCAB.length}.</p>
        <div class="guard-actions">
          <button type="button" class="btn btn-primary" data-action="start-flashcards">Review another set</button>
          <button type="button" class="btn btn-secondary" data-action="wordbook-mode" data-mode="library">Back to Wordbook</button>
        </div>
      </section>
    `;
  }

  const card = deck[wordbookUi.flashIndex];
  const isKnown = state.knownWords.includes(card.id);

  return `
    <div class="flashcard-stage">
      <div class="flashcard-progress">
        <span>Card ${wordbookUi.flashIndex + 1} of ${deck.length}</span>
        <span>${isKnown ? 'Currently marked known' : 'Still practicing'}</span>
      </div>

      <article class="journal-card flashcard ${wordbookUi.flashRevealed ? 'is-revealed' : ''}" tabindex="-1">
        <div class="flashcard-top">
          <span class="vocab-source">Unit ${card.unitId.replace('u', '')}</span>
          <button type="button" class="icon-audio-btn" data-action="speak" data-text="${escapeHtml(card.ko)}" aria-label="Listen to ${escapeHtml(card.ko)}">
            ${iconSvg('speaker', 17)}
          </button>
        </div>

        <div class="flashcard-front">
          <div class="flashcard-ko" lang="ko">${escapeHtml(card.ko)}</div>
          ${
            wordbookUi.flashShowHint && !wordbookUi.flashRevealed
              ? `<div class="flashcard-hint">${escapeHtml(card.ro)}</div>`
              : ''
          }
        </div>

        ${
          wordbookUi.flashRevealed
            ? `
              <div class="flashcard-back">
                <div class="flashcard-ro">${escapeHtml(card.ro)}</div>
                <div class="flashcard-en">${escapeHtml(card.en)}</div>
                <p class="vocab-note">${escapeHtml(card.note)}</p>
                <div class="flashcard-example">
                  <span lang="ko">${escapeHtml(card.exampleKo)}</span>
                  <small>${escapeHtml(card.exampleRo)} · ${escapeHtml(card.exampleEn)}</small>
                </div>
              </div>
              <div class="flashcard-actions">
                <button type="button" class="btn btn-secondary" data-action="flashcard-mark" data-known="false">
                  Still learning
                </button>
                <button type="button" class="btn btn-primary" data-action="flashcard-mark" data-known="true">
                  ${iconSvg('check', 15)} I know this
                </button>
              </div>
            `
            : `
              <div class="flashcard-actions">
                <button type="button" class="btn btn-quiet btn-sm" data-action="flashcard-hint">
                  ${wordbookUi.flashShowHint ? 'Hide romanization hint' : 'Peek romanization'}
                </button>
                <button type="button" class="btn btn-primary" data-action="flashcard-reveal">
                  Reveal answer
                </button>
              </div>
            `
        }
      </article>
    </div>
  `;
}

function renderWordbookPage() {
  const filtered = getFilteredVocab();

  const headerHtml = `
    <header class="page-header">
      <div>
        <p class="eyebrow">${VOCAB.length} core words · <span id="wordbook-known-tally">${state.knownWords.length}</span> marked known</p>
        <h1 class="display-title">Wordbook</h1>
        <p class="page-lead">Every core word from the lessons and readings — searchable by Korean, romanization, or English, plus quick flashcards.</p>
      </div>
      <div class="wordbook-mode-switch" role="group" aria-label="Wordbook view mode">
        <button
          type="button"
          class="btn ${wordbookUi.mode === 'library' ? 'btn-primary' : 'btn-secondary'} btn-sm"
          data-action="wordbook-mode"
          data-mode="library"
        >
          Word list
        </button>
        <button
          type="button"
          class="btn ${wordbookUi.mode === 'flashcards' ? 'btn-primary' : 'btn-secondary'} btn-sm"
          data-action="start-flashcards"
        >
          ${iconSvg('cards', 15)} Flashcards
        </button>
      </div>
    </header>
  `;

  if (wordbookUi.mode === 'flashcards') {
    return `${headerHtml}${renderFlashcardsView()}`;
  }

  const categoryPills = VOCAB_CATEGORIES.map(
    (cat) => `
      <button
        type="button"
        class="filter-pill ${wordbookUi.category === cat.id ? 'is-active' : ''}"
        data-action="wordbook-category"
        data-category="${escapeHtml(cat.id)}"
        aria-pressed="${wordbookUi.category === cat.id ? 'true' : 'false'}"
      >
        ${escapeHtml(cat.label)}
      </button>
    `
  ).join('');

  const statusPills = [
    { id: 'all', label: 'All' },
    { id: 'learning', label: 'Still learning' },
    { id: 'known', label: 'Known' },
  ]
    .map(
      (st) => `
        <button
          type="button"
          class="filter-pill ${wordbookUi.knownFilter === st.id ? 'is-active' : ''}"
          data-action="wordbook-status"
          data-status="${st.id}"
          aria-pressed="${wordbookUi.knownFilter === st.id ? 'true' : 'false'}"
        >
          ${st.label}
        </button>
      `
    )
    .join('');

  return `
    ${headerHtml}

    <section class="journal-card wordbook-controls">
      <div class="search-row">
        <label class="sr-only" for="wordbook-search">Search vocabulary</label>
        <input
          id="wordbook-search"
          type="search"
          class="search-input"
          value="${escapeHtml(wordbookUi.query)}"
          placeholder="Search Korean (책), romanization (chaek), or English (book)..."
          autocomplete="off"
        >
        <span class="wordbook-count" id="wordbook-count">Showing ${filtered.length} of ${VOCAB.length}</span>
      </div>
      <div class="filter-group-row">
        <div class="filter-bar" role="group" aria-label="Filter by topic">${categoryPills}</div>
        <div class="filter-bar" role="group" aria-label="Filter by known status">${statusPills}</div>
      </div>
    </section>

    <div id="wordbook-results">
      ${renderWordbookListMarkup(filtered)}
    </div>
  `;
}

// ======================== PAGE: PROGRESS ========================
function renderProgressPage() {
  const m = computeProgressMetrics();
  const maxActions = Math.max(1, ...m.last14.map((d) => d.actions));
  const totalActions14 = m.last14.reduce((sum, d) => sum + d.actions, 0);

  const barsHtml = m.last14
    .map((day) => {
      const heightPct = day.actions > 0 ? Math.max(16, Math.round((day.actions / maxActions) * 100)) : 0;
      return `
        <div class="activity-col ${day.isToday ? 'is-today' : ''}" title="${escapeHtml(day.label)}: ${day.actions} study actions">
          <div class="activity-bar-track">
            <div class="activity-bar-fill" style="height: ${heightPct}%"></div>
          </div>
          <span class="activity-day">${escapeHtml(day.weekday)}</span>
          <span class="activity-count">${day.actions}</span>
        </div>
      `;
    })
    .join('');

  const masteryHtml = m.skillMastery
    .map(
      (sk) => `
        <div class="mastery-row">
          <div class="mastery-head">
            <div>
              <strong>${escapeHtml(sk.label)}</strong>
              <span class="mastery-sub">${sk.attempts > 0 ? `${sk.correct} / ${sk.attempts} correct` : 'No questions answered yet'}</span>
            </div>
            <strong class="mastery-pct">${sk.attempts > 0 ? `${sk.percent}%` : '—'}</strong>
          </div>
          <div class="mastery-track" role="progressbar" aria-valuenow="${sk.percent}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeHtml(sk.label)} mastery">
            <span style="width: ${sk.percent}%"></span>
          </div>
        </div>
      `
    )
    .join('');

  return `
    <header class="page-header">
      <div>
        <p class="eyebrow">Real study record · stored locally on this device</p>
        <h1 class="display-title">Your Progress</h1>
        <p class="page-lead">Every number below comes strictly from your completed lessons, passages, word marks, and checked questions.</p>
      </div>
    </header>

    <section class="stats-grid" aria-label="Overall progress metrics">
      <article class="journal-card stat-card">
        <span class="glance-label">Lessons completed</span>
        <strong class="stat-big">${m.lessonsDone} <span>/ ${m.lessonsTotal}</span></strong>
      </article>
      <article class="journal-card stat-card">
        <span class="glance-label">Readings finished</span>
        <strong class="stat-big">${m.readingsDone} <span>/ ${m.readingsTotal}</span></strong>
      </article>
      <article class="journal-card stat-card">
        <span class="glance-label">Questions answered</span>
        <strong class="stat-big">${m.totalAttempts}</strong>
        <span class="stat-sub">Accuracy: ${m.accuracy !== null ? `${m.accuracy}%` : '—'}</span>
      </article>
      <article class="journal-card stat-card">
        <span class="glance-label">Current day streak</span>
        <strong class="stat-big">${m.streak} <span>${m.streak === 1 ? 'day' : 'days'}</span></strong>
        <span class="stat-sub">${m.knownWords} / ${m.totalWords} words known</span>
      </article>
    </section>

    <section class="progress-two-col">
      <article class="journal-card">
        <div class="section-head">
          <div>
            <p class="eyebrow">Activity rhythm</p>
            <h2 class="section-title">Last 14 days (${totalActions14} total actions)</h2>
          </div>
        </div>
        <div class="activity-chart" aria-label="Last 14 days activity chart">
          ${barsHtml}
        </div>
        <p class="chart-caption">${
          totalActions14 === 0
            ? 'No recorded activity yet. Complete a lesson check, reading, or practice session to start your chart.'
            : 'Counts include answered checks, finished lessons, completed readings, and words marked known.'
        }</p>
      </article>

      <article class="journal-card">
        <p class="eyebrow">Skill mastery</p>
        <h2 class="section-title">Accuracy by skill area</h2>
        <div class="mastery-list">${masteryHtml}</div>
      </article>
    </section>

    <section class="journal-card reset-zone">
      <div>
        <p class="eyebrow">Data &amp; privacy</p>
        <h2 class="section-title">Start fresh or clear browser storage</h2>
        <p class="body-text">All progress lives in your browser’s <code>localStorage</code> with no account required. Resetting permanently returns every counter to zero.</p>
      </div>
      <button type="button" class="btn btn-danger" data-action="open-reset-modal">
        Reset all progress
      </button>
    </section>
  `;
}

function renderNotFoundPage(message, backHref, backLabel) {
  return `
    <article class="journal-card empty-state-card">
      <p class="eyebrow">Page not found</p>
      <h1 class="display-title">We couldn’t find that study page</h1>
      <p class="body-text">${escapeHtml(message)}</p>
      <a class="btn btn-primary" href="${escapeHtml(backHref)}">${escapeHtml(backLabel)}</a>
    </article>
  `;
}

// ======================== MODAL (SAFE RESET CONFIRMATION) ========================
let lastFocusedBeforeModal = null;

function openResetModal() {
  lastFocusedBeforeModal = document.activeElement;
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-backdrop" data-action="close-modal">
      <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="reset-dialog-title">
        <h2 id="reset-dialog-title" class="section-title">Reset all Hanbit progress?</h2>
        <p class="body-text">
          This will clear your completed lessons (${state.completedLessons.length}), finished readings (${state.completedReadings.length}), answered questions, mistake queue, known words, and 14-day streak.
        </p>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-action="close-modal" id="modal-cancel-btn">Cancel</button>
          <button type="button" class="btn btn-danger" data-action="confirm-reset-progress" id="modal-confirm-btn">Yes, reset everything</button>
        </div>
      </div>
    </div>
  `;
  const cancelBtn = document.getElementById('modal-cancel-btn');
  if (cancelBtn) cancelBtn.focus();
}

function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
  if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
    lastFocusedBeforeModal.focus();
    lastFocusedBeforeModal = null;
  }
}

// ======================== MAIN RENDERER & EVENTS ========================
function renderCurrentRoute() {
  const route = parseRoute();
  updateNavActiveState(route);
  renderSidebarSummary();

  state.lastVisitedRoute = window.location.hash || '#/today';
  saveState();

  const appEl = document.getElementById('app');
  if (!appEl) return;
  const activeBeforeRender = document.activeElement;
  const focusSignature =
    activeBeforeRender && appEl.contains(activeBeforeRender) ? getFocusSignature(activeBeforeRender) : null;

  let html = '';
  if (route.name === 'today') {
    html = renderTodayPage();
  } else if (route.name === 'path') {
    html = renderPathPage();
  } else if (route.name === 'lesson') {
    html = renderLessonPage(route.id);
  } else if (route.name === 'readings') {
    html = renderReadingsListPage();
  } else if (route.name === 'reading') {
    html = renderReadingDetailPage(route.id);
  } else if (route.name === 'practice') {
    if (route.sub === 'match' && practiceUi.view !== 'match') {
      const maxLessonIdx = Math.max(2, getMaxUnlockedLessonIndex());
      const unlockedVocab = VOCAB.filter((v) => LESSONS.findIndex((l) => l.id === v.lessonId) <= maxLessonIdx);
      const pool = unlockedVocab.length >= 12 ? unlockedVocab : VOCAB.slice(0, 18);
      const pairs = shuffleArray(pool).slice(0, 6);
      practiceUi.view = 'match';
      practiceUi.match = {
        pairs,
        koCards: shuffleArray(pairs),
        enCards: shuffleArray(pairs),
        selectedKoId: null,
        selectedEnId: null,
        matchedIds: [],
        attempts: 0,
        feedbackType: 'idle',
        feedbackText: 'Select one Korean word and its matching English meaning.',
        completedRecorded: false,
      };
    }
    html = renderPracticePage();
  } else if (route.name === 'wordbook') {
    html = renderWordbookPage();
  } else if (route.name === 'progress') {
    html = renderProgressPage();
  } else {
    html = renderNotFoundPage('The requested link does not match any study view.', '#/today', 'Back to Today');
  }

  appEl.innerHTML = html;
  if (focusSignature) {
    const focusTarget = appEl.querySelector(focusSignature);
    if (focusTarget && typeof focusTarget.focus === 'function') {
      focusTarget.focus({ preventScroll: true });
    }
  }
  syncSpeakingHighlights();
}

function handleAppClick(event) {
  // The sidebar's "Practice studio" link is also the way back to the hub from
  // an active quiz or matching round. A hash-only click would otherwise leave
  // the in-memory practice view unchanged.
  const practiceNavLink = event.target.closest('a[href="#/practice"]');
  if (
    practiceNavLink &&
    window.location.hash === '#/practice' &&
    parseRoute().name === 'practice' &&
    practiceUi.view !== 'hub'
  ) {
    practiceUi.view = 'hub';
    practiceUi.session = null;
    practiceUi.match = null;
    renderCurrentRoute();
    window.scrollTo({ top: 0, behavior: 'auto' });
    return;
  }

  const target = event.target.closest('[data-action]');
  if (!target) return;
  const action = target.getAttribute('data-action');

  if (action === 'dismiss-audio-banner') {
    audioState.bannerDismissed = true;
    const banner = document.getElementById('audio-banner');
    if (banner) banner.hidden = true;
    return;
  }

  if (action === 'speak') {
    const text = target.getAttribute('data-text');
    speakKorean(text);
    return;
  }

  if (action === 'speak-sentence') {
    const text = target.getAttribute('data-text');
    const sentenceId = target.getAttribute('data-sentence-id');
    speakKorean(text, { sentenceId });
    return;
  }

  if (action === 'play-all-reading') {
    const reading = READING_MAP.get(target.getAttribute('data-reading-id'));
    if (reading) playSentenceSequence(reading.sentences);
    return;
  }

  if (action === 'play-all-guided') {
    const guided = LESSONS.find((l) => l.id === 'l12')?.sections.find((s) => s.type === 'guidedPassage');
    if (guided) playSentenceSequence(guided.sentences);
    return;
  }

  if (action === 'toggle-guided-english') {
    readingUi.guidedShowEnglish = !readingUi.guidedShowEnglish;
    renderCurrentRoute();
    return;
  }

  if (action === 'toggle-lesson-complete') {
    toggleLessonComplete(target.getAttribute('data-lesson-id'));
    renderCurrentRoute();
    return;
  }

  if (action === 'check-inline-question') {
    const qId = target.getAttribute('data-question-id');
    const q = QUESTION_MAP.get(qId);
    const qState = inlineQuizState[qId];
    if (!q || !qState || qState.selected === null) return;
    const isCorrect = qState.selected === q.answerIndex;
    qState.checked = true;
    qState.isCorrect = isCorrect;
    recordQuestionAttempt(q, isCorrect);
    renderCurrentRoute();
    focusQuizCard(qId);
    return;
  }

  if (action === 'retry-inline-question') {
    const qId = target.getAttribute('data-question-id');
    inlineQuizState[qId] = { selected: null, checked: false, isCorrect: false };
    renderCurrentRoute();
    focusQuizCard(qId);
    return;
  }

  if (action === 'filter-reading-level') {
    readingUi.levelFilter = target.getAttribute('data-level') || 'all';
    renderCurrentRoute();
    return;
  }

  if (action === 'toggle-reading-english') {
    readingUi.showEnglish = !readingUi.showEnglish;
    renderCurrentRoute();
    return;
  }

  if (action === 'toggle-reading-romanization') {
    readingUi.showRomanization = !readingUi.showRomanization;
    renderCurrentRoute();
    return;
  }

  if (action === 'select-gloss') {
    const phrase = target.getAttribute('data-phrase');
    const route = parseRoute();
    const reading = READING_MAP.get(route.id);
    if (reading) {
      const found = reading.glosses.find((g) => g.phrase === phrase) || null;
      readingUi.activeGloss = found;
      renderCurrentRoute();
    }
    return;
  }

  if (action === 'clear-gloss') {
    readingUi.activeGloss = null;
    renderCurrentRoute();
    return;
  }

  if (action === 'toggle-reading-complete') {
    toggleReadingComplete(target.getAttribute('data-reading-id'));
    renderCurrentRoute();
    return;
  }

  if (action === 'read-again') {
    const reading = READING_MAP.get(target.getAttribute('data-reading-id'));
    if (reading) {
      for (const q of reading.questions) {
        delete inlineQuizState[q.id];
      }
      readingUi.showEnglish = false;
      readingUi.activeGloss = null;
      renderCurrentRoute();
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    return;
  }

  // Practice Studio actions
  if (action === 'start-practice') {
    startQuizSession(target.getAttribute('data-mode') || 'smart');
    return;
  }

  if (action === 'start-practice-force') {
    startQuizSession(target.getAttribute('data-mode') || 'sentences', { bypassGuard: true });
    return;
  }

  if (action === 'practice-back-hub') {
    practiceUi.view = 'hub';
    practiceUi.session = null;
    practiceUi.match = null;
    renderCurrentRoute();
    window.scrollTo({ top: 0, behavior: 'auto' });
    const smartButton = document.querySelector('[data-action="start-practice"][data-mode="smart"]');
    if (smartButton) smartButton.focus({ preventScroll: true });
    return;
  }

  if (action === 'check-session-question') {
    const s = practiceUi.session;
    if (!s || s.selected === null || s.checked) return;
    const question = s.questions[s.currentIndex];
    const isCorrect = s.selected === question.answerIndex;
    s.checked = true;
    s.answers.push({ question, selected: s.selected, isCorrect });
    recordQuestionAttempt(question, isCorrect);
    renderCurrentRoute();
    focusQuizCard(question.id);
    return;
  }

  if (action === 'next-session-question') {
    const s = practiceUi.session;
    if (!s) return;
    if (s.currentIndex + 1 < s.questions.length) {
      s.currentIndex += 1;
      s.selected = null;
      s.checked = false;
      renderCurrentRoute();
      window.scrollTo({ top: 0, behavior: 'auto' });
      focusQuizCard(s.questions[s.currentIndex].id);
    } else {
      state.practiceSessionsCompleted += 1;
      saveState();
      practiceUi.view = 'results';
      renderCurrentRoute();
      window.scrollTo({ top: 0, behavior: 'auto' });
      const resultsCard = document.querySelector('.results-card');
      if (resultsCard) resultsCard.focus({ preventScroll: true });
    }
    return;
  }

  if (action === 'start-match') {
    startMatchGame();
    return;
  }

  if (action === 'select-match-ko' || action === 'select-match-en') {
    const m = practiceUi.match;
    if (!m) return;
    const wordId = target.getAttribute('data-word-id');
    if (m.matchedIds.includes(wordId)) return;

    if (action === 'select-match-ko') {
      m.selectedKoId = m.selectedKoId === wordId ? null : wordId;
    } else {
      m.selectedEnId = m.selectedEnId === wordId ? null : wordId;
    }

    if (m.selectedKoId && m.selectedEnId) {
      m.attempts += 1;
      if (m.selectedKoId === m.selectedEnId) {
        const matchedWord = VOCAB_MAP.get(m.selectedKoId);
        m.matchedIds = [...m.matchedIds, m.selectedKoId];
        m.feedbackType = 'ok';
        m.feedbackText = `Matched! ${matchedWord?.ko || ''} means "${matchedWord?.en || ''}".`;
        m.selectedKoId = null;
        m.selectedEnId = null;
        if (m.matchedIds.length === m.pairs.length && !m.completedRecorded) {
          m.completedRecorded = true;
          state.matchRoundsCompleted += 1;
          recordDailyAction({ actions: 1 });
          saveState();
        }
      } else {
        m.feedbackType = 'err';
        m.feedbackText = 'Not a match yet — compare the sounds and try another pair.';
        m.selectedKoId = null;
        m.selectedEnId = null;
      }
    }
    renderCurrentRoute();
    return;
  }

  // Wordbook actions
  if (action === 'wordbook-mode') {
    wordbookUi.mode = target.getAttribute('data-mode') || 'library';
    renderCurrentRoute();
    return;
  }

  if (action === 'start-flashcards') {
    startFlashcardsRound();
    return;
  }

  if (action === 'wordbook-category') {
    wordbookUi.category = target.getAttribute('data-category') || 'all';
    renderCurrentRoute();
    return;
  }

  if (action === 'wordbook-status') {
    wordbookUi.knownFilter = target.getAttribute('data-status') || 'all';
    renderCurrentRoute();
    return;
  }

  if (action === 'clear-wordbook-filters') {
    wordbookUi.query = '';
    wordbookUi.category = 'all';
    wordbookUi.knownFilter = 'all';
    renderCurrentRoute();
    return;
  }

  if (action === 'toggle-word-known') {
    const wordId = target.getAttribute('data-word-id');
    const isKnown = state.knownWords.includes(wordId);
    setWordKnown(wordId, !isKnown);
    if (document.getElementById('wordbook-results')) {
      const resultsEl = document.getElementById('wordbook-results');
      resultsEl.innerHTML = renderWordbookListMarkup(getFilteredVocab());
      const tallyEl = document.getElementById('wordbook-known-tally');
      if (tallyEl) tallyEl.textContent = String(state.knownWords.length);
      renderSidebarSummary();
      const updatedButton = resultsEl.querySelector(
        `[data-action="toggle-word-known"][data-word-id="${cssEscape(wordId)}"]`
      );
      if (updatedButton) updatedButton.focus({ preventScroll: true });
    } else {
      renderCurrentRoute();
    }
    return;
  }

  if (action === 'flashcard-hint') {
    wordbookUi.flashShowHint = !wordbookUi.flashShowHint;
    renderCurrentRoute();
    return;
  }

  if (action === 'flashcard-reveal') {
    wordbookUi.flashRevealed = true;
    renderCurrentRoute();
    const card = document.querySelector('.flashcard');
    if (card) card.focus({ preventScroll: true });
    return;
  }

  if (action === 'flashcard-mark') {
    const card = wordbookUi.flashDeck[wordbookUi.flashIndex];
    const shouldKnow = target.getAttribute('data-known') === 'true';
    if (card) {
      setWordKnown(card.id, shouldKnow);
      if (shouldKnow) wordbookUi.flashKnownThisRound += 1;
      wordbookUi.flashReviewed += 1;
    }
    wordbookUi.flashIndex += 1;
    wordbookUi.flashRevealed = false;
    wordbookUi.flashShowHint = false;
    renderCurrentRoute();
    const nextControl =
      document.querySelector('[data-action="flashcard-reveal"]') ||
      document.querySelector('.flashcard-done-card .btn-primary');
    if (nextControl) nextControl.focus({ preventScroll: true });
    return;
  }

  // Modal / Reset actions
  if (action === 'open-reset-modal') {
    openResetModal();
    return;
  }

  if (action === 'close-modal') {
    if (target.classList.contains('modal-backdrop') && event.target !== target) return;
    closeModal();
    return;
  }

  if (action === 'confirm-reset-progress') {
    state = createDefaultState();
    for (const k of Object.keys(inlineQuizState)) delete inlineQuizState[k];
    practiceUi.view = 'hub';
    practiceUi.session = null;
    practiceUi.match = null;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    saveState();
    closeModal();
    renderCurrentRoute();
  }
}

function handleAppChange(event) {
  const target = event.target;
  if (!target) return;
  const action = target.getAttribute('data-action');
  if (action === 'select-inline-option') {
    const qId = target.getAttribute('data-question-id');
    const choiceIndex = Number.parseInt(target.getAttribute('data-choice-index'), 10);
    inlineQuizState[qId] = { selected: choiceIndex, checked: false, isCorrect: false };
    renderCurrentRoute();
  } else if (action === 'select-session-option') {
    if (!practiceUi.session || practiceUi.session.checked) return;
    practiceUi.session.selected = Number.parseInt(target.getAttribute('data-choice-index'), 10);
    renderCurrentRoute();
  }
}

function handleAppInput(event) {
  const target = event.target;
  if (target && target.id === 'wordbook-search') {
    wordbookUi.query = target.value;
    const filtered = getFilteredVocab();
    const resultsEl = document.getElementById('wordbook-results');
    const countEl = document.getElementById('wordbook-count');
    if (resultsEl) resultsEl.innerHTML = renderWordbookListMarkup(filtered);
    if (countEl) countEl.textContent = `Showing ${filtered.length} of ${VOCAB.length}`;
  }
}

// ======================== BOOT ========================
function init() {
  if (!window.location.hash) {
    window.location.replace('#/today');
  }

  window.addEventListener('hashchange', () => {
    stopAudio();
    readingUi.activeGloss = null;
    const nextRoute = parseRoute();
    if (nextRoute.name === 'practice' && nextRoute.sub !== 'match') {
      practiceUi.view = 'hub';
      practiceUi.session = null;
      practiceUi.match = null;
    }
    renderCurrentRoute();
    window.scrollTo({ top: 0, behavior: 'auto' });
  });

  const skipLink = document.querySelector('.skip-link');
  if (skipLink) {
    skipLink.addEventListener('click', (event) => {
      event.preventDefault();
      const main = document.getElementById('app');
      if (main) {
        main.focus({ preventScroll: true });
        main.scrollIntoView({ block: 'start' });
      }
    });
  }

  document.body.addEventListener('click', handleAppClick);
  document.body.addEventListener('change', handleAppChange);
  document.body.addEventListener('input', handleAppInput);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      const modalRoot = document.getElementById('modal-root');
      if (modalRoot && modalRoot.innerHTML.trim()) {
        closeModal();
      }
    }
  });

  renderCurrentRoute();
}

init();
