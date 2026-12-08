/**
 * js/quiz.js
 * ---------------------------------------------------------------------------
 * Interactive Practice Quiz Engine for VGU STEM Studio.
 * Supports:
 *  - Multiple-choice (MCQ) and Numeric-input questions
 *  - Automatic KaTeX re-rendering on every question & progressive hint step
 *  - "Show Step-by-Step Hint" progressive revelation
 *  - "Review Wrong Answers" mode backed by DataManager + localStorage
 */

import { renderMath, t, loc } from './dataManager.js';

export class QuizEngine {
  constructor({ stageEl, progressMetaEl, btnModeChapter, btnModeWrong, eenBarEl, dataManager, onProgressChanged }) {
    this.stageEl = stageEl;
    this.progressMetaEl = progressMetaEl;
    this.btnModeChapter = btnModeChapter;
    this.btnModeWrong = btnModeWrong;
    this.eenBarEl = eenBarEl;
    this.dataManager = dataManager;
    this.onProgressChanged = onProgressChanged;

    this.mode = 'chapter'; // 'chapter' | 'wrong'
    this.subjectId = null;
    this.chapter = null;

    // English for Engineering 4-section exam state
    this.eenSectionFilter = 'ALL'; // 'ALL' | 'A1' | 'A2' | 'A3' | 'A4'
    this.eenScope = 'session'; // 'session' | 'full_exam'
    this.examSecondsLeft = 90 * 60;
    this.examTimerRunning = false;
    this.examTimerInterval = null;

    this.queue = [];
    this.currentIndex = 0;
    this.sessionCorrect = 0;
    this.sessionAnswered = 0;

    // Per-question interaction state
    this.selectedOption = null;
    this.numericDraft = '';
    this.revealedHints = 0;
    this.submitted = false;
    this.lastResultCorrect = false;

    this.bindModeButtons();
  }

  bindModeButtons() {
    this.btnModeChapter.addEventListener('click', () => this.setMode('chapter'));
    this.btnModeWrong.addEventListener('click', () => this.setMode('wrong'));
  }

  loadChapter(subjectId, chapter) {
    this.subjectId = subjectId;
    this.chapter = chapter;
    this.btnModeChapter.textContent =
      subjectId === 'english_eng' ? t('examPracticeBtn') : t('chapterPractice');
    if (this.mode === 'chapter') {
      this.resetQueue();
    }
    this.renderEenExamBar();
  }

  /**
   * Re-render UI text & KaTeX after EN <-> VI switch without losing quiz progress:
   * preserves currentIndex, mode, score, selectedOption, numericDraft,
   * revealedHints, submitted status, EEN section filter, and 90-min timer.
   */
  refreshLanguage() {
    this.btnModeChapter.textContent =
      this.subjectId === 'english_eng' ? t('examPracticeBtn') : t('chapterPractice');
    this.renderEenExamBar();
    this.render();
  }

  setMode(mode) {
    this.mode = mode;
    this.btnModeChapter.classList.toggle('active', mode === 'chapter');
    this.btnModeWrong.classList.toggle('active', mode === 'wrong');
    this.resetQueue();
    this.renderEenExamBar();
    this.render();
  }

  resetQueue() {
    this.currentIndex = 0;
    this.sessionCorrect = 0;
    this.sessionAnswered = 0;
    this.resetQuestionState();

    if (this.mode === 'chapter') {
      if (this.subjectId === 'english_eng') {
        const subject = this.dataManager.getSubject('english_eng');
        const targetChapters =
          this.eenScope === 'full_exam' && subject
            ? subject.chapters
            : this.chapter
            ? [this.chapter]
            : [];

        const collected = [];
        for (const ch of targetChapters) {
          for (const q of this.dataManager.getChapterQuestions(ch)) {
            if (this.eenSectionFilter === 'ALL' || q.section === this.eenSectionFilter) {
              collected.push({
                subjectId: 'english_eng',
                chapterId: ch.id,
                chapterTitle: ch.title,
                question: q,
              });
            }
          }
        }
        this.queue = collected;
      } else {
        const qs = this.dataManager.getChapterQuestions(this.chapter);
        this.queue = qs.map((q) => ({
          subjectId: this.subjectId,
          chapterId: this.chapter.id,
          chapterTitle: this.chapter.title,
          question: q,
        }));
      }
    } else {
      this.queue = this.dataManager.getWrongQuestionEntries();
    }
  }

