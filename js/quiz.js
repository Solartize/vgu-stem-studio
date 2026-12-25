/**
 * js/quiz.js
 * ---------------------------------------------------------------------------
 * Practice & Exam Engines for VGU STEM Studio:
 *  1. fisherYatesShuffle — unbiased Fisher-Yates shuffling + MCQ option remapping
 *  2. RandomPracticeEngine — Random Exercises (Current Chapter / All Chapters Mixed),
 *     integrated Review Mistakes mode with live badge, English for Engineering
 *     5-section (A1–A5) filter, Step-by-Step Hints, and KaTeX auto-rendering
 *  3. MockExamEngine — Timed VGU Mock Exam (Lobby, Active Room, Auto-Grading & Review)
 */

import { renderMath, t, loc, escapeHtml, sanitizeHtml } from './dataManager.js';

/* ============================================================================
   SHARED SHUFFLE UTILITIES (FISHER-YATES)
   ============================================================================ */

export function fisherYatesShuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function parseNumericResponse(raw) {
  const norm = String(raw ?? '').trim().replace(/,/g, '.');
  if (!norm) return Number.NaN;
  const fracMatch = norm.match(
    /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*\/\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/
  );
  if (fracMatch) {
    const num = Number(fracMatch[1]);
    const den = Number(fracMatch[2]);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return num / den;
    }
    return Number.NaN;
  }
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(norm)) {
    return Number.NaN;
  }
  const parsed = Number(norm);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

/**
 * Returns a cloned question with its MCQ options (and options_vi) shuffled
 * via Fisher-Yates and its `answer` index automatically remapped.
 */
function shuffleQuestionOptions(question) {
  if (!question || question.type !== 'mcq' || !Array.isArray(question.options)) {
    return { ...question };
  }
  const indices = fisherYatesShuffle(question.options.map((_, i) => i));
  const newOptions = indices.map((i) => question.options[i]);
  const newOptionsVi = Array.isArray(question.options_vi)
    ? indices.map((i) => question.options_vi[i])
    : undefined;
  const newAnswer = indices.indexOf(question.answer);

  const cloned = {
    ...question,
    options: newOptions,
    answer: newAnswer,
  };
  if (newOptionsVi) cloned.options_vi = newOptionsVi;
  return cloned;
}

/* ============================================================================
   TAB 3: RANDOM EXERCISES ENGINE
   (Fisher-Yates + Summer 2026 Calculus Pool + Review Mistakes + EEN A1–A5)
   ============================================================================ */

export class RandomPracticeEngine {
  constructor({ controlsEl, eenBarEl, stageEl, progressMetaEl, dataManager, onProgressChanged, onToast, onToggleMarkAllDone }) {
    this.controlsEl = controlsEl;
    this.eenBarEl = eenBarEl;
    this.stageEl = stageEl;
    this.progressMetaEl = progressMetaEl;
    this.dataManager = dataManager;
    this.onProgressChanged = onProgressChanged;
    this.onToast = onToast;
    this.onToggleMarkAllDone = onToggleMarkAllDone;

    this.subjectId = null;
    this.chapterId = null;
    this.mode = 'practice'; // 'practice' | 'wrong' | 'saved' | 'unanswered'
    this.reviewChapterFilter = 'all'; // 'all' | chapterId | '__mock_exam__'
    this.practiceStyle = 'random'; // 'random' | 'classic'
    this.unsolvedOnly = true;
    this.classicFilter = 'all'; // 'all' | 'unsolved' | 'solved'
    this.classicView = 'list'; // 'list' | 'question'
    this.allSolvedEmpty = false;
    this.setSize = '10'; // '5' | '10' | '15' | 'all'
    this.eenSectionFilter = 'ALL'; // 'ALL' | 'A1' | 'A2' | 'A3' | 'A4' | 'A5'

    this.queue = [];
    this.currentIndex = 0;
    this.sessionCorrect = 0;
    this.sessionAnswered = 0;

    this.selectedOption = null;
    this.numericDraft = '';
    this.essayDraft = '';
    this.energyDrafts = {};
    this.solutionRevealed = false;
    this.revealedHints = 0;
    this.submitted = false;
    this.lastResultCorrect = false;
    this.timedOut = false;

    // Session cache keyed by `${subjectId}::${chapterId}::${mode}` so switching tabs/chapters never reshuffles
    this.sessionCache = new Map();

    // 2-minute per-question countdown timer
    this.timerEnabled = false;
    this.questionDurationSeconds = 120;
    this.questionSecondsLeft = 120;
    this.questionTimerInterval = null;
  }

  isSummaryMode(chapterId = this.chapterId) {
    return this.dataManager.isSummaryChapter(chapterId);
  }

  getActiveScope(chapterId = this.chapterId) {
    return this.isSummaryMode(chapterId) ? 'all' : 'chapter';
  }

  getActiveChapterFilter(chapterId = this.chapterId) {
    return this.isSummaryMode(chapterId) ? null : chapterId;
  }

  isReviewMode(mode = this.mode) {
    return mode === 'wrong' || mode === 'saved' || mode === 'unanswered';
  }

  getReviewEntries(mode = this.mode, subjectId = this.subjectId, chapterFilter = null) {
    if (!subjectId) return [];
    const fetchAll = (chId) => {
      if (mode === 'wrong') return this.dataManager.getWrongQuestionEntries(subjectId, chId);
      if (mode === 'saved') return this.dataManager.getSavedQuestionEntries(subjectId, chId);
      if (mode === 'unanswered') return this.dataManager.getSkippedQuestionEntries(subjectId, chId);
      return [];
    };

    if (chapterFilter === '__mock_exam__') {
      const subjectObj = this.dataManager.getSubject(subjectId);
      const regularIds = new Set((subjectObj?.chapters || []).map((c) => c.id));
      return fetchAll(null).filter((entry) => !regularIds.has(entry.chapterId));
    }

    const effectiveFilter = !chapterFilter || chapterFilter === 'all' ? null : chapterFilter;
    return fetchAll(effectiveFilter);
  }

  getCacheKey(subjectId = this.subjectId, chapterId = this.chapterId, mode = this.mode) {
    if (this.isReviewMode(mode)) {
      return `${subjectId || ''}::${mode}::${this.reviewChapterFilter || 'all'}`;
    }
    const styleSuffix = mode === 'practice' ? `::${this.practiceStyle}` : '';
    return `${subjectId || ''}::${chapterId || ''}::${mode || 'practice'}${styleSuffix}`;
  }

  saveCurrentSession() {
    if (!this.subjectId || !this.chapterId || this.dataManager.isMockExamChapter(this.chapterId)) {
      return;
    }
    this.sessionCache.set(this.getCacheKey(), {
      queue: this.queue,
      currentIndex: this.currentIndex,
      sessionCorrect: this.sessionCorrect,
      sessionAnswered: this.sessionAnswered,
      selectedOption: this.selectedOption,
      numericDraft: this.numericDraft,
      essayDraft: this.essayDraft,
      solutionRevealed: this.solutionRevealed,
      revealedHints: this.revealedHints,
      submitted: this.submitted,
      lastResultCorrect: this.lastResultCorrect,
      timedOut: this.timedOut,
      questionSecondsLeft: this.questionSecondsLeft,
      setSize: this.setSize,
      eenSectionFilter: this.eenSectionFilter,
      classicFilter: this.classicFilter,
      classicView: this.classicView,
      unsolvedOnly: this.unsolvedOnly,
      allSolvedEmpty: this.allSolvedEmpty,
      energyDrafts: structuredClone(this.energyDrafts),
    });
  }

  getFreshEntriesForMode(mode = this.mode) {
    if (this.isReviewMode(mode)) {
      return this.getReviewEntries(mode, this.subjectId, this.reviewChapterFilter);
    }
    return null;
  }

  tryRestoreCachedSession() {
    const cached = this.sessionCache.get(this.getCacheKey());
    if (!cached || !Array.isArray(cached.queue) || cached.queue.length === 0) {
      return false;
    }

    if (this.mode === 'wrong' || this.mode === 'saved' || this.mode === 'unanswered') {
      // If session was already finished, regenerate so it reflects latest list
      if (cached.currentIndex >= cached.queue.length) {
        return false;
      }
      const freshEntries = this.getFreshEntriesForMode(this.mode) || [];
      if (freshEntries.length === 0) {
        return false;
      }
      const cachedIds = new Set(cached.queue.map((e) => e.question?.id));
      const freshIds = new Set(freshEntries.map((e) => e.question?.id));
      const hasDiff =
        cachedIds.size !== freshIds.size ||
        freshEntries.some((e) => !cachedIds.has(e.question?.id));
      if (hasDiff) {
        return false;
      }
    }

    this.queue = cached.queue;
    this.currentIndex = cached.currentIndex;
    this.sessionCorrect = cached.sessionCorrect;
    this.sessionAnswered = cached.sessionAnswered;
    this.selectedOption = cached.selectedOption;
    this.numericDraft = cached.numericDraft;
    this.essayDraft = cached.essayDraft || '';
    this.solutionRevealed = Boolean(cached.solutionRevealed);
    this.revealedHints = cached.revealedHints;
    this.submitted = cached.submitted;
    this.lastResultCorrect = cached.lastResultCorrect;
    this.timedOut = cached.timedOut;
    this.questionSecondsLeft =
      typeof cached.questionSecondsLeft === 'number'
        ? cached.questionSecondsLeft
        : this.questionDurationSeconds;
    if (cached.setSize) this.setSize = cached.setSize;
    if (cached.eenSectionFilter) this.eenSectionFilter = cached.eenSectionFilter;
    if (cached.classicFilter) this.classicFilter = cached.classicFilter;
    if (cached.classicView) this.classicView = cached.classicView;
    if (typeof cached.unsolvedOnly === 'boolean') this.unsolvedOnly = cached.unsolvedOnly;
    this.allSolvedEmpty = Boolean(cached.allSolvedEmpty);
    this.energyDrafts = cached.energyDrafts ? structuredClone(cached.energyDrafts) : {};
    return true;
  }

  setContext(subjectId, chapterId, { reshuffle = false } = {}) {
    if (!subjectId || !chapterId || this.dataManager.isMockExamChapter(chapterId)) {
      this.stopQuestionTimer();
      return;
    }

    const subjectChanged = this.subjectId !== subjectId;
    const chapterChanged = this.chapterId !== chapterId;

    if (this.subjectId && this.chapterId && (subjectChanged || chapterChanged)) {
      this.saveCurrentSession();
      this.stopQuestionTimer();
    }

    this.subjectId = subjectId;
    this.chapterId = chapterId;

    if (subjectChanged) {
      this.eenSectionFilter = 'ALL';
      this.reviewChapterFilter = 'all';
    }

    if (!reshuffle && !subjectChanged && !chapterChanged && this.queue.length > 0) {
      this.render();
      if (this.timerEnabled && !this.submitted && !this.questionTimerInterval) {
        this.startQuestionTimer();
      }
      return;
    }

    if (!reshuffle && this.tryRestoreCachedSession()) {
      this.render();
      if (this.timerEnabled && !this.submitted && !this.questionTimerInterval) {
        this.startQuestionTimer();
      }
      return;
    }

    this.generateNewSet();
  }

  enterWrongReviewMode(subjectId = null, chapterId = null, reviewChapterFilter = 'all') {
    if (this.subjectId && this.chapterId) {
      this.saveCurrentSession();
      this.stopQuestionTimer();
    }
    if (subjectId) {
      this.subjectId = subjectId;
    }
    if (chapterId) {
      this.chapterId = chapterId;
    }
    this.mode = 'wrong';
    this.reviewChapterFilter = reviewChapterFilter || 'all';
    if (this.tryRestoreCachedSession()) {
      this.render();
      if (this.timerEnabled && !this.submitted && !this.questionTimerInterval) {
        this.startQuestionTimer();
      }
    } else {
      this.generateNewSet();
    }
  }

  enterSavedReviewMode(subjectId = null, chapterId = null) {
    if (this.subjectId && this.chapterId) {
      this.saveCurrentSession();
      this.stopQuestionTimer();
    }
    if (subjectId) {
      this.subjectId = subjectId;
    }
    if (chapterId) {
      this.chapterId = chapterId;
    }
    this.mode = 'saved';
    this.reviewChapterFilter = 'all';
    if (this.tryRestoreCachedSession()) {
      this.render();
      if (this.timerEnabled && !this.submitted && !this.questionTimerInterval) {
        this.startQuestionTimer();
      }
    } else {
      this.generateNewSet();
    }
  }

  setMode(mode) {
    const nextMode =
      mode === 'wrong' || mode === 'saved' || mode === 'unanswered' ? mode : 'practice';
    if (nextMode === this.mode) return;
    this.saveCurrentSession();
    this.stopQuestionTimer();
    this.mode = nextMode;
    if (this.mode === 'practice' && this.practiceStyle === 'classic') {
      if (!this.tryRestoreCachedSession()) {
        this.classicView = 'list';
        this.generateNewSet();
      } else {
        this.render();
        if (this.classicView === 'question' && this.timerEnabled && !this.submitted) {
          this.startQuestionTimer();
        }
      }
      return;
    }
    if (this.tryRestoreCachedSession()) {
      this.render();
      if (this.timerEnabled && !this.submitted && !this.questionTimerInterval) {
        this.startQuestionTimer();
      }
    } else {
      this.generateNewSet();
    }
  }

  setPracticeStyle(style) {
    const nextStyle = style === 'classic' ? 'classic' : 'random';
    if (nextStyle === this.practiceStyle && this.mode === 'practice') return;
    this.saveCurrentSession();
    this.stopQuestionTimer();
    this.mode = 'practice';
    this.practiceStyle = nextStyle;

    if (nextStyle === 'classic') {
      if (!this.tryRestoreCachedSession()) {
        this.classicView = 'list';
        this.generateNewSet();
      } else {
        this.render();
        if (this.classicView === 'question' && this.timerEnabled && !this.submitted) {
          this.startQuestionTimer();
        }
      }
      return;
    }

    if (this.tryRestoreCachedSession()) {
      this.render();
      if (this.timerEnabled && !this.submitted && !this.questionTimerInterval) {
        this.startQuestionTimer();
      }
    } else {
      this.generateNewSet();
    }
  }

