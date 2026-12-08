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