  /* ==================== EEN 4-SECTION EXAM BAR & 90-MIN TIMER ==================== */

  formatExamTime(totalSeconds) {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  toggleExamTimer() {
    if (this.examTimerRunning) {
      clearInterval(this.examTimerInterval);
      this.examTimerInterval = null;
      this.examTimerRunning = false;
    } else {
      this.examTimerRunning = true;
      this.examTimerInterval = setInterval(() => {
        if (this.examSecondsLeft > 0) {
          this.examSecondsLeft -= 1;
          const display = document.getElementById('een-timer-display');
          if (display) display.textContent = this.formatExamTime(this.examSecondsLeft);
        } else {
          this.toggleExamTimer();
        }
      }, 1000);
    }
    this.renderEenExamBar();
  }

  resetExamTimer() {
    if (this.examTimerRunning) this.toggleExamTimer();
    this.examSecondsLeft = 90 * 60;
    this.renderEenExamBar();
  }

  renderEenExamBar() {
    if (!this.eenBarEl) return;
    const visible = this.subjectId === 'english_eng' && this.mode === 'chapter';
    this.eenBarEl.hidden = !visible;
    if (!visible) return;

    const sections = [
      { id: 'ALL', label: t('eenAllSec') },
      { id: 'A1', label: t('eenA1') },
      { id: 'A2', label: t('eenA2') },
      { id: 'A3', label: t('eenA3') },
      { id: 'A4', label: t('eenA4') },
    ];

    this.eenBarEl.innerHTML = `
      <div class="een-exam-bar-left">
        <div class="een-section-pills">
          ${sections
            .map(
              (s) => `
                <button class="een-sec-pill ${this.eenSectionFilter === s.id ? 'active' : ''}" data-een-sec="${s.id}">
                  ${s.label}
                </button>
              `
            )
            .join('')}
        </div>
        <select id="een-exam-scope" class="input-select" style="width:auto; padding:6px 10px; font-size:0.8rem;">
          <option value="session" ${this.eenScope === 'session' ? 'selected' : ''}>${t('eenScopeSession')}</option>
          <option value="full_exam" ${this.eenScope === 'full_exam' ? 'selected' : ''}>${t('eenScopeFull')}</option>
        </select>
      </div>

      <div class="een-exam-timer">
        <span class="timer-label">${t('eenTimerLabel')}</span>
        <span id="een-timer-display" class="timer-clock">${this.formatExamTime(this.examSecondsLeft)}</span>
        <button id="een-timer-toggle" class="btn btn-secondary" style="padding:5px 10px; font-size:0.78rem;">
          ${this.examTimerRunning ? t('pauseBtn') : t('startBtn')}
        </button>
        <button id="een-timer-reset" class="btn btn-ghost" style="padding:5px 9px; font-size:0.78rem;">
          ${t('resetBtn')}
        </button>
      </div>
    `;

    this.eenBarEl.querySelectorAll('[data-een-sec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.eenSectionFilter = btn.dataset.eenSec;
        this.resetQueue();
        this.renderEenExamBar();
        this.render();
      });
    });

    document.getElementById('een-exam-scope').addEventListener('change', (e) => {
      this.eenScope = e.target.value;
      this.resetQueue();
      this.render();
    });

    document.getElementById('een-timer-toggle').addEventListener('click', () => this.toggleExamTimer());
    document.getElementById('een-timer-reset').addEventListener('click', () => this.resetExamTimer());
  }

  resetQuestionState() {
    this.selectedOption = null;
    this.numericDraft = '';
    this.revealedHints = 0;
    this.submitted = false;
    this.lastResultCorrect = false;
  }

  render() {
    if (this.mode === 'wrong' && this.queue.length === 0) {
      // Refresh in case new mistakes were logged
      this.queue = this.dataManager.getWrongQuestionEntries();
    }

    if (this.queue.length === 0) {
      this.progressMetaEl.textContent = '';
      this.stageEl.innerHTML =
        this.mode === 'wrong'
          ? `
            <div class="empty-state">
              <h3>${t('noWrongTitle')}</h3>
              <p>${t('noWrongDesc')}</p>
              <button id="btn-back-chapter-quiz" class="btn btn-primary" style="margin-top:12px">
                ${t('goToChapterQuiz')}
              </button>
            </div>
          `
          : `
            <div class="empty-state">
              <h3>${t('noQuestionsTitle')}</h3>
              <p>${t('noQuestionsDesc')}</p>
            </div>
          `;

      const backBtn = document.getElementById('btn-back-chapter-quiz');
      if (backBtn) backBtn.addEventListener('click', () => this.setMode('chapter'));
      return;
    }

    // End of session summary
    if (this.currentIndex >= this.queue.length) {
      this.renderSummary();
      return;
    }

    const item = this.queue[this.currentIndex];
    const q = item.question;
    const total = this.queue.length;
    this.progressMetaEl.textContent = t('questionCounter', { cur: this.currentIndex + 1, total });

    const hints = loc(q, 'hints') || [];
    const options = loc(q, 'options') || [];
    const promptText = loc(q, 'prompt') || '';
    const explanationText = loc(q, 'explanation') || '';
    const hasMoreHints = this.revealedHints < hints.length;

    const hintsHtml =
      this.revealedHints > 0
        ? `
          <div class="hints-box">
            ${hints
              .slice(0, this.revealedHints)
              .map(
                (h, i) => `
                  <div class="hint-step">
                    <strong>${t('stepLabel', { n: i + 1 })}</strong> ${h}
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
                  <button class="${cls}" data-opt-idx="${idx}" ${this.submitted ? 'disabled' : ''}>
                    <span class="option-letter">${letter}</span>
                    <span>${opt}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        `
        : `
          <div class="numeric-input-row">
            <input
              id="quiz-numeric-input"
              class="input-number"
              type="text"
              inputmode="decimal"
              placeholder="${t('numericPlaceholder')}"
              value="${this.escapeAttr(this.numericDraft)}"
              ${this.submitted ? 'disabled' : ''}
            />
            ${q.unit ? `<span class="numeric-unit">${q.unit}</span>` : ''}
          </div>
        `;

    const feedbackHtml = this.submitted
      ? `
        <div class="feedback-banner ${this.lastResultCorrect ? 'correct' : 'wrong'}">
          <strong>${this.lastResultCorrect ? t('correctBanner') : t('wrongBanner')}</strong>
          ${
            !this.lastResultCorrect && q.type === 'numeric'
              ? ` ${t('expectedLabel')} <code>${q.answer}${q.unit ? ' ' + q.unit : ''}</code>.`
              : ''
          }
          <div style="margin-top:6px">${explanationText}</div>
        </div>
      `
      : '';

    const chObj = this.dataManager.getChapter(item.subjectId, item.chapterId);
    const chLabel = chObj ? loc(chObj, 'title') : item.chapterTitle || '';
    const subjObj = this.dataManager.getSubject(item.subjectId);
    const subjLabel = subjObj ? loc(subjObj, 'name') : item.subjectName || '';

    this.stageEl.innerHTML = `
      <article class="quiz-card">
        <div class="quiz-card-top">
          <span class="quiz-type-badge">${q.section ? t('sectionPrefix', { sec: q.section }) : ''}${q.type === 'mcq' ? t('mcqLabel') : t('numericLabel')}</span>
          ${
            this.mode === 'wrong' || (this.subjectId === 'english_eng' && this.eenScope === 'full_exam')
              ? `<span class="muted-label">${this.escapeHtml(subjLabel)} · ${this.escapeHtml(chLabel)}</span>`
              : `<span class="muted-label">${t('scoreLabel', { c: this.sessionCorrect, a: this.sessionAnswered })}</span>`
          }
        </div>

        <div class="quiz-prompt">${promptText}</div>

        ${answerInputHtml}
        ${hintsHtml}
        ${feedbackHtml}

        <div class="quiz-actions-row">
          <div>
            ${
              hints.length > 0
                ? `
                  <button id="btn-show-hint" class="btn btn-ghost" ${!hasMoreHints ? 'disabled' : ''}>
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

          <div style="display:flex; gap:10px;">
            ${
              !this.submitted
                ? `<button id="btn-submit-answer" class="btn btn-primary">${t('checkAnswer')}</button>`
                : `<button id="btn-next-question" class="btn btn-primary">
                     ${this.currentIndex + 1 < total ? t('nextQuestion') : t('viewSummary')}
                   </button>`
            }
          </div>
        </div>
      </article>
    `;

    this.bindQuestionEvents(item);
    // Crucial: Re-render KaTeX formulas in prompts, options, hints, and explanations
    renderMath(this.stageEl);
  }

  bindQuestionEvents(item) {
    const q = item.question;

    if (q.type === 'mcq') {
      this.stageEl.querySelectorAll('[data-opt-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (this.submitted) return;
          this.selectedOption = parseInt(btn.dataset.optIdx, 10);
          this.render();
        });
      });
    } else {
      const numInput = document.getElementById('quiz-numeric-input');
      if (numInput) {
        numInput.addEventListener('input', (e) => {
          this.numericDraft = e.target.value;
        });
        numInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && !this.submitted) {
            this.submitAnswer(item);
          }
        });
        if (!this.submitted) numInput.focus();
      }
    }

    const hintBtn = document.getElementById('btn-show-hint');
    if (hintBtn) {
      hintBtn.addEventListener('click', () => {
        if (this.revealedHints < (q.hints || []).length) {
          this.revealedHints += 1;
          this.render();
        }
      });
    }

    const submitBtn = document.getElementById('btn-submit-answer');
    if (submitBtn) {
      submitBtn.addEventListener('click', () => this.submitAnswer(item));
    }

    const nextBtn = document.getElementById('btn-next-question');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        this.currentIndex += 1;
        this.resetQuestionState();
        this.render();
      });
    }
  }

  submitAnswer(item) {
    const q = item.question;
    let isCorrect = false;

    if (q.type === 'mcq') {
      if (this.selectedOption === null) return;
      isCorrect = this.selectedOption === q.answer;
    } else {
      const normalized = this.numericDraft.trim().replace(',', '.');
      if (!normalized) return;
      const val = parseFloat(normalized);
      if (Number.isNaN(val)) return;
      const tol = typeof q.tolerance === 'number' ? q.tolerance : 0.05;
      isCorrect = Math.abs(val - q.answer) <= tol;
    }

    this.submitted = true;
    this.lastResultCorrect = isCorrect;
    this.sessionAnswered += 1;
    if (isCorrect) this.sessionCorrect += 1;

    this.dataManager.recordQuestionResult(item.subjectId, item.chapterId, q.id, isCorrect);
    if (this.onProgressChanged) this.onProgressChanged();

    this.render();
  }

  renderSummary() {
    const total = this.queue.length;
    const pct = total > 0 ? Math.round((this.sessionCorrect / total) * 100) : 0;
    const wrongCount = this.dataManager.getWrongQuestionEntries().length;

    this.progressMetaEl.textContent = t('sessionComplete');
    this.stageEl.innerHTML = `
      <div class="quiz-card" style="text-align:center; align-items:center; padding:36px 24px;">
        <span class="pill">${this.mode === 'wrong' ? t('mistakeReviewComplete') : t('chapterPracticeComplete')}</span>
        <h3 style="margin:6px 0 0; font-size:1.5rem;">${t('scoreLabel', { c: this.sessionCorrect, a: total })} (${pct}%)</h3>
        <p class="muted-label" style="max-width:480px">
          ${pct === 100 ? t('summaryPerfect') : t('summaryMissed')}
        </p>
        <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center; margin-top:8px;">
          <button id="btn-retry-quiz" class="btn btn-primary">${t('practiceAgain')}</button>
          ${
            wrongCount > 0 && this.mode === 'chapter'
              ? `<button id="btn-go-review-wrong" class="btn btn-secondary">${t('reviewWrongCount', { n: wrongCount })}</button>`
              : ''
          }
        </div>
      </div>
    `;

    document.getElementById('btn-retry-quiz').addEventListener('click', () => {
      this.resetQueue();
      this.render();
    });

    const reviewBtn = document.getElementById('btn-go-review-wrong');
    if (reviewBtn) {
      reviewBtn.addEventListener('click', () => this.setMode('wrong'));
    }
  }

  escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  escapeAttr(str) {
    return String(str).replace(/"/g, '&quot;');
  }
}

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
   TAB 4: RANDOM EXERCISES ENGINE (FISHER-YATES + SUMMER 2026 CALCULUS POOL)
   ============================================================================ */