  getOrderedPracticePool() {
    let rawPool = this.dataManager.getRandomExercisePool(
      this.subjectId,
      this.chapterId,
      this.getActiveScope()
    );
    if (this.subjectId === 'english_eng' && this.eenSectionFilter !== 'ALL') {
      rawPool = rawPool.filter((entry) => entry.question?.section === this.eenSectionFilter);
    }
    return rawPool;
  }

  getQuestionStatus(questionId) {
    if (!questionId) return 'unsolved';
    const correctList = this.dataManager.progress?.quizStats?.correctQuestions || [];
    if (correctList.includes(questionId)) return 'solved';
    const wrongList = this.dataManager.progress?.wrongAnswers || [];
    if (wrongList.some((item) => item.questionId === questionId)) return 'wrong';
    return 'unsolved';
  }

  updateWrongBadge(subjectId = this.subjectId) {
    const wrongCount = String(
      this.getReviewEntries('wrong', subjectId, null).length
    );
    const rndBadge = document.getElementById('rnd-wrong-badge');
    if (rndBadge) rndBadge.textContent = wrongCount;
    const quizBadge = document.getElementById('quiz-wrong-badge');
    if (quizBadge) quizBadge.textContent = wrongCount;

    const savedCount = String(
      this.getReviewEntries('saved', subjectId, null).length
    );
    const rndSavedBadge = document.getElementById('rnd-saved-badge');
    if (rndSavedBadge) rndSavedBadge.textContent = savedCount;

    const unansweredCount = String(
      this.getReviewEntries('unanswered', subjectId, null).length
    );
    const rndUnansweredBadge = document.getElementById('rnd-unanswered-badge');
    if (rndUnansweredBadge) rndUnansweredBadge.textContent = unansweredCount;
  }

  /* ==================== 2-MIN QUESTION TIMER ==================== */