export class RandomPracticeEngine {
  constructor({ controlsEl, stageEl, progressMetaEl, dataManager, onProgressChanged }) {
    this.controlsEl = controlsEl;
    this.stageEl = stageEl;
    this.progressMetaEl = progressMetaEl;
    this.dataManager = dataManager;
    this.onProgressChanged = onProgressChanged;

    this.subjectId = null;
    this.chapterId = null;
    this.scope = 'chapter'; // 'chapter' | 'all'
    this.setSize = '10'; // '5' | '10' | '15' | 'all'

    this.queue = [];
    this.currentIndex = 0;
    this.sessionCorrect = 0;
    this.sessionAnswered = 0;

    this.selectedOption = null;
    this.numericDraft = '';
    this.revealedHints = 0;
    this.submitted = false;
    this.lastResultCorrect = false;
  }

  setContext(subjectId, chapterId, { reshuffle = true } = {}) {
    const changed = this.subjectId !== subjectId || this.chapterId !== chapterId;
    this.subjectId = subjectId;
    this.chapterId = chapterId;
    if (reshuffle || changed || this.queue.length === 0) {
      this.generateNewSet();
    } else {
      this.render();
    }
  }

  refreshLanguage() {
    this.render();
  }

  generateNewSet() {
    const rawPool = this.dataManager.getRandomExercisePool(
      this.subjectId,
      this.chapterId,
      this.scope
    );
    const shuffled = fisherYatesShuffle(rawPool);
    const limit = this.setSize === 'all' ? shuffled.length : parseInt(this.setSize, 10) || 10;

    this.queue = shuffled.slice(0, limit).map((entry) => ({
      ...entry,
      question: shuffleQuestionOptions(entry.question),
    }));

    this.currentIndex = 0;
    this.sessionCorrect = 0;
    this.sessionAnswered = 0;
    this.resetQuestionState();
    this.render();
  }

  resetQuestionState() {
    this.selectedOption = null;
    this.numericDraft = '';
    this.revealedHints = 0;
    this.submitted = false;
    this.lastResultCorrect = false;
  }

  renderControls() {
    if (!this.controlsEl) return;
    this.controlsEl.innerHTML = `
      <div class="rnd-controls-left">
        <label class="rnd-control-item">
          <span class="muted-label">${t('rndScopeLabel')}:</span>
          <select id="rnd-scope-select" class="input-select" style="width:auto; padding:6px 10px; font-size:0.82rem;">
            <option value="chapter" ${this.scope === 'chapter' ? 'selected' : ''}>${t('rndScopeChapter')}</option>
            <option value="all" ${this.scope === 'all' ? 'selected' : ''}>${t('rndScopeAll')}</option>
          </select>
        </label>

        <label class="rnd-control-item">
          <span class="muted-label">${t('rndCountLabel')}:</span>
          <select id="rnd-count-select" class="input-select" style="width:auto; padding:6px 10px; font-size:0.82rem;">
            <option value="5" ${this.setSize === '5' ? 'selected' : ''}>${t('rndCountN', { n: 5 })}</option>
            <option value="10" ${this.setSize === '10' ? 'selected' : ''}>${t('rndCountN', { n: 10 })}</option>
            <option value="15" ${this.setSize === '15' ? 'selected' : ''}>${t('rndCountN', { n: 15 })}</option>
            <option value="all" ${this.setSize === 'all' ? 'selected' : ''}>${t('rndCountAll')}</option>
          </select>
        </label>
      </div>

      <div class="rnd-controls-right">
        <button id="rnd-btn-shuffle" class="btn btn-primary" style="padding:7px 14px; font-size:0.82rem;">
          ${t('rndShuffleBtn')}
        </button>
      </div>
    `;

    document.getElementById('rnd-scope-select').addEventListener('change', (e) => {
      this.scope = e.target.value;
      this.generateNewSet();
    });

    document.getElementById('rnd-count-select').addEventListener('change', (e) => {
      this.setSize = e.target.value;
      this.generateNewSet();
    });

    document.getElementById('rnd-btn-shuffle').addEventListener('click', () => {
      this.generateNewSet();
    });
  }