  formatQuestionTimer(totalSec) {
    const s = Math.max(0, totalSec);
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  getTimerStateClass(sec = this.questionSecondsLeft) {
    if (sec <= 10) return 'timer-critical';
    if (sec <= 30) return 'timer-warning';
    return '';
  }

  stopQuestionTimer() {
    if (this.questionTimerInterval) {
      clearInterval(this.questionTimerInterval);
      this.questionTimerInterval = null;
    }
  }

  resetQuestionTimer() {
    this.stopQuestionTimer();
    this.questionSecondsLeft = this.questionDurationSeconds;
  }

  isPanelActive() {
    const panel = this.stageEl?.closest('.tab-panel');
    return !panel || panel.classList.contains('active');
  }

  startQuestionTimer() {
    this.stopQuestionTimer();
    if (
      !this.timerEnabled ||
      this.submitted ||
      this.queue.length === 0 ||
      this.currentIndex >= this.queue.length ||
      !this.isPanelActive()
    ) {
      return;
    }

    this.updateTimerBadgeEl();
    this.questionTimerInterval = setInterval(() => {
      if (!this.timerEnabled || this.submitted || !this.isPanelActive()) {
        this.stopQuestionTimer();
        return;
      }
      this.questionSecondsLeft -= 1;
      if (this.questionSecondsLeft <= 0) {
        this.questionSecondsLeft = 0;
        this.updateTimerBadgeEl();
        this.handleQuestionTimeout();
        return;
      }
      this.updateTimerBadgeEl();
    }, 1000);
  }

  updateTimerBadgeEl() {
    const el = document.getElementById('rnd-question-timer');
    if (!el) return;
    el.textContent = `⏱ ${this.formatQuestionTimer(this.questionSecondsLeft)}`;
    el.classList.remove('timer-warning', 'timer-critical');
    const cls = this.getTimerStateClass(this.questionSecondsLeft);
    if (cls) el.classList.add(cls);
  }

  handleQuestionTimeout() {
    this.stopQuestionTimer();
    const item = this.queue[this.currentIndex];
    if (!item || this.submitted) return;

    this.submitted = true;
    this.solutionRevealed = true;
    this.lastResultCorrect = false;
    this.timedOut = true;

    this.dataManager.markQuestionSkipped(item.subjectId, item.chapterId, item.question.id);
    this.saveCurrentSession();
    if (this.onProgressChanged) this.onProgressChanged();
    if (this.onToast) this.onToast(t('toastTimeUp'));
    this.render();
  }

  /**
   * Re-render all controls, EEN A1–A5 filter, and current question in new language
   * without resetting currentIndex, score, selected option, numeric draft, or revealed hints.
   */
  refreshLanguage() {
    this.render();
  }

  generateNewSet() {
    this.allSolvedEmpty = false;

    if (this.isReviewMode(this.mode)) {
      const reviewEntries = this.getReviewEntries(
        this.mode,
        this.subjectId,
        this.reviewChapterFilter
      );
      this.queue = fisherYatesShuffle(reviewEntries).map((entry) => ({
        ...entry,
        question: shuffleQuestionOptions(entry.question),
      }));
    } else if (this.practiceStyle === 'classic') {
      // Classic List mode: preserve exact original order without shuffling
      this.queue = this.getOrderedPracticePool();
      this.classicView = 'list';
      this.currentIndex = 0;
      this.sessionCorrect = 0;
      this.sessionAnswered = 0;
      this.resetQuestionState();
      this.resetQuestionTimer();
      this.saveCurrentSession();
      this.render();
      return;
    } else {
      let rawPool = this.getOrderedPracticePool();
      const hadRawQuestions = rawPool.length > 0;

      if (this.unsolvedOnly) {
        const correctSet = new Set(
          this.dataManager.progress?.quizStats?.correctQuestions || []
        );
        rawPool = rawPool.filter(
          (entry) => entry.question && !correctSet.has(entry.question.id)
        );
      }

      this.allSolvedEmpty = hadRawQuestions && this.unsolvedOnly && rawPool.length === 0;

      const shuffled = fisherYatesShuffle(rawPool);
      const limit = this.setSize === 'all' ? shuffled.length : parseInt(this.setSize, 10) || 10;

      this.queue = shuffled.slice(0, limit).map((entry) => ({
        ...entry,
        question: shuffleQuestionOptions(entry.question),
      }));
    }

    this.currentIndex = 0;
    this.sessionCorrect = 0;
    this.sessionAnswered = 0;
    this.resetQuestionState();
    this.resetQuestionTimer();
    this.saveCurrentSession();
    this.render();
    if (this.timerEnabled && this.queue.length > 0) {
      this.startQuestionTimer();
    }
  }

  resetQuestionState() {
    this.selectedOption = null;
    this.numericDraft = '';
    this.essayDraft = '';
    this.energyDrafts = {};
    this.solutionRevealed = false;
    this.revealedHints = 0;
    this.submitted = false;
    this.lastResultCorrect = false;
    this.timedOut = false;
  }

  renderControls() {
    if (!this.controlsEl) return;
    const wrongCount = this.getReviewEntries('wrong', this.subjectId, null).length;
    const savedCount = this.getReviewEntries('saved', this.subjectId, null).length;
    const unansweredCount = this.getReviewEntries('unanswered', this.subjectId, null).length;
    const isPractice = this.mode === 'practice';
    const isWrong = this.mode === 'wrong';
    const isSaved = this.mode === 'saved';
    const isUnanswered = this.mode === 'unanswered';
    const isReview = this.isReviewMode(this.mode);
    const isPracticeRandom = isPractice && this.practiceStyle === 'random';
    const isPracticeClassic = isPractice && this.practiceStyle === 'classic';

    const subjectObj = this.dataManager.getSubject(this.subjectId);
    const regularChapters = subjectObj?.chapters || [];
    const activeReviewTotal = isWrong ? wrongCount : isSaved ? savedCount : unansweredCount;
    const mockExtraCount = isReview
      ? this.getReviewEntries(this.mode, this.subjectId, '__mock_exam__').length
      : 0;

    if (isReview && this.reviewChapterFilter !== 'all') {
      const validRegular = regularChapters.some((ch) => ch.id === this.reviewChapterFilter);
      const validMock = this.reviewChapterFilter === '__mock_exam__' && mockExtraCount > 0;
      if (!validRegular && !validMock) {
        this.reviewChapterFilter = 'all';
      }
    }

    const isRegularChapter = !this.dataManager.isVirtualChapter(this.chapterId);
    const activeChapter = isRegularChapter
      ? this.dataManager.getChapter(this.subjectId, this.chapterId)
      : null;
    const chStats = activeChapter
      ? this.dataManager.getChapterQuestionStats(activeChapter)
      : { solved: 0, total: 0 };
    const showMarkAllBtn = isRegularChapter && activeChapter && chStats.total > 0;
    const allChapterSolved =
      showMarkAllBtn && this.dataManager.areAllChapterQuestionsSolved(activeChapter);

    this.controlsEl.innerHTML = `
      <div class="rnd-controls-left">
        <div class="quiz-mode-pills">
          <button id="rnd-mode-practice" class="pill-toggle ${isPractice ? 'active' : ''}">
            ${t('rndPracticeMode')}
          </button>
          <button id="rnd-mode-wrong" class="pill-toggle ${isWrong ? 'active' : ''}">
            ${t('rndScopeWrong')} <span id="rnd-wrong-badge" class="badge small">${wrongCount}</span>
          </button>
          <button id="rnd-mode-saved" class="pill-toggle ${isSaved ? 'active' : ''}">
            ★ ${t('rndScopeSaved')} <span id="rnd-saved-badge" class="badge small saved-badge">${savedCount}</span>
          </button>
          <button id="rnd-mode-unanswered" class="pill-toggle ${isUnanswered ? 'active' : ''}">
            ${t('rndScopeUnanswered')} <span id="rnd-unanswered-badge" class="badge small unanswered-badge">${unansweredCount}</span>
          </button>
        </div>

        ${
          isReview
            ? `
              <label class="rnd-control-item rnd-review-filter-item">
                <span class="muted-label">${t('savedChapterFilterLabel')}:</span>
                <select id="rnd-review-chapter-select" class="input-select rnd-review-chapter-select">
                  <option value="all" ${this.reviewChapterFilter === 'all' ? 'selected' : ''}>
                    ${escapeHtml(t('savedAllChapters', { n: activeReviewTotal }))}
                  </option>
                  ${regularChapters
                    .map((ch) => {
                      const chCount = this.getReviewEntries(this.mode, this.subjectId, ch.id).length;
                      return `<option value="${escapeHtml(ch.id)}" ${
                        this.reviewChapterFilter === ch.id ? 'selected' : ''
                      }>${escapeHtml(loc(ch, 'title'))} (${chCount})</option>`;
                    })
                    .join('')}
                  ${
                    mockExtraCount > 0
                      ? `<option value="__mock_exam__" ${
                          this.reviewChapterFilter === '__mock_exam__' ? 'selected' : ''
                        }>${escapeHtml(t('mockExamChapterTitle'))} (${mockExtraCount})</option>`
                      : ''
                  }
                </select>
              </label>
            `
            : ''
        }

        ${
          isPractice
            ? `
              <div class="practice-style-pills" role="group" aria-label="Practice style">
                <button id="rnd-style-random" class="pill-toggle ${isPracticeRandom ? 'active' : ''}">
                  ↻ ${t('practiceModeRandom')}
                </button>
                <button id="rnd-style-classic" class="pill-toggle ${isPracticeClassic ? 'active' : ''}">
                  ☰ ${t('practiceModeClassic')}
                </button>
              </div>
            `
            : ''
        }

        ${
          isPracticeRandom
            ? `
              <label class="rnd-control-item">
                <span class="muted-label">${t('rndCountLabel')}:</span>
                <select id="rnd-count-select" class="input-select" style="width:auto; padding:6px 10px; font-size:0.82rem;">
                  <option value="5" ${this.setSize === '5' ? 'selected' : ''}>${t('rndCountN', { n: 5 })}</option>
                  <option value="10" ${this.setSize === '10' ? 'selected' : ''}>${t('rndCountN', { n: 10 })}</option>
                  <option value="15" ${this.setSize === '15' ? 'selected' : ''}>${t('rndCountN', { n: 15 })}</option>
                  <option value="all" ${this.setSize === 'all' ? 'selected' : ''}>${t('rndCountAll')}</option>
                </select>
              </label>

              <label class="rnd-timer-toggle-wrap ${this.unsolvedOnly ? 'active' : ''}" for="rnd-unsolved-only-toggle">
                <span>${t('rndUnsolvedOnly')}</span>
                <span class="toggle-switch compact">
                  <input id="rnd-unsolved-only-toggle" type="checkbox" ${this.unsolvedOnly ? 'checked' : ''} />
                  <span class="toggle-slider"></span>
                </span>
              </label>
            `
            : ''
        }
      </div>

      <div class="rnd-controls-right">
        ${
          showMarkAllBtn
            ? `
              <button
                id="rnd-btn-mark-all-done"
                class="btn btn-secondary btn-mark-all-done ${allChapterSolved ? 'completed' : ''}"
                style="padding:7px 12px; font-size:0.82rem;"
              >
                ${allChapterSolved ? t('allDoneBadgeBtn', { n: chStats.total }) : t('markAllDoneBtn')}
              </button>
            `
            : ''
        }
        <label class="rnd-timer-toggle-wrap ${this.timerEnabled ? 'active' : ''}" for="rnd-timer-toggle">
          <span>⏱ ${t('rndTimerToggle')}</span>
          <span class="toggle-switch compact">
            <input id="rnd-timer-toggle" type="checkbox" ${this.timerEnabled ? 'checked' : ''} />
            <span class="toggle-slider"></span>
          </span>
        </label>
        ${
          !isPracticeClassic
            ? `
              <button id="rnd-btn-shuffle" class="btn btn-primary" style="padding:7px 14px; font-size:0.82rem;">
                ${t('rndShuffleBtn')}
              </button>
            `
            : ''
        }
      </div>
    `;

    document.getElementById('rnd-mode-practice').addEventListener('click', () => {
      if (this.mode !== 'practice') this.setMode('practice');
    });

    document.getElementById('rnd-mode-wrong').addEventListener('click', () => {
      if (this.mode !== 'wrong') this.setMode('wrong');
    });

    document.getElementById('rnd-mode-saved').addEventListener('click', () => {
      if (this.mode !== 'saved') this.setMode('saved');
    });

    document.getElementById('rnd-mode-unanswered').addEventListener('click', () => {
      if (this.mode !== 'unanswered') this.setMode('unanswered');
    });

    const reviewChapterSelect = document.getElementById('rnd-review-chapter-select');
    if (reviewChapterSelect) {
      reviewChapterSelect.addEventListener('change', (e) => {
        this.reviewChapterFilter = e.target.value || 'all';
        this.generateNewSet();
      });
    }

    const styleRandomBtn = document.getElementById('rnd-style-random');
    if (styleRandomBtn) {
      styleRandomBtn.addEventListener('click', () => this.setPracticeStyle('random'));
    }

    const styleClassicBtn = document.getElementById('rnd-style-classic');
    if (styleClassicBtn) {
      styleClassicBtn.addEventListener('click', () => this.setPracticeStyle('classic'));
    }

    const unsolvedToggle = document.getElementById('rnd-unsolved-only-toggle');
    if (unsolvedToggle) {
      unsolvedToggle.addEventListener('change', (e) => {
        this.unsolvedOnly = e.target.checked;
        this.generateNewSet();
      });
    }

    const timerToggle = document.getElementById('rnd-timer-toggle');
    if (timerToggle) {
      timerToggle.addEventListener('change', (e) => {
        this.timerEnabled = e.target.checked;
        if (this.timerEnabled) {
          this.resetQuestionTimer();
          this.saveCurrentSession();
          this.render();
          if (!(this.mode === 'practice' && this.practiceStyle === 'classic' && this.classicView === 'list')) {
            this.startQuestionTimer();
          }
        } else {
          this.stopQuestionTimer();
          this.saveCurrentSession();
          this.render();
        }
      });
    }

    const countSelect = document.getElementById('rnd-count-select');
    if (countSelect) {
      countSelect.addEventListener('change', (e) => {
        this.setSize = e.target.value;
        this.generateNewSet();
      });
    }

    const shuffleBtn = document.getElementById('rnd-btn-shuffle');
    if (shuffleBtn) {
      shuffleBtn.addEventListener('click', () => {
        this.generateNewSet();
      });
    }

    const rndMarkAllBtn = document.getElementById('rnd-btn-mark-all-done');
    if (rndMarkAllBtn) {
      rndMarkAllBtn.addEventListener('click', () => {
        if (this.onToggleMarkAllDone) this.onToggleMarkAllDone();
      });
    }
  }

  renderEenFilterBar() {
    if (!this.eenBarEl) return;
    const visible = this.subjectId === 'english_eng' && this.mode === 'practice';
    this.eenBarEl.hidden = !visible;
    if (!visible) return;

    const sections = [
      { id: 'ALL', label: t('eenAllSec') },
      { id: 'A1', label: t('eenA1') },
      { id: 'A2', label: t('eenA2') },
      { id: 'A3', label: t('eenA3') },
      { id: 'A4', label: t('eenA4') },
      { id: 'A5', label: t('eenA5') },
    ];

    this.eenBarEl.innerHTML = `
      <div class="een-exam-bar-left">
        <div class="een-section-pills">
          ${sections
            .map(
              (s) => `
                <button class="een-sec-pill ${this.eenSectionFilter === s.id ? 'active' : ''}" data-rnd-een-sec="${s.id}">
                  ${s.label}
                </button>
              `
            )
            .join('')}
        </div>
      </div>
    `;

    this.eenBarEl.querySelectorAll('[data-rnd-een-sec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.eenSectionFilter = btn.dataset.rndEenSec;
        this.generateNewSet();
      });
    });
  }

  setProgressMeta(text) {
    if (!this.progressMetaEl) return;
    const val = text || '';
    this.progressMetaEl.textContent = val;
    const bar = this.progressMetaEl.closest('.rnd-status-bar');
    if (bar) {
      bar.hidden = !val;
    }
  }

  renderClassicList() {
    this.stopQuestionTimer();
    const orderedPool = this.getOrderedPracticePool();

    const decorated = orderedPool.map((entry, idx) => ({
      entry,
      origIndex: idx,
      status: this.getQuestionStatus(entry.question?.id),
    }));

    const allCount = decorated.length;
    const solvedCount = decorated.filter((d) => d.status === 'solved').length;
    const unsolvedCount = allCount - solvedCount;

    const filtered = decorated.filter((d) => {
      if (this.classicFilter === 'solved') return d.status === 'solved';
      if (this.classicFilter === 'unsolved') return d.status !== 'solved';
      return true;
    });

    this.setProgressMeta(allCount > 0 ? `${solvedCount}/${allCount}` : '');

    if (allCount === 0) {
      this.stageEl.innerHTML = `
        <div class="empty-state">
          <h3>${t('rndEmptyTitle')}</h3>
          <p>${t('rndEmptyDesc')}</p>
        </div>
      `;
      return;
    }

    const filterBarHtml = `
      <div class="classic-list-toolbar">
        <div class="quiz-mode-pills">
          <button class="pill-toggle ${this.classicFilter === 'all' ? 'active' : ''}" data-classic-filter="all">
            ${t('classicFilterAll')} <span class="badge small">${allCount}</span>
          </button>
          <button class="pill-toggle ${this.classicFilter === 'unsolved' ? 'active' : ''}" data-classic-filter="unsolved">
            ${t('classicFilterUnsolved')} <span class="badge small unanswered-badge">${unsolvedCount}</span>
          </button>
          <button class="pill-toggle ${this.classicFilter === 'solved' ? 'active' : ''}" data-classic-filter="solved">
            ${t('classicFilterSolved')} <span class="badge small solved-badge">${solvedCount}</span>
          </button>
        </div>
      </div>
    `;

    const listBodyHtml =
      filtered.length === 0
        ? `
          <div class="empty-state">
            <h3>${this.classicFilter === 'unsolved' ? t('rndAllSolvedTitle') : t('rndEmptyTitle')}</h3>
            <p>${this.classicFilter === 'unsolved' ? t('rndAllSolvedDesc') : t('rndEmptyDesc')}</p>
          </div>
        `
        : `
          <div class="classic-question-list">
            ${filtered
              .map(({ entry, origIndex, status }, fIdx) => {
                const q = entry.question;
                const isEssay = q.type === 'essay';
                const typeLabel =
                  q.type === 'mcq'
                    ? t('mcqLabel')
                    : isEssay
                    ? t('essayLabel')
                    : t('numericLabel');
                const promptText = loc(q, 'prompt') || '';
                const isSaved = this.dataManager.isQuestionSaved(q.id);

                const statusCls =
                  status === 'solved'
                    ? 'solved'
                    : status === 'wrong'
                    ? 'wrong'
                    : 'unsolved';
                const statusLabel =
                  status === 'solved'
                    ? t('statusSolved')
                    : status === 'wrong'
                    ? t('statusWrong')
                    : t('statusUnsolved');

                const chObj = this.isSummaryMode()
                  ? this.dataManager
                      .getSubject(entry.subjectId)
                      ?.chapters?.find((c) => c.id === entry.chapterId)
                  : null;
                const chLabel = chObj ? loc(chObj, 'title') : '';

                return `
                  <button
                    type="button"
                    class="classic-q-item status-${statusCls}"
                    data-classic-open="${fIdx}"
                  >
                    <div class="classic-q-main">
                      <div class="classic-q-meta">
                        <span class="classic-q-num">#${origIndex + 1}</span>
                        <span class="quiz-type-badge ${isEssay ? 'essay-badge' : ''}">${q.section ? t('sectionPrefix', { sec: q.section }) : ''}${typeLabel}</span>
                        ${q.source ? `<span class="tag">${escapeHtml(q.source)}</span>` : ''}
                        ${chLabel ? `<span class="pill" style="font-size:0.68rem;">${escapeHtml(chLabel)}</span>` : ''}
                        ${isSaved ? `<span class="classic-q-star" aria-label="Bookmarked">★</span>` : ''}
                      </div>
                      <div class="classic-q-preview">${sanitizeHtml(promptText)}</div>
                    </div>
                    <span class="classic-status-badge ${statusCls}">${statusLabel}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        `;

    this.stageEl.innerHTML = `${filterBarHtml}${listBodyHtml}`;

    this.stageEl.querySelectorAll('[data-classic-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.classicFilter = btn.dataset.classicFilter;
        this.saveCurrentSession();
        this.renderClassicList();
      });
    });

    this.stageEl.querySelectorAll('[data-classic-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.classicOpen, 10) || 0;
        this.queue = filtered.map((d) => d.entry);
        this.currentIndex = idx;
        this.classicView = 'question';
        this.resetQuestionState();
        this.resetQuestionTimer();
        this.saveCurrentSession();
        this.render();
        if (this.timerEnabled && this.queue.length > 0) {
          this.startQuestionTimer();
        }
      });
    });

    renderMath(this.stageEl);
  }

  render() {
    this.renderControls();
    this.renderEenFilterBar();

    const isClassicPractice = this.mode === 'practice' && this.practiceStyle === 'classic';
    if (isClassicPractice && this.classicView === 'list') {
      this.renderClassicList();
      return;
    }

    if (this.isReviewMode(this.mode) && this.queue.length === 0) {
      const freshReview = this.getReviewEntries(
        this.mode,
        this.subjectId,
        this.reviewChapterFilter
      );
      if (freshReview.length > 0) {
        this.queue = fisherYatesShuffle(freshReview).map((entry) => ({
          ...entry,
          question: shuffleQuestionOptions(entry.question),
        }));
      }
    }

    if (this.queue.length === 0) {
      this.stopQuestionTimer();
      this.setProgressMeta('');
      const hasChapterFilter = this.reviewChapterFilter !== 'all';
      if (this.mode === 'wrong') {
        this.stageEl.innerHTML = `
          <div class="empty-state">
            <h3>${t('noWrongTitle')}</h3>
            <p>${hasChapterFilter ? t('noWrongInFilterDesc') : t('noWrongDesc')}</p>
            ${
              hasChapterFilter
                ? `<button id="rnd-btn-show-all-chapters" class="btn btn-primary" style="margin-top:12px">${t('showAllChaptersBtn')}</button>`
                : `<button id="rnd-btn-back-practice" class="btn btn-primary" style="margin-top:12px">${t('goToChapterQuiz')}</button>`
            }
          </div>
        `;
      } else if (this.mode === 'saved') {
        this.stageEl.innerHTML = `
          <div class="empty-state">
            <h3>${t('noSavedTitle')}</h3>
            <p>${hasChapterFilter ? t('noSavedInFilterDesc') : t('noSavedDesc')}</p>
            ${
              hasChapterFilter
                ? `<button id="rnd-btn-show-all-chapters" class="btn btn-primary" style="margin-top:12px">${t('showAllChaptersBtn')}</button>`
                : `<button id="rnd-btn-back-practice" class="btn btn-primary" style="margin-top:12px">${t('goToChapterQuiz')}</button>`
            }
          </div>
        `;
      } else if (this.mode === 'unanswered') {
        this.stageEl.innerHTML = `
          <div class="empty-state">
            <h3>${t('noUnansweredTitle')}</h3>
            <p>${hasChapterFilter ? t('noUnansweredInFilterDesc') : t('noUnansweredDesc')}</p>
            ${
              hasChapterFilter
                ? `<button id="rnd-btn-show-all-chapters" class="btn btn-primary" style="margin-top:12px">${t('showAllChaptersBtn')}</button>`
                : `<button id="rnd-btn-back-practice" class="btn btn-primary" style="margin-top:12px">${t('goToChapterQuiz')}</button>`
            }
          </div>
        `;
      } else if (this.mode === 'practice' && this.practiceStyle === 'random' && this.allSolvedEmpty) {
        this.stageEl.innerHTML = `
          <div class="empty-state">
            <h3>🎉 ${t('rndAllSolvedTitle')}</h3>
            <p>${t('rndAllSolvedDesc')}</p>
            <button id="rnd-btn-show-all" class="btn btn-primary" style="margin-top:12px">
              ${t('rndShowAllBtn')}
            </button>
          </div>
        `;
      } else {
        this.stageEl.innerHTML = `
          <div class="empty-state">
            <h3>${t('rndEmptyTitle')}</h3>
            <p>${t('rndEmptyDesc')}</p>
          </div>
        `;
      }

      const showAllChaptersBtn = document.getElementById('rnd-btn-show-all-chapters');
      if (showAllChaptersBtn) {
        showAllChaptersBtn.addEventListener('click', () => {
          this.reviewChapterFilter = 'all';
          this.generateNewSet();
        });
      }

      const showAllBtn = document.getElementById('rnd-btn-show-all');
      if (showAllBtn) {
        showAllBtn.addEventListener('click', () => {
          this.unsolvedOnly = false;
          this.generateNewSet();
        });
      }

      const backBtn = document.getElementById('rnd-btn-back-practice');
      if (backBtn) backBtn.addEventListener('click', () => this.setMode('practice'));
      return;
    }

    if (this.currentIndex >= this.queue.length) {
      this.renderSummary();
      return;
    }

    const item = this.queue[this.currentIndex];
    const q = item.question;
    const total = this.queue.length;
    this.setProgressMeta(
      isClassicPractice ? '' : t('questionCounter', { cur: this.currentIndex + 1, total })
    );

    const hints = loc(q, 'hints') || [];
    const options = loc(q, 'options') || [];
    const promptText = loc(q, 'prompt') || '';
    const explanationText = loc(q, 'explanation') || '';
    const answerText = loc(q, 'answerText') || '';
    const hasMoreHints = this.revealedHints < hints.length;
    const isEssay = q.type === 'essay';

    const subjObj = this.dataManager.getSubject(item.subjectId);
    const subjLabel = subjObj ? loc(subjObj, 'name') : item.subjectName || '';
    const chObj = subjObj?.chapters?.find((c) => c.id === item.chapterId) || null;
    const chLabel = chObj ? loc(chObj, 'title') : item.chapterTitle || '';

    const figureHtml = q.image
      ? `
        <div class="quiz-figure-wrap">
          <img
            class="quiz-figure-img"
            src="${escapeHtml(q.image)}"
            alt="${escapeHtml(q.source || 'Exercise figure')}"
            loading="lazy"
            decoding="async"
          />
        </div>
      `
      : '';

    const hintsHtml =
      this.revealedHints > 0
        ? `
          <div class="hints-box">
            ${hints
              .slice(0, this.revealedHints)
              .map(
                (h, i) => `
                  <div class="hint-step">
                    <strong>${t('stepLabel', { n: i + 1 })}</strong> ${sanitizeHtml(h)}
                  </div>
                `
              )
              .join('')}
          </div>
        `
        : '';

    const answerInputHtml =
      q.type === 'mcq'
        ? `
          <div class="quiz-options">
            ${options
              .map((opt, idx) => {
                const letter = String.fromCharCode(65 + idx);
                let cls = 'quiz-option-btn';
                if (this.submitted) {
                  if (idx === q.answer) cls += ' correct';
                  else if (idx === this.selectedOption) cls += ' wrong';
                } else if (idx === this.selectedOption) {
                  cls += ' selected';
                }
                return `
                  <button class="${cls}" data-rnd-opt="${idx}" ${this.submitted ? 'disabled' : ''}>
                    <span class="option-letter">${letter}</span>
                    <span>${sanitizeHtml(opt)}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        `
        : isEssay
        ? `
          ${q.energyDiagram ? this.renderEnergyDiagramStudio(q, { isReference: false, disabled: this.submitted }) : ''}
          <div class="essay-input-wrap">
            <textarea
              id="rnd-essay-input"
              class="essay-scratchpad"
              rows="${q.energyDiagram ? '2' : '4'}"
              placeholder="${escapeHtml(t('essayScratchpadPlaceholder'))}"
              ${this.submitted ? 'disabled' : ''}
            >${escapeHtml(this.essayDraft)}</textarea>
          </div>
        `
        : `
          <div class="numeric-input-row">
            <input
              id="rnd-numeric-input"
              class="input-number"
              type="text"
              inputmode="decimal"
              placeholder="${t('numericPlaceholder')}"
              value="${String(this.numericDraft).replace(/"/g, '&quot;')}"
              ${this.submitted ? 'disabled' : ''}
            />
            ${q.unit ? `<span class="numeric-unit">${sanitizeHtml(q.unit)}</span>` : ''}
          </div>
        `;

    const feedbackBannerTitle = this.timedOut
      ? t('rndTimeUpBanner')
      : this.lastResultCorrect
      ? t('correctBanner')
      : t('wrongBanner');

    let feedbackHtml = '';
    if (isEssay) {
      if (this.solutionRevealed || this.submitted) {
        const boxClass = this.submitted
          ? `feedback-banner ${this.lastResultCorrect ? 'correct' : 'wrong'}`
          : 'feedback-banner essay-solution-box';
        const headerHtml = this.submitted
          ? `<strong>${feedbackBannerTitle}</strong>`
          : `<strong>${t('showSolutionBtn')}</strong>`;
        const answerBoxHtml = answerText
          ? `<div class="essay-answer-box"><strong>${t('expectedLabel')}</strong> ${sanitizeHtml(answerText)}</div>`
          : '';
        const selfCheckHtml =
          this.solutionRevealed && !this.submitted
            ? `
              <div class="self-check-bar">
                <span class="self-check-prompt">${t('selfCheckPrompt')}</span>
                <div class="self-check-actions">
                  <button id="rnd-btn-self-correct" type="button" class="btn btn-self-correct">
                    ${t('btnSelfCorrect')}
                  </button>
                  <button id="rnd-btn-self-wrong" type="button" class="btn btn-self-wrong">
                    ${t('btnSelfWrong')}
                  </button>
                </div>
              </div>
            `
            : '';

        const refDiagramHtml = q.energyDiagram
          ? this.renderEnergyDiagramStudio(q, { isReference: true, disabled: true })
          : '';

        feedbackHtml = `
          <div class="${boxClass}">
            ${headerHtml}
            ${answerBoxHtml}
            ${refDiagramHtml}
            <div class="essay-explanation-body">${sanitizeHtml(explanationText)}</div>
          </div>
          ${selfCheckHtml}
        `;
      }
    } else if (this.submitted) {
      feedbackHtml = `
        <div class="feedback-banner ${this.lastResultCorrect ? 'correct' : 'wrong'}">
          <strong>${feedbackBannerTitle}</strong>
          ${
            !this.lastResultCorrect && q.type === 'numeric'
              ? ` ${t('expectedLabel')} <code>${escapeHtml(q.answer)}${q.unit ? ' ' + escapeHtml(q.unit) : ''}</code>.`
              : ''
          }
          <div style="margin-top:6px">${sanitizeHtml(explanationText)}</div>
        </div>
      `;
    }

    const typeLabel =
      q.type === 'mcq'
        ? t('mcqLabel')
        : isEssay
        ? t('essayLabel')
        : t('numericLabel');

    const primaryActionHtml = this.submitted
      ? `<button id="rnd-btn-next" class="btn btn-primary">
           ${this.currentIndex + 1 < total ? t('nextQuestion') : t('viewSummary')}
         </button>`
      : isEssay
      ? !this.solutionRevealed
        ? `
          <button id="rnd-btn-skip" type="button" class="btn btn-secondary">${t('skipBtn')}</button>
          <button id="rnd-btn-reveal-solution" type="button" class="btn btn-primary">${t('showSolutionBtn')}</button>
        `
        : `<button id="rnd-btn-skip" type="button" class="btn btn-secondary">${t('skipBtn')}</button>`
      : `
        <button id="rnd-btn-skip" type="button" class="btn btn-secondary">${t('skipBtn')}</button>
        <button id="rnd-btn-submit" class="btn btn-primary">${t('checkAnswer')}</button>
      `;

    const originBadge =
      this.mode === 'wrong' || this.mode === 'saved' || this.mode === 'unanswered'
        ? `<span class="pill" style="font-size:0.7rem">${escapeHtml(subjLabel)} · ${escapeHtml(chLabel)}</span>`
        : this.isSummaryMode() && chLabel
        ? `<span class="pill" style="font-size:0.7rem">${escapeHtml(chLabel)}</span>`
        : '';

    const isBookmarked = this.dataManager.isQuestionSaved(q.id);
    const timerBadgeHtml = this.timerEnabled
      ? `<span id="rnd-question-timer" class="rnd-timer-badge ${this.getTimerStateClass()}">⏱ ${this.formatQuestionTimer(this.questionSecondsLeft)}</span>`
      : '';

    const classicNavBarHtml = isClassicPractice
      ? `
        <div class="classic-q-topbar">
          <button id="classic-btn-back" type="button" class="btn btn-secondary" style="padding:7px 12px; font-size:0.82rem;">
            ${t('backToClassicList')}
          </button>
          <span class="mono-stat">${t('questionCounter', { cur: this.currentIndex + 1, total })}</span>
          <div class="classic-q-nav-btns">
            <button id="classic-btn-prev" type="button" class="btn btn-secondary" style="padding:7px 12px; font-size:0.82rem;" ${this.currentIndex === 0 ? 'disabled' : ''}>
              ${t('classicPrevBtn')}
            </button>
            <button id="classic-btn-next" type="button" class="btn btn-primary" style="padding:7px 12px; font-size:0.82rem;" ${this.currentIndex >= total - 1 ? 'disabled' : ''}>
              ${t('classicNextBtn')}
            </button>
          </div>
        </div>
      `
      : '';

    this.stageEl.innerHTML = `
      ${classicNavBarHtml}
      <article class="quiz-card">
        <div class="quiz-card-top">
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <span class="quiz-type-badge ${isEssay ? 'essay-badge' : ''}">${q.section ? t('sectionPrefix', { sec: q.section }) : ''}${typeLabel}</span>
            ${q.source ? `<span class="tag">${escapeHtml(q.source)}</span>` : ''}
            ${originBadge}
          </div>
          <div class="quiz-card-top-right">
            ${timerBadgeHtml}
            <button
              id="rnd-btn-bookmark"
              type="button"
              class="bookmark-btn ${isBookmarked ? 'saved' : ''}"
              aria-pressed="${isBookmarked}"
            >
              <span class="bookmark-star" aria-hidden="true">${isBookmarked ? '★' : '☆'}</span>
              <span>${isBookmarked ? t('bookmarkSaved') : t('bookmarkSave')}</span>
            </button>
            <span class="muted-label">${t('scoreLabel', { c: this.sessionCorrect, a: this.sessionAnswered })}</span>
          </div>
        </div>

        <div class="quiz-prompt">${sanitizeHtml(promptText)}</div>
        ${figureHtml}

        ${answerInputHtml}
        ${hintsHtml}
        ${feedbackHtml}

        <div class="quiz-actions-row">
          <div>
            ${
              hints.length > 0
                ? `
                  <button id="rnd-btn-hint" class="btn btn-ghost" ${!hasMoreHints ? 'disabled' : ''}>
                    ${
                      hasMoreHints
                        ? t('showHint', { cur: this.revealedHints, total: hints.length })
                        : t('allHintsShown', { total: hints.length })
                    }
                  </button>
                `
                : ''
            }
          </div>

          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            ${primaryActionHtml}
          </div>
        </div>
      </article>
    `;

    this.bindQuestionEvents(item);
    renderMath(this.stageEl);
  }

  bindQuestionEvents(item) {
    const q = item.question;

    const classicBackBtn = document.getElementById('classic-btn-back');
    if (classicBackBtn) {
      classicBackBtn.addEventListener('click', () => {
        this.stopQuestionTimer();
        this.classicView = 'list';
        this.resetQuestionState();
        this.saveCurrentSession();
        this.render();
      });
    }

    const classicPrevBtn = document.getElementById('classic-btn-prev');
    if (classicPrevBtn) {
      classicPrevBtn.addEventListener('click', () => {
        if (this.currentIndex > 0) {
          this.currentIndex -= 1;
          this.resetQuestionState();
          this.resetQuestionTimer();
          this.saveCurrentSession();
          this.render();
          if (this.timerEnabled) this.startQuestionTimer();
        }
      });
    }

    const classicNextBtn = document.getElementById('classic-btn-next');
    if (classicNextBtn) {
      classicNextBtn.addEventListener('click', () => {
        if (this.currentIndex < this.queue.length - 1) {
          this.currentIndex += 1;
          this.resetQuestionState();
          this.resetQuestionTimer();
          this.saveCurrentSession();
          this.render();
          if (this.timerEnabled) this.startQuestionTimer();
        }
      });
    }

    const bookmarkBtn = document.getElementById('rnd-btn-bookmark');
    if (bookmarkBtn) {
      bookmarkBtn.addEventListener('click', () => {
        const subjId = item.subjectId || this.subjectId;
        const chapId = item.chapterId || this.chapterId;
        const saved = this.dataManager.toggleSavedQuestion(subjId, chapId, q.id);
        if (this.onProgressChanged) this.onProgressChanged();
        if (this.onToast) {
          this.onToast(saved ? t('toastQuestionSaved') : t('toastQuestionUnsaved'));
        }
        this.render();
      });
    }

    if (q.type === 'mcq') {
      this.stageEl.querySelectorAll('[data-rnd-opt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (this.submitted) return;
          this.selectMcqOption(parseInt(btn.dataset.rndOpt, 10));
        });
      });
    } else if (q.type === 'essay') {
      if (q.energyDiagram) {
        this.bindEnergyDiagramEvents(q);
      }

      const textarea = document.getElementById('rnd-essay-input');
      if (textarea) {
        textarea.addEventListener('input', (e) => {
          this.essayDraft = e.target.value;
          this.saveCurrentSession();
        });
      }

      const revealBtn = document.getElementById('rnd-btn-reveal-solution');
      if (revealBtn) {
        revealBtn.addEventListener('click', () => {
          this.stopQuestionTimer();
          this.solutionRevealed = true;
          this.saveCurrentSession();
          this.render();
        });
      }

      const selfCorrectBtn = document.getElementById('rnd-btn-self-correct');
      if (selfCorrectBtn) {
        selfCorrectBtn.addEventListener('click', () => this.submitEssaySelfCheck(item, true));
      }

      const selfWrongBtn = document.getElementById('rnd-btn-self-wrong');
      if (selfWrongBtn) {
        selfWrongBtn.addEventListener('click', () => this.submitEssaySelfCheck(item, false));
      }
    } else {
      const inp = document.getElementById('rnd-numeric-input');
      if (inp) {
        inp.addEventListener('input', (e) => {
          this.numericDraft = e.target.value;
          this.saveCurrentSession();
        });
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && !this.submitted) this.submitAnswer(item);
        });
        if (!this.submitted) inp.focus();
      }
    }

    const hintBtn = document.getElementById('rnd-btn-hint');
    if (hintBtn) {
      hintBtn.addEventListener('click', () => {
        if (this.revealedHints < (q.hints || []).length) {
          this.revealedHints += 1;
          this.saveCurrentSession();
          this.render();
        }
      });
    }

    const skipBtn = document.getElementById('rnd-btn-skip');
    if (skipBtn) {
      skipBtn.addEventListener('click', () => this.skipQuestion(item));
    }

    const submitBtn = document.getElementById('rnd-btn-submit');
    if (submitBtn) {
      submitBtn.addEventListener('click', () => this.submitAnswer(item));
    }

    const nextBtn = document.getElementById('rnd-btn-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        if (
          this.mode === 'practice' &&
          this.practiceStyle === 'classic' &&
          this.currentIndex + 1 >= this.queue.length
        ) {
          this.stopQuestionTimer();
          this.classicView = 'list';
          this.resetQuestionState();
          this.saveCurrentSession();
          this.render();
          return;
        }
        this.currentIndex += 1;
        this.resetQuestionState();
        this.resetQuestionTimer();
        this.saveCurrentSession();
        this.render();
        if (this.timerEnabled && this.currentIndex < this.queue.length) {
          this.startQuestionTimer();
        }
      });
    }
  }

  skipQuestion(item) {
    if (this.submitted || !item || !item.question) return;
    this.stopQuestionTimer();
    const subjId = item.subjectId || this.subjectId;
    const chapId = item.chapterId || this.chapterId;
    this.dataManager.markQuestionSkipped(subjId, chapId, item.question.id);
    if (this.onProgressChanged) this.onProgressChanged();
    if (this.onToast) this.onToast(t('toastQuestionSkipped'));

    if (
      this.mode === 'practice' &&
      this.practiceStyle === 'classic' &&
      this.currentIndex + 1 >= this.queue.length
    ) {
      this.classicView = 'list';
      this.resetQuestionState();
      this.saveCurrentSession();
      this.render();
      return;
    }

    this.currentIndex += 1;
    this.resetQuestionState();
    this.resetQuestionTimer();
    this.saveCurrentSession();
    this.render();
    if (this.timerEnabled && this.currentIndex < this.queue.length) {
      this.startQuestionTimer();
    }
  }

  submitEssaySelfCheck(item, isCorrect) {
    if (this.submitted || !item || !item.question) return;
    const q = item.question;
    const subjId = item.subjectId || this.subjectId;
    const chapId = item.chapterId || this.chapterId;
    this.stopQuestionTimer();
    this.solutionRevealed = true;
    this.submitted = true;
    this.lastResultCorrect = Boolean(isCorrect);
    this.timedOut = false;
    this.sessionAnswered += 1;
    if (isCorrect) this.sessionCorrect += 1;

    this.dataManager.recordQuestionResult(subjId, chapId, q.id, Boolean(isCorrect));
    this.saveCurrentSession();
    if (this.onProgressChanged) this.onProgressChanged();
    this.render();
  }

  submitAnswer(item) {
    if (this.submitted || !item || !item.question) return;
    const q = item.question;
    let isCorrect = false;

    if (q.type === 'mcq') {
      if (
        this.selectedOption === null ||
        this.selectedOption === undefined ||
        Number.isNaN(this.selectedOption)
      ) {
        if (this.onToast) this.onToast(t('toastSelectOption'));
        return;
      }
      isCorrect = this.selectedOption === q.answer;
    } else {
      const inp = document.getElementById('rnd-numeric-input');
      if (inp) {
        this.numericDraft = inp.value;
      }
      const rawDraft = String(this.numericDraft ?? '').trim();
      if (!rawDraft) {
        if (this.onToast) this.onToast(t('toastEnterNumeric'));
        if (inp) inp.focus();
        return;
      }
      const val = parseNumericResponse(rawDraft);
      if (!Number.isFinite(val)) {
        if (this.onToast) this.onToast(t('toastInvalidNumeric'));
        if (inp) inp.focus();
        return;
      }
      const expected =
        typeof q.answer === 'number' ? q.answer : parseNumericResponse(q.answer);
      if (!Number.isFinite(expected)) {
        if (this.onToast) this.onToast(t('toastInvalidNumeric'));
        return;
      }
      const tol = typeof q.tolerance === 'number' ? q.tolerance : 0.05;
      isCorrect = Math.abs(val - expected) <= tol;
    }

    const subjId = item.subjectId || this.subjectId;
    const chapId = item.chapterId || this.chapterId;

    this.stopQuestionTimer();
    this.submitted = true;
    this.lastResultCorrect = isCorrect;
    this.timedOut = false;
    this.sessionAnswered += 1;
    if (isCorrect) this.sessionCorrect += 1;

    this.dataManager.recordQuestionResult(subjId, chapId, q.id, isCorrect);
    this.saveCurrentSession();
    if (this.onProgressChanged) this.onProgressChanged();
    this.render();
  }

  renderSummary() {
    this.stopQuestionTimer();
    const total = this.queue.length;
    const pct = total > 0 ? Math.round((this.sessionCorrect / total) * 100) : 0;
    const chapterFilter = this.getActiveChapterFilter();
    const wrongCount = this.dataManager.getWrongQuestionEntries(
      this.subjectId,
      chapterFilter
    ).length;

    const summaryBadge =
      this.mode === 'wrong'
        ? t('mistakeReviewComplete')
        : this.mode === 'saved'
        ? t('savedReviewComplete')
        : this.mode === 'unanswered'
        ? t('unansweredReviewComplete')
        : t('rndCompleteTitle');

    this.setProgressMeta(t('sessionComplete'));
    this.stageEl.innerHTML = `
      <div class="quiz-card" style="text-align:center; align-items:center; padding:36px 24px;">
        <span class="pill">${summaryBadge}</span>
        <h3 style="margin:6px 0 0; font-size:1.5rem;">${t('scoreLabel', { c: this.sessionCorrect, a: total })} (${pct}%)</h3>
        <p class="muted-label" style="max-width:480px">
          ${pct === 100 ? t('summaryPerfect') : t('summaryMissed')}
        </p>
        <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center; margin-top:8px;">
          <button id="rnd-btn-new-set" class="btn btn-primary">
            ${this.mode === 'practice' ? t('rndNewSetBtn') : t('practiceAgain')}
          </button>
          ${
            wrongCount > 0 && this.mode === 'practice'
              ? `<button id="rnd-btn-go-wrong" class="btn btn-secondary">${t('reviewWrongCount', { n: wrongCount })}</button>`
              : ''
          }
          ${
            this.mode !== 'practice'
              ? `<button id="rnd-btn-back-set" class="btn btn-secondary">${t('goToChapterQuiz')}</button>`
              : ''
          }
        </div>
      </div>
    `;

    document.getElementById('rnd-btn-new-set').addEventListener('click', () => {
      this.generateNewSet();
    });

    const wrongBtn = document.getElementById('rnd-btn-go-wrong');
    if (wrongBtn) wrongBtn.addEventListener('click', () => this.setMode('wrong'));

    const backSetBtn = document.getElementById('rnd-btn-back-set');
    if (backSetBtn) backSetBtn.addEventListener('click', () => this.setMode('practice'));
  }

  getEnergyDraft(q) {
    const stages = q?.energyDiagram?.stages || [];
    if (!this.energyDrafts[q.id] || this.energyDrafts[q.id].length !== stages.length) {
      this.energyDrafts[q.id] = stages.map(() => ({ K: 0, Ug: 0, Us: 0, Eint: 0 }));
    }
    return this.energyDrafts[q.id];
  }

  renderEnergyBarsHtml(bars, { allowNegativeUg = false, stageIdx = 0, prefix = 'usr' } = {}) {
    const maxPos = 120;
    const maxNeg = allowNegativeUg ? 30 : 0;
    const keys = [
      { key: 'K', label: 'K', cls: 'bar-k' },
      { key: 'Ug', label: 'U<sub>g</sub>', cls: 'bar-ug' },
      { key: 'Us', label: 'U<sub>s</sub>', cls: 'bar-us' },
      { key: 'Eint', label: 'E<sub>int</sub>', cls: 'bar-eint' },
      { key: 'Total', label: 'E<sub>tot</sub>', cls: 'bar-tot' },
    ];
    const totalVal =
      typeof bars.Total === 'number'
        ? bars.Total
        : (Number(bars.K) || 0) + (Number(bars.Ug) || 0) + (Number(bars.Us) || 0) + (Number(bars.Eint) || 0);

    return `
      <div class="ed-chart ${allowNegativeUg ? 'has-neg' : ''}">
        ${keys
          .map(({ key, label, cls }) => {
            const val = key === 'Total' ? totalVal : Number(bars[key]) || 0;
            const posPct = val > 0 ? Math.min(100, (val / maxPos) * 100) : 0;
            const negPct = val < 0 && maxNeg > 0 ? Math.min(100, (Math.abs(val) / maxNeg) * 100) : 0;
            return `
              <div class="ed-bar-col" data-ed-col="${prefix}-${stageIdx}-${key}">
                <span class="ed-bar-val">${val}%</span>
                <div class="ed-bar-pos-track">
                  <div class="ed-bar-fill ${cls}" style="height:${posPct.toFixed(1)}%"></div>
                </div>
                ${
                  allowNegativeUg
                    ? `<div class="ed-bar-neg-track">
                         <div class="ed-bar-fill ${cls} is-neg" style="height:${negPct.toFixed(1)}%"></div>
                       </div>`
                    : ''
                }
                <span class="ed-bar-label">${label}</span>
              </div>
            `;
          })
          .join('')}
      </div>
    `;
  }

  renderEnergyDiagramStudio(q, { isReference = false, disabled = false } = {}) {
    const ed = q.energyDiagram;
    if (!ed || !Array.isArray(ed.stages) || !ed.stages.length) return '';

    const systemText = loc(ed, 'system') || ed.system || '';
    const allowNegativeUg = ed.stages.some((st) => (st.bars?.Ug ?? 0) < 0);
    const draft = isReference ? null : this.getEnergyDraft(q);

    const stagesHtml = ed.stages
      .map((st, idx) => {
        const stLabel = loc(st, 'label') || st.label || '';
        const stNote = loc(st, 'note') || st.note || '';
        const bars = isReference ? st.bars : draft[idx];
        const slidersHtml = isReference
          ? `<p class="ed-stage-note">${escapeHtml(stNote)}</p>`
          : `
            <div class="ed-sliders">
              ${[
                { key: 'K', label: 'K', min: 0, max: 120 },
                { key: 'Ug', label: 'Ug', min: allowNegativeUg ? -30 : 0, max: 120 },
                { key: 'Us', label: 'Us', min: 0, max: 120 },
                { key: 'Eint', label: 'Eint', min: 0, max: 120 },
              ]
                .map(
                  (s) => `
                  <label class="ed-slider-row">
                    <span class="ed-slider-name ed-color-${s.key.toLowerCase()}">${s.label}</span>
                    <input
                      type="range"
                      class="ed-slider-input"
                      data-ed-stage="${idx}"
                      data-ed-key="${s.key}"
                      min="${s.min}"
                      max="${s.max}"
                      step="5"
                      value="${bars[s.key] ?? 0}"
                      ${disabled ? 'disabled' : ''}
                    />
                    <span class="ed-slider-num" data-ed-num="${idx}-${s.key}">${bars[s.key] ?? 0}%</span>
                  </label>
                `
                )
                .join('')}
            </div>
          `;

        return `
          <div class="ed-stage-card ${isReference ? 'is-ref' : ''}">
            <div class="ed-stage-title">${escapeHtml(stLabel)}</div>
            ${this.renderEnergyBarsHtml(bars, {
              allowNegativeUg,
              stageIdx: idx,
              prefix: isReference ? 'ref' : 'usr',
            })}
            ${slidersHtml}
          </div>
        `;
      })
      .join('');

    if (isReference) {
      return `
        <div class="ed-reference-box">
          <div class="ed-header-row">
            <span class="ed-ref-title">📊 ${t('edReferenceDiagram')}</span>
            <span class="ed-system-pill">${t('edSystemLabel')} ${escapeHtml(systemText)}</span>
          </div>
          <div class="ed-stages-grid">${stagesHtml}</div>
        </div>
      `;
    }

    return `
      <div class="ed-studio" data-ed-qid="${escapeHtml(q.id)}">
        <div class="ed-header-row">
          <span class="pill">📊 ${t('edBadge')}</span>
          <span class="ed-system-pill">${t('edSystemLabel')} ${escapeHtml(systemText)}</span>
          ${
            !disabled
              ? `<button id="ed-btn-reset" type="button" class="btn btn-ghost btn-sm">${t('edResetBtn')}</button>`
              : ''
          }
        </div>
        <p class="ed-hint-text">${t('edInteractiveHint')}</p>
        <div class="ed-stages-grid">${stagesHtml}</div>
      </div>
    `;
  }

  bindEnergyDiagramEvents(q) {
    const ed = q.energyDiagram;
    if (!ed) return;
    const draft = this.getEnergyDraft(q);
    const allowNegativeUg = ed.stages.some((st) => (st.bars?.Ug ?? 0) < 0);
    const maxPos = 120;
    const maxNeg = allowNegativeUg ? 30 : 0;

    const updateBarVisual = (stageIdx, key, val) => {
      const col = this.stageEl.querySelector(`[data-ed-col="usr-${stageIdx}-${key}"]`);
      if (!col) return;
      const valEl = col.querySelector('.ed-bar-val');
      if (valEl) valEl.textContent = `${val}%`;
      const posFill = col.querySelector('.ed-bar-pos-track .ed-bar-fill');
      if (posFill) {
        posFill.style.height = `${val > 0 ? Math.min(100, (val / maxPos) * 100).toFixed(1) : 0}%`;
      }
      const negFill = col.querySelector('.ed-bar-neg-track .ed-bar-fill');
      if (negFill && maxNeg > 0) {
        negFill.style.height = `${val < 0 ? Math.min(100, (Math.abs(val) / maxNeg) * 100).toFixed(1) : 0}%`;
      }
    };

    this.stageEl.querySelectorAll('.ed-slider-input').forEach((slider) => {
      slider.addEventListener('input', (e) => {
        const stIdx = parseInt(e.target.dataset.edStage, 10);
        const key = e.target.dataset.edKey;
        const val = parseInt(e.target.value, 10) || 0;
        if (!draft[stIdx]) return;
        draft[stIdx][key] = val;

        const numEl = this.stageEl.querySelector(`[data-ed-num="${stIdx}-${key}"]`);
        if (numEl) numEl.textContent = `${val}%`;

        updateBarVisual(stIdx, key, val);
        const tot = (draft[stIdx].K || 0) + (draft[stIdx].Ug || 0) + (draft[stIdx].Us || 0) + (draft[stIdx].Eint || 0);
        updateBarVisual(stIdx, 'Total', tot);
      });
      slider.addEventListener('change', () => {
        this.saveCurrentSession();
      });
    });

    const resetBtn = document.getElementById('ed-btn-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        this.energyDrafts[q.id] = ed.stages.map(() => ({ K: 0, Ug: 0, Us: 0, Eint: 0 }));
        this.saveCurrentSession();
        this.render();
      });
    }
  }

  /* ==================== KEYBOARD SHORTCUT HELPERS ==================== */

  isQuestionActive() {
    if (!Array.isArray(this.queue) || this.queue.length === 0) return false;
    if (this.currentIndex < 0 || this.currentIndex >= this.queue.length) return false;
    if (this.mode === 'practice' && this.practiceStyle === 'classic' && this.classicView === 'list') {
      return false;
    }
    return true;
  }

  getCurrentItem() {
    return this.isQuestionActive() ? this.queue[this.currentIndex] : null;
  }

  selectMcqOption(idx) {
    const item = this.getCurrentItem();
    if (!item || this.submitted) return false;
    const q = item.question;
    if (!q || q.type !== 'mcq' || !Array.isArray(q.options)) return false;
    if (idx < 0 || idx >= q.options.length) return false;
    this.selectedOption = idx;
    this.saveCurrentSession();
    // Surgical DOM update — avoids full innerHTML rebuild & KaTeX re-render
    if (this.stageEl) {
      this.stageEl.querySelectorAll('[data-rnd-opt]').forEach((btn) => {
        const optIdx = parseInt(btn.dataset.rndOpt, 10);
        btn.classList.toggle('selected', optIdx === idx);
      });
    }
    return true;
  }

  triggerPrimaryAction() {
    const item = this.getCurrentItem();
    if (!item || !item.question) return false;
    const q = item.question;

    if (this.submitted) {
      if (
        this.mode === 'practice' &&
        this.practiceStyle === 'classic' &&
        this.currentIndex + 1 >= this.queue.length
      ) {
        this.stopQuestionTimer();
        this.classicView = 'list';
        this.resetQuestionState();
        this.saveCurrentSession();
        this.render();
        return true;
      }
      this.currentIndex += 1;
      this.resetQuestionState();
      this.resetQuestionTimer();
      this.saveCurrentSession();
      this.render();
      if (this.timerEnabled && this.currentIndex < this.queue.length) {
        this.startQuestionTimer();
      }
      return true;
    }

    if (q.type === 'essay') {
      if (!this.solutionRevealed) {
        this.stopQuestionTimer();
        this.solutionRevealed = true;
        this.saveCurrentSession();
        this.render();
        return true;
      }
      return false;
    }

    this.submitAnswer(item);
    return true;
  }

  revealNextHint() {
    const item = this.getCurrentItem();
    if (!item || !item.question) return false;
    const hints = loc(item.question, 'hints') || [];
    if (this.revealedHints >= hints.length) return false;
    this.revealedHints += 1;
    this.saveCurrentSession();
    this.render();
    return true;
  }

  toggleCurrentBookmark() {
    const item = this.getCurrentItem();
    if (!item || !item.question) return false;
    const subjId = item.subjectId || this.subjectId;
    const chapId = item.chapterId || this.chapterId;
    const saved = this.dataManager.toggleSavedQuestion(subjId, chapId, item.question.id);
    if (this.onProgressChanged) this.onProgressChanged();
    if (this.onToast) {
      this.onToast(saved ? t('toastQuestionSaved') : t('toastQuestionUnsaved'));
    }
    this.render();
    return true;
  }

  skipCurrentQuestion() {
    const item = this.getCurrentItem();
    if (!item || this.submitted) return false;
    this.skipQuestion(item);
    return true;
  }

  navigateClassic(delta) {
    if (
      !this.isQuestionActive() ||
      this.mode !== 'practice' ||
      this.practiceStyle !== 'classic'
    ) {
      return false;
    }
    const nextIdx = this.currentIndex + delta;
    if (nextIdx < 0 || nextIdx >= this.queue.length) return false;
    this.currentIndex = nextIdx;
    this.resetQuestionState();
    this.resetQuestionTimer();
    this.saveCurrentSession();
    this.render();
    if (this.timerEnabled) this.startQuestionTimer();
    return true;
  }
}