  render() {
    this.renderControls();

    if (this.queue.length === 0) {
      this.progressMetaEl.textContent = '';
      this.stageEl.innerHTML = `
        <div class="empty-state">
          <h3>${t('rndEmptyTitle')}</h3>
          <p>${t('rndEmptyDesc')}</p>
        </div>
      `;
      return;
    }

    if (this.currentIndex >= this.queue.length) {
      this.renderSummary();
      return;
    }

    const item = this.queue[this.currentIndex];
    const q = item.question;
    const total = this.queue.length;
    this.progressMetaEl.textContent = t('questionCounter', { cur: this.currentIndex + 1, total });

    const hints = loc(q, 'hints') || [];
    const options = loc(q, 'options') || [];
    const promptText = loc(q, 'prompt') || '';
    const explanationText = loc(q, 'explanation') || '';
    const hasMoreHints = this.revealedHints < hints.length;

    const chObj = this.dataManager.getChapter(item.subjectId, item.chapterId);
    const chLabel = chObj ? loc(chObj, 'title') : item.chapterTitle || '';

    const hintsHtml =
      this.revealedHints > 0
        ? `
          <div class="hints-box">
            ${hints
              .slice(0, this.revealedHints)
              .map(
                (h, i) => `
                  <div class="hint-step">
                    <strong>${t('stepLabel', { n: i + 1 })}</strong> ${h}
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
                    <span>${opt}</span>
                  </button>
                `;
              })
              .join('')}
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
            ${q.unit ? `<span class="numeric-unit">${q.unit}</span>` : ''}
          </div>
        `;

    const feedbackHtml = this.submitted
      ? `
        <div class="feedback-banner ${this.lastResultCorrect ? 'correct' : 'wrong'}">
          <strong>${this.lastResultCorrect ? t('correctBanner') : t('wrongBanner')}</strong>
          ${
            !this.lastResultCorrect && q.type === 'numeric'
              ? ` ${t('expectedLabel')} <code>${q.answer}${q.unit ? ' ' + q.unit : ''}</code>.`
              : ''
          }
          <div style="margin-top:6px">${explanationText}</div>
        </div>
      `
      : '';

    this.stageEl.innerHTML = `
      <article class="quiz-card">
        <div class="quiz-card-top">
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <span class="quiz-type-badge">${q.section ? t('sectionPrefix', { sec: q.section }) : ''}${q.type === 'mcq' ? t('mcqLabel') : t('numericLabel')}</span>
            ${q.source ? `<span class="tag">${q.source}</span>` : ''}
            ${this.scope === 'all' && chLabel ? `<span class="pill" style="font-size:0.7rem">${chLabel}</span>` : ''}
          </div>
          <span class="muted-label">${t('scoreLabel', { c: this.sessionCorrect, a: this.sessionAnswered })}</span>
        </div>

        <div class="quiz-prompt">${promptText}</div>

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

          <div style="display:flex; gap:10px;">
            ${
              !this.submitted
                ? `<button id="rnd-btn-submit" class="btn btn-primary">${t('checkAnswer')}</button>`
                : `<button id="rnd-btn-next" class="btn btn-primary">
                     ${this.currentIndex + 1 < total ? t('nextQuestion') : t('viewSummary')}
                   </button>`
            }
          </div>
        </div>
      </article>
    `;

    this.bindQuestionEvents(item);
    renderMath(this.stageEl);
  }

  bindQuestionEvents(item) {
    const q = item.question;

    if (q.type === 'mcq') {
      this.stageEl.querySelectorAll('[data-rnd-opt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (this.submitted) return;
          this.selectedOption = parseInt(btn.dataset.rndOpt, 10);
          this.render();
        });
      });
    } else {
      const inp = document.getElementById('rnd-numeric-input');
      if (inp) {
        inp.addEventListener('input', (e) => {
          this.numericDraft = e.target.value;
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
          this.render();
        }
      });
    }

    const submitBtn = document.getElementById('rnd-btn-submit');
    if (submitBtn) {
      submitBtn.addEventListener('click', () => this.submitAnswer(item));
    }

    const nextBtn = document.getElementById('rnd-btn-next');
    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        this.currentIndex += 1;
        this.resetQuestionState();
        this.render();
      });
    }
  }

  submitAnswer(item) {
    const q = item.question;
    let isCorrect = false;

    if (q.type === 'mcq') {
      if (this.selectedOption === null) return;
      isCorrect = this.selectedOption === q.answer;
    } else {
      const norm = this.numericDraft.trim().replace(',', '.');
      if (!norm) return;
      const val = parseFloat(norm);
      if (Number.isNaN(val)) return;
      const tol = typeof q.tolerance === 'number' ? q.tolerance : 0.05;
      isCorrect = Math.abs(val - q.answer) <= tol;
    }

    this.submitted = true;
    this.lastResultCorrect = isCorrect;
    this.sessionAnswered += 1;
    if (isCorrect) this.sessionCorrect += 1;

    this.dataManager.recordQuestionResult(item.subjectId, item.chapterId, q.id, isCorrect);
    if (this.onProgressChanged) this.onProgressChanged();
    this.render();
  }

  renderSummary() {
    const total = this.queue.length;
    const pct = total > 0 ? Math.round((this.sessionCorrect / total) * 100) : 0;

    this.progressMetaEl.textContent = t('sessionComplete');
    this.stageEl.innerHTML = `
      <div class="quiz-card" style="text-align:center; align-items:center; padding:36px 24px;">
        <span class="pill">${t('rndCompleteTitle')}</span>
        <h3 style="margin:6px 0 0; font-size:1.5rem;">${t('scoreLabel', { c: this.sessionCorrect, a: total })} (${pct}%)</h3>
        <p class="muted-label" style="max-width:480px">
          ${pct === 100 ? t('summaryPerfect') : t('summaryMissed')}
        </p>
        <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center; margin-top:8px;">
          <button id="rnd-btn-new-set" class="btn btn-primary">${t('rndNewSetBtn')}</button>
        </div>
      </div>
    `;

    document.getElementById('rnd-btn-new-set').addEventListener('click', () => {
      this.generateNewSet();
    });
  }
}