/* ============================================================================
   TAB 4: MOCK EXAM ENGINE (ALL 4 SUBJECTS — LOBBY / EXAM ROOM / RESULT)
   ============================================================================ */

const MOCK_DRAFT_STORAGE_KEY = 'vgu_stem_studio_active_mock_v1';

export class MockExamEngine {
  constructor({ rootEl, dataManager, onProgressChanged, onToast, onExamStarted, onJumpToChapter }) {
    this.rootEl = rootEl;
    this.dataManager = dataManager;
    this.onProgressChanged = onProgressChanged;
    this.onToast = onToast;
    this.onExamStarted = onExamStarted;
    this.onJumpToChapter = onJumpToChapter;

    this.subjectId = 'physics';
    this.phase = 'lobby'; // 'lobby' | 'active' | 'result'
    this.timerEnabled = true;

    this.questions = []; // Array of { subjectId, chapterId, question (shuffled options) }
    this.currentIndex = 0;
    this.answers = {}; // { [idx]: number (mcq) | string (numeric) }
    this.flagged = new Set();

    this.durationSeconds = 90 * 60;
    this.secondsLeft = 90 * 60;
    this.elapsedSeconds = 0;
    this.timerInterval = null;
    this.lastResult = null;
  }

  getExamConfig(subjectId) {
    if (subjectId === 'calculus') return { count: 11, minutes: 120 };
    if (subjectId === 'linalg') return { count: 16, minutes: 90 };
    if (subjectId === 'english_eng') return { count: 15, minutes: 90 };
    return { count: 15, minutes: 90 };
  }