/* ============================================================================
   TAB 5: MOCK EXAM ENGINE (ALL 4 SUBJECTS — LOBBY / EXAM ROOM / RESULT)
   ============================================================================ */

export class MockExamEngine {
  constructor({ rootEl, dataManager, onProgressChanged, onToast }) {
    this.rootEl = rootEl;
    this.dataManager = dataManager;
    this.onProgressChanged = onProgressChanged;
    this.onToast = onToast;

    this.subjectId = 'physics';
    this.phase = 'lobby'; // 'lobby' | 'active' | 'result'
    this.timerEnabled = true;

    this.questions = []; // Array of { subjectId, chapterId, question (shuffled options) }
    this.currentIndex = 0;
    this.answers = {}; // { [idx]: number (mcq) | string (numeric) }
    this.flagged = new Set();

    this.durationSeconds = 120 * 60;
    this.secondsLeft = 120 * 60;
    this.elapsedSeconds = 0;
    this.timerInterval = null;
    this.lastResult = null;
  }

  getExamConfig(subjectId) {
    if (subjectId === 'calculus') return { count: 11, minutes: 120 };
    if (subjectId === 'english_eng') return { count: 12, minutes: 90 };
    return { count: 12, minutes: 120 };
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

  startNewExam() {
    this.stopTimer();
    const cfg = this.getExamConfig(this.subjectId);
    const pool = this.dataManager.getMockExamPool(this.subjectId);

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
    } else if (this.subjectId === 'english_eng') {
      // Balanced across A1, A2, A3, A4
      const buckets = { A1: [], A2: [], A3: [], A4: [] };
      for (const entry of pool) {
        const sec = entry.question.section;
        if (buckets[sec]) buckets[sec].push(entry);
      }
      const perSec = Math.floor(cfg.count / 4); // 3 each for 12 questions
      const usedIds = new Set();
      for (const sec of ['A1', 'A2', 'A3', 'A4']) {
        const picks = fisherYatesShuffle(buckets[sec]).slice(0, perSec);
        for (const p of picks) {
          selected.push(p);
          usedIds.add(p.question.id);
        }
      }
      if (selected.length < cfg.count) {
        const rest = fisherYatesShuffle(pool.filter((e) => !usedIds.has(e.question.id)));
        selected.push(...rest.slice(0, cfg.count - selected.length));
      }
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
        } else {
          this.submitExam(true);
        }
      }, 1000);
    } else {
      this.timerInterval = setInterval(() => {
        this.elapsedSeconds += 1;
      }, 1000);
    }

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
        const parsed = parseFloat(userAns.trim().replace(',', '.'));
        const tol = typeof q.tolerance === 'number' ? q.tolerance : 0.05;
        isRight = !Number.isNaN(parsed) && Math.abs(parsed - q.answer) <= tol;
      }

      if (isRight) {
        correct += 1;
      } else {
        wrongCount += 1;
      }

      // Sync to Review Mistakes / Progress bank
      this.dataManager.recordQuestionResult(entry.subjectId, entry.chapterId, q.id, isRight);

      return { entry, userAns, isRight };
    });

    if (this.onProgressChanged) this.onProgressChanged();

    const total = this.questions.length || 1;
    const score100 = Math.round((correct / total) * 1000) / 10;
    const score10 = Math.round((correct / total) * 100) / 10;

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

    this.rootEl.innerHTML = `
      <div class="mock-lobby-card">
        <span class="pill">${t('mockLobbyBadge')}</span>
        <h3 class="mock-lobby-title">${subject ? loc(subject, 'name') : ''} <span class="mono-stat">(${subject?.code || ''})</span></h3>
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
    `;

    document.getElementById('mock-timer-toggle').addEventListener('change', (e) => {
      this.timerEnabled = e.target.checked;
    });

    document.getElementById('mock-btn-start').addEventListener('click', () => {
      this.startNewExam();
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
                    <span>${opt}</span>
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
            ${q.unit ? `<span class="numeric-unit">${q.unit}</span>` : ''}
          </div>
        `;

    this.rootEl.innerHTML = `
      <div class="mock-room-header">
        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          <span class="pill">${t('questionCounter', { cur: this.currentIndex + 1, total })}</span>
          ${q.section ? `<span class="tag">Section ${q.section}</span>` : ''}
          ${q.source ? `<span class="tag">${q.source}</span>` : ''}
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

          <div class="quiz-prompt">${promptText}</div>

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
          this.answers[this.currentIndex] = parseInt(btn.dataset.mockOpt, 10);
          this.renderActiveExam();
          renderMath(this.rootEl);
        });
      });
    } else {
      const inp = document.getElementById('mock-numeric-input');
      if (inp) {
        inp.addEventListener('input', (e) => {
          this.answers[this.currentIndex] = e.target.value;
          const navBtn = this.rootEl.querySelector(`[data-mock-jump="${this.currentIndex}"]`);
          if (navBtn) navBtn.classList.toggle('answered', this.isAnswered(this.currentIndex));
        });
      }
    }

    document.getElementById('mock-btn-flag').addEventListener('click', () => {
      if (this.flagged.has(this.currentIndex)) this.flagged.delete(this.currentIndex);
      else this.flagged.add(this.currentIndex);
      this.renderActiveExam();
      renderMath(this.rootEl);
    });

    document.getElementById('mock-btn-prev').addEventListener('click', () => {
      if (this.currentIndex > 0) {
        this.currentIndex -= 1;
        this.renderActiveExam();
        renderMath(this.rootEl);
      }
    });

    document.getElementById('mock-btn-next').addEventListener('click', () => {
      if (this.currentIndex < total - 1) {
        this.currentIndex += 1;
        this.renderActiveExam();
        renderMath(this.rootEl);
      }
    });

    this.rootEl.querySelectorAll('[data-mock-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.currentIndex = parseInt(btn.dataset.mockJump, 10);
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
                yourAnsText = `${String.fromCharCode(65 + userAns)}. ${options[userAns]}`;
              }
              correctAnsText = `${String.fromCharCode(65 + q.answer)}. ${options[q.answer] || ''}`;
            } else {
              if (userAns !== undefined && String(userAns).trim() !== '') {
                yourAnsText = `${userAns}${q.unit ? ' ' + q.unit : ''}`;
              }
              correctAnsText = `${q.answer}${q.unit ? ' ' + q.unit : ''}`;
            }

            return `
              <article class="quiz-card review-item ${isRight ? 'review-pass' : 'review-fail'}">
                <div class="quiz-card-top">
                  <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                    <span class="quiz-type-badge">Q${idx + 1} · ${isRight ? '✓' : '✕'}</span>
                    ${q.source ? `<span class="tag">${q.source}</span>` : ''}
                  </div>
                </div>
                <div class="quiz-prompt">${promptText}</div>
                <div class="review-answers">
                  <div><strong>${t('mockYourAnswer')}</strong> <span class="${isRight ? 'text-success' : 'text-danger'}">${yourAnsText}</span></div>
                  ${!isRight ? `<div><strong>${t('mockCorrectAnswer')}</strong> <span class="text-success">${correctAnsText}</span></div>` : ''}
                </div>
                <div class="feedback-banner ${isRight ? 'correct' : 'wrong'}">
                  <div>${explanationText}</div>
                  ${
                    hints.length > 0
                      ? `<div style="margin-top:8px; font-size:0.84rem; opacity:0.92;">${hints.map((h, hi) => `<div><strong>${t('stepLabel', { n: hi + 1 })}</strong> ${h}</div>`).join('')}</div>`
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
  }
}