  setSubject(subjectId) {
    if (this.subjectId === subjectId && this.phase !== 'lobby') {
      this.render();
      return;
    }
    this.stopTimer();
    this.subjectId = subjectId;
    this.phase = 'lobby';
    this.lastResult = null;
    this.render();
  }

  refreshLanguage() {
    this.render();
  }

  stopTimer() {
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  formatClock(totalSec) {
    const s = Math.max(0, totalSec);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  formatShortDate(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return '';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}`;
  }

  saveExamDraft() {
    if (this.phase !== 'active' || !Array.isArray(this.questions) || this.questions.length === 0) {
      return;
    }
    try {
      const payload = {
        subjectId: this.subjectId,
        questions: this.questions,
        currentIndex: this.currentIndex,
        answers: this.answers,
        flagged: Array.from(this.flagged),
        timerEnabled: this.timerEnabled,
        durationSeconds: this.durationSeconds,
        secondsLeft: this.secondsLeft,
        elapsedSeconds: this.elapsedSeconds,
        savedAt: new Date().toISOString(),
      };
      sessionStorage.setItem(MOCK_DRAFT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }

  loadExamDraft(subjectId = this.subjectId) {
    try {
      const raw = sessionStorage.getItem(MOCK_DRAFT_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        parsed.subjectId !== subjectId ||
        !Array.isArray(parsed.questions) ||
        parsed.questions.length === 0
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  clearExamDraft() {
    try {
      sessionStorage.removeItem(MOCK_DRAFT_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }

  startExamTimerLoop() {
    this.stopTimer();
    if (this.timerEnabled) {
      this.timerInterval = setInterval(() => {
        this.elapsedSeconds += 1;
        if (this.secondsLeft > 0) {
          this.secondsLeft -= 1;
          const el = document.getElementById('mock-timer-clock');
          if (el) {
            el.textContent = this.formatClock(this.secondsLeft);
            el.classList.toggle('timer-danger', this.secondsLeft <= 300);
          }
          if (this.elapsedSeconds % 5 === 0) {
            this.saveExamDraft();
          }
        } else {
          this.submitExam(true);
        }
      }, 1000);
    } else {
      this.timerInterval = setInterval(() => {
        this.elapsedSeconds += 1;
        if (this.elapsedSeconds % 5 === 0) {
          this.saveExamDraft();
        }
      }, 1000);
    }
  }

  resumeExamFromDraft(draft) {
    if (!draft || !Array.isArray(draft.questions) || draft.questions.length === 0) return false;
    this.stopTimer();
    this.subjectId = draft.subjectId;
    this.questions = draft.questions;
    this.currentIndex = Math.min(
      Math.max(0, Number(draft.currentIndex) || 0),
      this.questions.length - 1
    );
    this.answers = draft.answers && typeof draft.answers === 'object' ? { ...draft.answers } : {};
    this.flagged = new Set(Array.isArray(draft.flagged) ? draft.flagged : []);
    this.timerEnabled = typeof draft.timerEnabled === 'boolean' ? draft.timerEnabled : true;
    this.durationSeconds = Number(draft.durationSeconds) || 90 * 60;
    const rawLeft = Number(draft.secondsLeft);
    this.secondsLeft = Number.isFinite(rawLeft) ? Math.max(0, rawLeft) : this.durationSeconds;
    this.elapsedSeconds = Math.max(0, Number(draft.elapsedSeconds) || 0);
    this.phase = 'active';
    if (this.onExamStarted) this.onExamStarted();
    this.saveExamDraft();
    this.startExamTimerLoop();
    this.render();
    return true;
  }

  startNewExam() {
    this.stopTimer();
    const cfg = this.getExamConfig(this.subjectId);
    const pool = this.dataManager
      .getMockExamPool(this.subjectId)
      .filter((e) => e.question && (e.question.type === 'mcq' || e.question.type === 'numeric'));
    if (!pool.length) return;

    let selected = [];

    if (this.subjectId === 'calculus') {
      // Authentic VGU Calculus 1 structure: for each slot Q1..Q11, randomly pick ECE 2024 or ECE 2025
      const bySlot = new Map();
      for (const entry of pool) {
        const slot = entry.question.slot;
        if (slot) {
          if (!bySlot.has(slot)) bySlot.set(slot, []);
          bySlot.get(slot).push(entry);
        }
      }
      if (bySlot.size >= 11) {
        for (let s = 1; s <= 11; s++) {
          const candidates = bySlot.get(s) || [];
          if (candidates.length > 0) {
            const pick = candidates[Math.floor(Math.random() * candidates.length)];
            selected.push(pick);
          }
        }
      } else {
        selected = fisherYatesShuffle(pool).slice(0, cfg.count);
      }
    } else if (this.subjectId === 'linalg') {
      // VGU Linear Algebra Final Exam blueprint (16 questions):
      // 7 questions (Lec 3 + Det <= 4x4), 4 questions (Lec 4), 5 questions (Lec 6P1)
      const lec2Det = [];
      const lec3 = [];
      const lec4 = [];
      const lec6 = [];

      for (const entry of pool) {
        const cid = entry.chapterId || entry.question?.chapterId || '';
        const qid = String(entry.question?.id || '').toLowerCase();
        if (cid === 'la-lec-2' || qid.startsWith('la-2-')) {
          lec2Det.push(entry);
        } else if (cid === 'la-lec-3' || qid.startsWith('la-3')) {
          lec3.push(entry);
        } else if (cid === 'la-lec-4' || qid.startsWith('la-4-')) {
          lec4.push(entry);
        } else if (cid === 'la-lec-6' || qid.startsWith('la-6-')) {
          lec6.push(entry);
        }
      }

      const usedIds = new Set();
      const pickFrom = (arr, quota) => {
        const picks = fisherYatesShuffle(arr.filter((e) => !usedIds.has(e.question.id))).slice(
          0,
          quota
        );
        for (const p of picks) {
          selected.push(p);
          usedIds.add(p.question.id);
        }
        return picks.length;
      };

      // Group 1 (7): prioritize 2 Det (<=4x4) + 5 Lec 3 (or fill up to 7 across both)
      const detPicked = pickFrom(lec2Det, 2);
      const lec3Picked = pickFrom(lec3, 7 - detPicked);
      if (detPicked + lec3Picked < 7) {
        pickFrom([...lec2Det, ...lec3], 7 - detPicked - lec3Picked);
      }

      // Group 2 (4): Lec 4
      pickFrom(lec4, 4);

      // Group 3 (5): Lec 6P1
      pickFrom(lec6, 5);

      // Backfill if any bucket was short
      if (selected.length < cfg.count) {
        const rest = fisherYatesShuffle(pool.filter((e) => !usedIds.has(e.question.id)));
        selected.push(...rest.slice(0, cfg.count - selected.length));
      }

      selected = fisherYatesShuffle(selected);
    } else if (this.subjectId === 'english_eng') {
      // Balanced across all 5 sections: A1, A2, A3, A4, A5 (mcq/numeric only, no essay)
      const sectionOrder = ['A1', 'A2', 'A3', 'A4', 'A5'];
      const buckets = { A1: [], A2: [], A3: [], A4: [], A5: [] };
      for (const entry of pool) {
        const sec = entry.question.section;
        if (buckets[sec]) buckets[sec].push(entry);
      }
      const basePerSec = Math.floor(cfg.count / sectionOrder.length);
      let remainder = cfg.count % sectionOrder.length;
      const usedIds = new Set();
      for (const sec of sectionOrder) {
        const quota = basePerSec + (remainder > 0 ? 1 : 0);
        if (remainder > 0) remainder -= 1;
        const picks = fisherYatesShuffle(buckets[sec]).slice(0, quota);
        for (const p of picks) {
          selected.push(p);
          usedIds.add(p.question.id);
        }
      }
      if (selected.length < cfg.count) {
        const rest = fisherYatesShuffle(pool.filter((e) => !usedIds.has(e.question.id)));
        selected.push(...rest.slice(0, cfg.count - selected.length));
      }
    } else if (this.subjectId === 'physics') {
      // VGU Physics 1 Final Exam blueprint (15 questions, 90 min):
      // Balanced across Lecture 3–4 (4), Lecture 5 (4), Lecture 6 (4), and Rotational Motion (3)
      // (Excludes Midterm Lec 1–2 and essay questions)
      const lec34 = [];
      const lec5 = [];
      const lec6 = [];
      const lecRot = [];

      for (const entry of pool) {
        const cid = entry.chapterId || entry.question?.chapterId || '';
        const qid = String(entry.question?.id || '').toLowerCase();
        const src = String(entry.question?.source || '').toLowerCase();
        if (cid === 'phy-lec-rot' || qid.startsWith('phy-rot-') || src.includes('rotational')) {
          lecRot.push(entry);
        } else if (cid === 'phy-lec-6' || qid.startsWith('phy-6-') || /\blecture\s*6\b/.test(src)) {
          lec6.push(entry);
        } else if (cid === 'phy-lec-5' || qid.startsWith('phy-5') || /\blecture\s*5/.test(src)) {
          lec5.push(entry);
        } else {
          lec34.push(entry);
        }
      }

      const usedIds = new Set();
      const pickFrom = (arr, quota) => {
        const picks = fisherYatesShuffle(arr.filter((e) => !usedIds.has(e.question.id))).slice(
          0,
          quota
        );
        for (const p of picks) {
          selected.push(p);
          usedIds.add(p.question.id);
        }
      };

      pickFrom(lec34, 4);
      pickFrom(lec5, 4);
      pickFrom(lec6, 4);
      pickFrom(lecRot, 3);

      if (selected.length < cfg.count) {
        const rest = fisherYatesShuffle(pool.filter((e) => !usedIds.has(e.question.id)));
        selected.push(...rest.slice(0, cfg.count - selected.length));
      }

      selected = fisherYatesShuffle(selected);
    } else {
      selected = fisherYatesShuffle(pool).slice(0, cfg.count);
    }

    this.questions = selected.map((entry) => ({
      ...entry,
      question: shuffleQuestionOptions(entry.question),
    }));

    this.currentIndex = 0;
    this.answers = {};
    this.flagged = new Set();
    this.durationSeconds = cfg.minutes * 60;
    this.secondsLeft = this.durationSeconds;
    this.elapsedSeconds = 0;
    this.phase = 'active';
    if (this.onExamStarted) this.onExamStarted();
    this.saveExamDraft();
    this.startExamTimerLoop();

    this.render();
  }

  isAnswered(idx) {
    const val = this.answers[idx];
    if (val === undefined || val === null) return false;
    if (typeof val === 'string') return val.trim().length > 0;
    return true;
  }

  submitExam(auto = false) {
    if (!auto) {
      const unanswered = this.questions.filter((_, i) => !this.isAnswered(i)).length;
      const promptMsg =
        unanswered > 0
          ? t('mockConfirmUnanswered', { n: unanswered })
          : t('mockConfirmSubmit');
      if (!window.confirm(promptMsg)) return;
    } else if (this.onToast) {
      this.onToast(t('mockTimeUpMsg'));
    }

    this.stopTimer();

    let correct = 0;
    let wrongCount = 0;
    const details = this.questions.map((entry, idx) => {
      const q = entry.question;
      const userAns = this.answers[idx];
      let isRight = false;

      if (q.type === 'mcq') {
        isRight = userAns === q.answer;
      } else if (typeof userAns === 'string' && userAns.trim() !== '') {
        const parsed = parseNumericResponse(userAns);
        const tol = typeof q.tolerance === 'number' ? q.tolerance : 0.05;
        isRight = !Number.isNaN(parsed) && Math.abs(parsed - q.answer) <= tol;
      }

      if (isRight) {
        correct += 1;
      } else {
        wrongCount += 1;
      }

      // Sync to Review Mistakes / Progress bank (batched; saved once after loop)
      this.dataManager.recordQuestionResult(entry.subjectId, entry.chapterId, q.id, isRight, {
        skipSave: true,
      });

      return { entry, userAns, isRight };
    });

    const total = this.questions.length || 1;
    const score100 = Math.round((correct / total) * 1000) / 10;
    const score10 = Math.round((correct / total) * 100) / 10;

    // Record attempt history + completion in one batched save
    this.dataManager.recordMockExamAttempt(
      {
        subjectId: this.subjectId,
        score10,
        score100,
        correct,
        total,
        elapsedSeconds: this.elapsedSeconds,
      },
      { skipSave: true }
    );
    this.dataManager.saveProgress();
    this.clearExamDraft();
    if (this.onProgressChanged) this.onProgressChanged();

    this.lastResult = {
      correct,
      wrong: wrongCount,
      total,
      score100,
      score10,
      passed: score10 >= 5.0,
      elapsedSeconds: this.elapsedSeconds,
      details,
    };

    this.phase = 'result';
    this.render();
  }

  render() {
    if (!this.rootEl) return;
    if (this.phase === 'lobby') this.renderLobby();
    else if (this.phase === 'active') this.renderActiveExam();
    else if (this.phase === 'result') this.renderResult();
    renderMath(this.rootEl);
  }

  renderLobby() {
    const subject = this.dataManager.getSubject(this.subjectId);
    const cfg = this.getExamConfig(this.subjectId);
    const pool = this.dataManager.getMockExamPool(this.subjectId);
    const actualCount = Math.min(cfg.count, pool.length);
    const scopeKey = `mockScope_${this.subjectId}`;
    const scopeText =
      this.subjectId === 'physics' || this.subjectId === 'linalg' ? t(scopeKey) : '';

    // 1. Check unfinished sessionStorage draft for this subject
    const draft = this.loadExamDraft(this.subjectId);
    let resumeBannerHtml = '';
    if (draft) {
      const answeredCount = Object.values(draft.answers || {}).filter(
        (v) => v !== undefined && v !== null && (typeof v !== 'string' || v.trim().length > 0)
      ).length;
      const metaText = draft.timerEnabled
        ? t('mockResumeMeta', {
            cur: (Number(draft.currentIndex) || 0) + 1,
            total: draft.questions.length,
            answered: answeredCount,
            time: this.formatClock(Number(draft.secondsLeft) || 0),
          })
        : t('mockResumeMetaUntimed', {
            cur: (Number(draft.currentIndex) || 0) + 1,
            total: draft.questions.length,
            answered: answeredCount,
          });
      resumeBannerHtml = `
        <div class="mock-resume-banner">
          <div class="mock-resume-info">
            <strong>⚠ ${escapeHtml(t('mockResumeTitle'))}</strong>
            <span class="muted-label">${escapeHtml(metaText)}</span>
          </div>
          <div class="mock-resume-actions">
            <button id="mock-btn-resume" type="button" class="btn btn-primary">${t('mockResumeBtn')}</button>
            <button id="mock-btn-discard" type="button" class="btn btn-ghost">${t('mockDiscardBtn')}</button>
          </div>
        </div>
      `;
    }

    // 2. Mock Exam History (latest 5 attempts for this subject)
    const allHistory = this.dataManager.getMockExamHistory(this.subjectId, 0);
    const recentHistory = allHistory.slice(0, 5);
    const bestScore10 =
      allHistory.length > 0
        ? Math.max(...allHistory.map((h) => Number(h.score10) || 0))
        : null;
    let trendHtml = '';
    if (allHistory.length >= 2) {
      const delta = Math.round((allHistory[0].score10 - allHistory[1].score10) * 10) / 10;
      if (delta > 0) {
        trendHtml = `<span class="mock-trend up">↑ +${delta.toFixed(1)}</span>`;
      } else if (delta < 0) {
        trendHtml = `<span class="mock-trend down">↓ ${delta.toFixed(1)}</span>`;
      }
    }

    const historyRowsHtml =
      recentHistory.length === 0
        ? `<p class="muted-label" style="margin:4px 0 0;">${escapeHtml(t('mockHistoryEmpty'))}</p>`
        : `
          <div class="mock-history-list">
            ${recentHistory
              .map((h) => {
                const passed = h.score10 >= 5.0;
                return `
                  <div class="mock-history-row">
                    <span class="mono-stat">${escapeHtml(this.formatShortDate(h.takenAt))}</span>
                    <strong class="${passed ? 'text-success' : 'text-danger'}">${h.score10.toFixed(1)}/10</strong>
                    <span class="muted-label">${h.correct}/${h.total}</span>
                    <span class="mono-stat muted-label">${this.formatClock(h.elapsedSeconds)}</span>
                    <span class="mock-history-pill ${passed ? 'pass' : 'fail'}">${passed ? '✓' : '✕'}</span>
                  </div>
                `;
              })
              .join('')}
          </div>
        `;

    // 3. Chapter Weakness Radar
    const weaknessList = this.dataManager.getChapterWeaknessStats(this.subjectId);
    const hasAnyActivity = weaknessList.some((w) => w.wrong > 0 || w.skipped > 0 || w.solved > 0);
    const hasAnyWrong = weaknessList.some((w) => w.wrong > 0);
    const topWeak = weaknessList.slice(0, 4);

    const weaknessRowsHtml = !hasAnyActivity
      ? `<p class="muted-label" style="margin:4px 0 0;">${escapeHtml(t('mockWeaknessEmpty'))}</p>`
      : `
        ${
          !hasAnyWrong
            ? `<p class="muted-label" style="margin:0 0 8px; color:var(--success);">✓ ${escapeHtml(t('mockWeaknessAllGood'))}</p>`
            : ''
        }
        <div class="mock-weakness-list">
          ${topWeak
            .map((w) => {
              const title = loc(w.chapterObj, 'title');
              return `
                <div class="mock-weakness-row ${w.wrong > 0 ? 'has-wrong' : ''}">
                  <div class="mock-weakness-info">
                    <span class="mock-weakness-title" title="${escapeHtml(title)}">${escapeHtml(title)}</span>
                    <div class="mock-weakness-chips">
                      ${w.wrong > 0 ? `<span class="weak-chip danger">${escapeHtml(t('mockWeaknessWrong', { n: w.wrong }))}</span>` : ''}
                      ${w.skipped > 0 ? `<span class="weak-chip warning">${escapeHtml(t('mockWeaknessSkipped', { n: w.skipped }))}</span>` : ''}
                      <span class="weak-chip neutral">${escapeHtml(t('mockWeaknessSolved', { s: w.solved, t: w.total }))}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    class="btn btn-secondary btn-weak-jump"
                    data-weak-chapter="${escapeHtml(w.chapterId)}"
                    data-weak-wrong="${w.wrong > 0 ? '1' : '0'}"
                  >
                    ${escapeHtml(t('mockWeaknessAction'))}
                  </button>
                </div>
              `;
            })
            .join('')}
        </div>
      `;

    this.rootEl.innerHTML = `
      ${resumeBannerHtml}
      <div class="mock-lobby-card">
        <span class="pill">${t('mockLobbyBadge')}</span>
        <h3 class="mock-lobby-title">${subject ? loc(subject, 'name') : ''} <span class="mono-stat">(${subject?.code || ''})</span></h3>
        ${
          scopeText
            ? `<div class="mock-scope-badge" style="display:inline-flex; align-items:center; gap:6px; padding:6px 14px; border-radius:999px; background:var(--accent-soft); border:1px solid var(--accent-border); color:var(--accent); font-size:0.82rem; font-weight:500;">${scopeText}</div>`
            : ''
        }
        <p class="muted-label">${t('mockPoolInfo', { pool: pool.length })}</p>

        <div class="mock-stats-grid">
          <div class="telemetry-card">
            <span class="telemetry-label">${t('mockSubjectLabel')}</span>
            <span class="telemetry-value">${subject?.code || ''}</span>
          </div>
          <div class="telemetry-card">
            <span class="telemetry-label">${t('mockCountLabel')}</span>
            <span class="telemetry-value">${t('mockQuestionsCount', { n: actualCount })}</span>
          </div>
          <div class="telemetry-card">
            <span class="telemetry-label">${t('mockDurationLabel')}</span>
            <span class="telemetry-value">${t('mockMinutes', { m: cfg.minutes })}</span>
          </div>
        </div>

        <div class="switch-row" style="width:100%; max-width:540px;">
          <div style="text-align:left;">
            <strong class="switch-title">${t('mockTimerToggleLabel')}</strong>
            <p class="muted-label" style="font-size:0.78rem;">${t('mockTimerToggleHint')}</p>
          </div>
          <label class="toggle-switch">
            <input id="mock-timer-toggle" type="checkbox" ${this.timerEnabled ? 'checked' : ''} />
            <span class="toggle-slider"></span>
          </label>
        </div>

        <button id="mock-btn-start" class="btn btn-primary" style="padding:12px 26px; font-size:0.95rem;" ${pool.length === 0 ? 'disabled' : ''}>
          ▶ ${t('mockStartBtn')}
        </button>
      </div>

      <div class="mock-insights-grid">
        <section class="mock-insight-card">
          <div class="mock-insight-header">
            <h4>📈 ${escapeHtml(t('mockHistoryTitle'))}</h4>
            <div class="mock-insight-badges">
              ${
                bestScore10 !== null
                  ? `<span class="pill" style="font-size:0.7rem;">${escapeHtml(t('mockHistoryBest', { score: bestScore10.toFixed(1) }))}</span>`
                  : ''
              }
              ${trendHtml}
            </div>
          </div>
          ${historyRowsHtml}
        </section>

        <section class="mock-insight-card">
          <div class="mock-insight-header">
            <h4>🎯 ${escapeHtml(t('mockWeaknessTitle'))}</h4>
            ${
              allHistory.length > 0
                ? `<span class="muted-label" style="font-size:0.76rem;">${escapeHtml(t('mockHistoryCount', { n: allHistory.length }))}</span>`
                : ''
            }
          </div>
          ${weaknessRowsHtml}
        </section>
      </div>
    `;

    const resumeBtn = document.getElementById('mock-btn-resume');
    if (resumeBtn && draft) {
      resumeBtn.addEventListener('click', () => this.resumeExamFromDraft(draft));
    }

    const discardBtn = document.getElementById('mock-btn-discard');
    if (discardBtn) {
      discardBtn.addEventListener('click', () => {
        this.clearExamDraft();
        if (this.onToast) this.onToast(t('mockDraftDiscarded'));
        this.renderLobby();
      });
    }

    document.getElementById('mock-timer-toggle').addEventListener('change', (e) => {
      this.timerEnabled = e.target.checked;
    });

    document.getElementById('mock-btn-start').addEventListener('click', () => {
      this.startNewExam();
    });

    this.rootEl.querySelectorAll('[data-weak-chapter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chapterId = btn.dataset.weakChapter;
        const preferWrongMode = btn.dataset.weakWrong === '1';
        if (this.onJumpToChapter && chapterId) {
          this.onJumpToChapter({
            subjectId: this.subjectId,
            chapterId,
            preferWrongMode,
          });
        }
      });
    });
  }

  renderActiveExam() {
    const entry = this.questions[this.currentIndex];
    if (!entry) return;
    const q = entry.question;
    const total = this.questions.length;
    const isFlagged = this.flagged.has(this.currentIndex);
    const options = loc(q, 'options') || [];
    const promptText = loc(q, 'prompt') || '';
    const userAns = this.answers[this.currentIndex];

    const answerHtml =
      q.type === 'mcq'
        ? `
          <div class="quiz-options">
            ${options
              .map((opt, idx) => {
                const letter = String.fromCharCode(65 + idx);
                const selected = userAns === idx;
                return `
                  <button class="quiz-option-btn ${selected ? 'selected' : ''}" data-mock-opt="${idx}">
                    <span class="option-letter">${letter}</span>
                    <span>${sanitizeHtml(opt)}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        `
        : `
          <div class="numeric-input-row">
            <input
              id="mock-numeric-input"
              class="input-number"
              type="text"
              inputmode="decimal"
              placeholder="${t('numericPlaceholder')}"
              value="${String(userAns ?? '').replace(/"/g, '&quot;')}"
            />
            ${q.unit ? `<span class="numeric-unit">${sanitizeHtml(q.unit)}</span>` : ''}
          </div>
        `;

    this.rootEl.innerHTML = `
      <div class="mock-room-header">
        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          <span class="pill">${t('questionCounter', { cur: this.currentIndex + 1, total })}</span>
          ${q.section ? `<span class="tag">Section ${escapeHtml(q.section)}</span>` : ''}
          ${q.source ? `<span class="tag">${escapeHtml(q.source)}</span>` : ''}
        </div>

        <div class="mock-timer-box">
          <span class="timer-label">${this.timerEnabled ? t('mockTimeLeft') : t('mockUntimed')}</span>
          ${
            this.timerEnabled
              ? `<span id="mock-timer-clock" class="timer-clock ${this.secondsLeft <= 300 ? 'timer-danger' : ''}">${this.formatClock(this.secondsLeft)}</span>`
              : ''
          }
          <button id="mock-btn-submit" class="btn btn-primary" style="padding:7px 14px; font-size:0.82rem;">
            ${t('mockSubmitBtn')}
          </button>
        </div>
      </div>

      <div class="mock-room-layout">
        <article class="quiz-card">
          <div class="quiz-card-top">
            <span class="quiz-type-badge">${q.type === 'mcq' ? t('mcqLabel') : t('numericLabel')}</span>
            <button id="mock-btn-flag" class="btn btn-ghost ${isFlagged ? 'flagged-active' : ''}" style="padding:5px 10px; font-size:0.78rem;">
              ${isFlagged ? t('mockUnflagBtn') : t('mockFlagBtn')}
            </button>
          </div>

          <div class="quiz-prompt">${sanitizeHtml(promptText)}</div>

          ${
            q.image
              ? `<div class="quiz-figure-wrap"><img class="quiz-figure-img" src="${escapeHtml(q.image)}" alt="${escapeHtml(q.source || 'Exercise figure')}" loading="lazy" decoding="async" /></div>`
              : ''
          }

          ${answerHtml}

          <div class="quiz-actions-row">
            <button id="mock-btn-prev" class="btn btn-secondary" ${this.currentIndex === 0 ? 'disabled' : ''}>
              ${t('mockPrevBtn')}
            </button>
            <button id="mock-btn-next" class="btn btn-primary" ${this.currentIndex === total - 1 ? 'disabled' : ''}>
              ${t('mockNextBtn')}
            </button>
          </div>
        </article>

        <aside class="mock-nav-card">
          <h4 class="controls-heading">${t('mockQuestionGrid')}</h4>
          <div class="mock-q-grid">
            ${this.questions
              .map((_, i) => {
                const cls = [
                  'mock-q-btn',
                  i === this.currentIndex ? 'current' : '',
                  this.isAnswered(i) ? 'answered' : '',
                  this.flagged.has(i) ? 'flagged' : '',
                ]
                  .filter(Boolean)
                  .join(' ');
                return `<button class="${cls}" data-mock-jump="${i}">${i + 1}</button>`;
              })
              .join('')}
          </div>
          <div class="mock-grid-legend">
            <span><i class="legend-dot answered"></i> ${t('mockLegendAnswered')}</span>
            <span><i class="legend-dot flagged"></i> ${t('mockLegendFlagged')}</span>
            <span><i class="legend-dot empty"></i> ${t('mockLegendEmpty')}</span>
          </div>
        </aside>
      </div>
    `;

    // Bind events
    if (q.type === 'mcq') {
      this.rootEl.querySelectorAll('[data-mock-opt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.selectMcqOption(parseInt(btn.dataset.mockOpt, 10));
        });
      });
    } else {
      const inp = document.getElementById('mock-numeric-input');
      if (inp) {
        inp.addEventListener('input', (e) => {
          this.answers[this.currentIndex] = e.target.value;
          const navBtn = this.rootEl.querySelector(`[data-mock-jump="${this.currentIndex}"]`);
          if (navBtn) navBtn.classList.toggle('answered', this.isAnswered(this.currentIndex));
          this.saveExamDraft();
        });
      }
    }

    document.getElementById('mock-btn-flag').addEventListener('click', () => {
      this.toggleFlagCurrent();
    });

    document.getElementById('mock-btn-prev').addEventListener('click', () => {
      this.navigateExam(-1);
    });

    document.getElementById('mock-btn-next').addEventListener('click', () => {
      this.navigateExam(1);
    });

    this.rootEl.querySelectorAll('[data-mock-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.currentIndex = parseInt(btn.dataset.mockJump, 10);
        this.saveExamDraft();
        this.renderActiveExam();
        renderMath(this.rootEl);
      });
    });

    document.getElementById('mock-btn-submit').addEventListener('click', () => {
      this.submitExam(false);
    });
  }

  renderResult() {
    const r = this.lastResult;
    if (!r) return;

    this.rootEl.innerHTML = `
      <div class="mock-result-summary">
        <div class="mock-result-top">
          <span class="pill">${t('mockResultBadge')}</span>
          <span class="result-status-badge ${r.passed ? 'pass' : 'fail'}">
            ${r.passed ? t('mockPassed') : t('mockFailed')}
          </span>
        </div>

        <div class="mock-stats-grid" style="grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));">
          <div class="telemetry-card">
            <span class="telemetry-label">${t('mockScore100')}</span>
            <span class="telemetry-value" style="color:var(--accent)">${r.score100} / 100</span>
          </div>
          <div class="telemetry-card">
            <span class="telemetry-label">${t('mockScore10')}</span>
            <span class="telemetry-value" style="color:${r.passed ? 'var(--success)' : 'var(--danger)'}">${r.score10.toFixed(1)} / 10</span>
          </div>
          <div class="telemetry-card">
            <span class="telemetry-label">${t('mockCorrectCount')}</span>
            <span class="telemetry-value">${r.correct} ✓ / ${r.wrong} ✕</span>
          </div>
          <div class="telemetry-card">
            <span class="telemetry-label">${t('mockTimeUsed')}</span>
            <span class="telemetry-value">${this.formatClock(r.elapsedSeconds)}</span>
          </div>
        </div>

        ${
          r.wrong > 0
            ? `<p class="muted-label" style="color:var(--warning); margin:0;">⚠ ${t('mockMistakesSynced', { n: r.wrong })}</p>`
            : ''
        }

        <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center;">
          <button id="mock-btn-regen" class="btn btn-primary">${t('mockGenerateNewBtn')}</button>
          <button id="mock-btn-lobby" class="btn btn-secondary">${t('mockBackLobbyBtn')}</button>
        </div>
      </div>

      <h3 style="margin:24px 0 14px; font-size:1.1rem;">${t('mockReviewHeading')}</h3>
      <div class="mock-review-list">
        ${r.details
          .map(({ entry, userAns, isRight }, idx) => {
            const q = entry.question;
            const options = loc(q, 'options') || [];
            const promptText = loc(q, 'prompt') || '';
            const explanationText = loc(q, 'explanation') || '';
            const hints = loc(q, 'hints') || [];

            let yourAnsText = t('mockNotAnswered');
            let correctAnsText = '';
            if (q.type === 'mcq') {
              if (userAns !== undefined && userAns !== null && options[userAns] !== undefined) {
                yourAnsText = `${String.fromCharCode(65 + userAns)}. ${sanitizeHtml(options[userAns])}`;
              }
              correctAnsText = `${String.fromCharCode(65 + q.answer)}. ${sanitizeHtml(options[q.answer] || '')}`;
            } else {
              if (userAns !== undefined && String(userAns).trim() !== '') {
                yourAnsText = `${escapeHtml(userAns)}${q.unit ? ' ' + escapeHtml(q.unit) : ''}`;
              }
              correctAnsText = `${escapeHtml(q.answer)}${q.unit ? ' ' + escapeHtml(q.unit) : ''}`;
            }

            const isSaved = this.dataManager.isQuestionSaved(q.id);

            return `
              <article class="quiz-card review-item ${isRight ? 'review-pass' : 'review-fail'}">
                <div class="quiz-card-top">
                  <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                    <span class="quiz-type-badge">Q${idx + 1} · ${isRight ? '✓' : '✕'}</span>
                    ${q.source ? `<span class="tag">${escapeHtml(q.source)}</span>` : ''}
                  </div>
                  <button
                    type="button"
                    class="bookmark-btn ${isSaved ? 'saved' : ''}"
                    data-mock-bookmark="${idx}"
                    aria-pressed="${isSaved}"
                  >
                    <span class="bookmark-star" aria-hidden="true">${isSaved ? '★' : '☆'}</span>
                    <span class="bookmark-label">${isSaved ? t('bookmarkSaved') : t('bookmarkSave')}</span>
                  </button>
                </div>
                <div class="quiz-prompt">${sanitizeHtml(promptText)}</div>
                ${
                  q.image
                    ? `<div class="quiz-figure-wrap"><img class="quiz-figure-img" src="${escapeHtml(q.image)}" alt="${escapeHtml(q.source || 'Exercise figure')}" loading="lazy" decoding="async" /></div>`
                    : ''
                }
                <div class="review-answers">
                  <div><strong>${t('mockYourAnswer')}</strong> <span class="${isRight ? 'text-success' : 'text-danger'}">${yourAnsText}</span></div>
                  ${!isRight ? `<div><strong>${t('mockCorrectAnswer')}</strong> <span class="text-success">${correctAnsText}</span></div>` : ''}
                </div>
                <div class="feedback-banner ${isRight ? 'correct' : 'wrong'}">
                  <div>${sanitizeHtml(explanationText)}</div>
                  ${
                    hints.length > 0
                      ? `<div style="margin-top:8px; font-size:0.84rem; opacity:0.92;">${hints.map((h, hi) => `<div><strong>${t('stepLabel', { n: hi + 1 })}</strong> ${sanitizeHtml(h)}</div>`).join('')}</div>`
                      : ''
                  }
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    `;

    document.getElementById('mock-btn-regen').addEventListener('click', () => {
      this.startNewExam();
    });

    document.getElementById('mock-btn-lobby').addEventListener('click', () => {
      this.phase = 'lobby';
      this.render();
    });

    this.rootEl.querySelectorAll('[data-mock-bookmark]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.mockBookmark, 10);
        const detail = r.details[idx];
        if (!detail) return;
        const saved = this.dataManager.toggleSavedQuestion(
          detail.entry.subjectId,
          detail.entry.chapterId,
          detail.entry.question.id
        );
        btn.classList.toggle('saved', saved);
        btn.setAttribute('aria-pressed', String(saved));
        const starEl = btn.querySelector('.bookmark-star');
        const labelEl = btn.querySelector('.bookmark-label');
        if (starEl) starEl.textContent = saved ? '★' : '☆';
        if (labelEl) labelEl.textContent = saved ? t('bookmarkSaved') : t('bookmarkSave');
        if (this.onProgressChanged) this.onProgressChanged();
        if (this.onToast) {
          this.onToast(saved ? t('toastQuestionSaved') : t('toastQuestionUnsaved'));
        }
      });
    });
  }

  /* ==================== KEYBOARD SHORTCUT & SURGICAL DOM HELPERS ==================== */

  isExamActive() {
    return this.phase === 'active' && Array.isArray(this.questions) && this.questions.length > 0;
  }

  syncActiveOptionDom() {
    if (!this.rootEl) return;
    const selected = this.answers[this.currentIndex];
    this.rootEl.querySelectorAll('[data-mock-opt]').forEach((btn) => {
      const optIdx = parseInt(btn.dataset.mockOpt, 10);
      btn.classList.toggle('selected', optIdx === selected);
    });
    const navBtn = this.rootEl.querySelector(`[data-mock-jump="${this.currentIndex}"]`);
    if (navBtn) {
      navBtn.classList.toggle('answered', this.isAnswered(this.currentIndex));
    }
  }

  syncActiveFlagDom() {
    if (!this.rootEl) return;
    const isFlagged = this.flagged.has(this.currentIndex);
    const flagBtn = document.getElementById('mock-btn-flag');
    if (flagBtn) {
      flagBtn.classList.toggle('flagged-active', isFlagged);
      flagBtn.textContent = isFlagged ? t('mockUnflagBtn') : t('mockFlagBtn');
    }
    const navBtn = this.rootEl.querySelector(`[data-mock-jump="${this.currentIndex}"]`);
    if (navBtn) {
      navBtn.classList.toggle('flagged', isFlagged);
    }
  }

  selectMcqOption(idx) {
    if (!this.isExamActive()) return false;
    const entry = this.questions[this.currentIndex];
    const q = entry?.question;
    if (!q || q.type !== 'mcq' || !Array.isArray(q.options)) return false;
    if (idx < 0 || idx >= q.options.length) return false;
    this.answers[this.currentIndex] = idx;
    this.saveExamDraft();
    this.syncActiveOptionDom();
    return true;
  }

  navigateExam(delta) {
    if (!this.isExamActive()) return false;
    const nextIdx = this.currentIndex + delta;
    if (nextIdx < 0 || nextIdx >= this.questions.length) return false;
    this.currentIndex = nextIdx;
    this.saveExamDraft();
    this.renderActiveExam();
    renderMath(this.rootEl);
    return true;
  }

  toggleFlagCurrent() {
    if (!this.isExamActive()) return false;
    if (this.flagged.has(this.currentIndex)) this.flagged.delete(this.currentIndex);
    else this.flagged.add(this.currentIndex);
    this.saveExamDraft();
    this.syncActiveFlagDom();
    return true;
  }
}
