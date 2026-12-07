/**
 * js/main.js
 * ---------------------------------------------------------------------------
 * Application controller for VGU STEM Studio.
 * Coordinates subject/chapter navigation, Formula Vault rendering, Interactive
 * Lab lifecycle, Practice Quiz engine, and NotebookLM JSON import/export modal.
 */

import { DataManager, renderMath } from './dataManager.js';
import { VisualizerController } from './visualizer.js';
import { QuizEngine } from './quiz.js';

const STATE_KEY = 'vgu_stem_studio_nav_state_v1';

class StemStudioApp {
  constructor() {
    this.dataManager = new DataManager();
    this.state = this.loadNavState();

    // DOM References
    this.sidebar = document.getElementById('sidebar');
    this.backdrop = document.getElementById('sidebar-backdrop');
    this.chapterListEl = document.getElementById('chapter-list');
    this.subjectProgressText = document.getElementById('subject-progress-text');
    this.subjectProgressFill = document.getElementById('subject-progress-fill');
    this.wrongCountBadge = document.getElementById('wrong-count-badge');
    this.quizWrongBadge = document.getElementById('quiz-wrong-badge');

    this.subjectCodePill = document.getElementById('subject-code-pill');
    this.subjectNameCrumb = document.getElementById('subject-name-crumb');
    this.chapterTitleEl = document.getElementById('chapter-title');
    this.chapterSummaryEl = document.getElementById('chapter-summary');

    this.formulaCountLabel = document.getElementById('formula-count-label');
    this.formulaGridEl = document.getElementById('formula-grid');
    this.btnMarkChapterDone = document.getElementById('btn-mark-chapter-done');

    // Subject-specific view containers (STEM vs English for Engineering)
    this.stemFormulaView = document.getElementById('stem-formula-view');
    this.eenGlossaryView = document.getElementById('een-glossary-view');
    this.stemLabView = document.getElementById('stem-lab-view');
    this.eenProcessView = document.getElementById('een-process-view');

    // EEN Interactive State
    this.eenState = {
      searchQuery: '',
      sessionScope: 'current', // 'current' | 'all'
      masteryFilter: 'all', // 'all' | 'mastered' | 'review'
      viewMode: 'glossary', // 'glossary' | 'flashcards'
      flashcardIndex: 0,
      flashcardFlipped: false,
      // Process Builder state keyed by taskId
      processDrafts: {},
      processOrders: {},
      processChecked: {},
      processShowModel: {},
      dragSrcIndex: null,
    };

    // Modal DOM
    this.jsonModal = document.getElementById('json-modal');
    this.jsonTargetSubject = document.getElementById('json-target-subject');
    this.jsonInputArea = document.getElementById('json-input-area');
    this.jsonFeedback = document.getElementById('json-feedback');

    this.toastContainer = document.getElementById('toast-container');

    // Sub-modules
    this.visualizer = new VisualizerController({
      canvas: document.getElementById('sim-canvas'),
      titleEl: document.getElementById('lab-title'),
      subtitleEl: document.getElementById('lab-subtitle'),
      actionsEl: document.getElementById('lab-stage-actions'),
      telemetryEl: document.getElementById('lab-telemetry'),
      controlsEl: document.getElementById('lab-controls-body'),
    });

    this.quizEngine = new QuizEngine({
      stageEl: document.getElementById('quiz-stage'),
      progressMetaEl: document.getElementById('quiz-progress-meta'),
      btnModeChapter: document.getElementById('btn-quiz-mode-chapter'),
      btnModeWrong: document.getElementById('btn-quiz-mode-wrong'),
      eenBarEl: document.getElementById('een-exam-bar'),
      dataManager: this.dataManager,
      onProgressChanged: () => this.refreshProgressUI(),
    });
  }

  loadNavState() {
    const fallback = {
      subjectId: 'physics',
      chapterId: 'phy-lec-1',
      activeTab: 'formulas',
    };
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return fallback;
      return { ...fallback, ...JSON.parse(raw) };
    } catch {
      return fallback;
    }
  }

  saveNavState() {
    localStorage.setItem(STATE_KEY, JSON.stringify(this.state));
  }

  async init() {
    try {
      await this.dataManager.init();
    } catch (err) {
      this.chapterTitleEl.textContent = 'Error loading curriculum JSON files';
      this.chapterSummaryEl.textContent =
        'Please serve this folder via Live Server or a local HTTP server (e.g., python -m http.server) so fetch() can read ./data/*.json.';
      console.error(err);
      return;
    }

    this.bindEvents();
    this.selectSubject(this.state.subjectId, this.state.chapterId);
    this.switchTab(this.state.activeTab);
  }

  bindEvents() {
    // Subject switcher buttons
    document.querySelectorAll('.subject-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectSubject(btn.dataset.subject);
        this.closeMobileSidebar();
      });
    });

    // Studio Mode Tabs (Formulas / Lab / Quiz)
    document.querySelectorAll('.mode-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        this.switchTab(tab.dataset.tab);
      });
    });

    // Mark Chapter Reviewed
    this.btnMarkChapterDone.addEventListener('click', () => {
      const reviewed = this.dataManager.toggleChapterReviewed(this.state.chapterId);
      this.updateChapterReviewedButton();
      this.refreshProgressUI();
      this.showToast(reviewed ? 'Chapter marked as reviewed!' : 'Chapter review mark cleared.');
    });

    // Review Mistakes sidebar shortcut
    document.getElementById('btn-review-wrong-shortcut').addEventListener('click', () => {
      this.switchTab('quiz');
      this.quizEngine.setMode('wrong');
      this.closeMobileSidebar();
    });

    // Mobile Drawer
    document.getElementById('btn-open-sidebar').addEventListener('click', () => {
      this.sidebar.classList.add('open');
      this.backdrop.classList.add('visible');
    });
    document.getElementById('btn-close-sidebar').addEventListener('click', () => {
      this.closeMobileSidebar();
    });
    this.backdrop.addEventListener('click', () => this.closeMobileSidebar());

    // JSON Import/Backup Modal
    const openModal = () => this.openJsonModal();
    document.getElementById('btn-open-json-modal').addEventListener('click', openModal);
    document.getElementById('btn-mobile-json').addEventListener('click', openModal);
    document.getElementById('btn-close-json-modal').addEventListener('click', () => this.closeJsonModal());
    document.getElementById('btn-cancel-json').addEventListener('click', () => this.closeJsonModal());

    this.jsonModal.addEventListener('click', (e) => {
      if (e.target === this.jsonModal) this.closeJsonModal();
    });

    document.getElementById('btn-insert-sample-json').addEventListener('click', () => {
      const target =
        this.jsonTargetSubject.value === 'auto'
          ? this.state.subjectId
          : this.jsonTargetSubject.value;
      this.jsonInputArea.value = this.dataManager.getSampleChapterJson(target);
      this.setJsonFeedback('Sample NotebookLM chapter template loaded. Click "Merge & Save" to add it.', 'success');
    });

    document.getElementById('btn-export-backup').addEventListener('click', () => {
      this.dataManager.exportBackup();
      this.showToast('Curriculum backup downloaded (.json)');
    });

    document.getElementById('btn-apply-json').addEventListener('click', () => {
      const raw = this.jsonInputArea.value.trim();
      if (!raw) {
        this.setJsonFeedback('Please paste a JSON payload first.', 'error');
        return;
      }
      try {
        const result = this.dataManager.importAndMergeJson(
          raw,
          this.jsonTargetSubject.value,
          this.state.subjectId
        );
        this.setJsonFeedback(
          `Success! Added ${result.chaptersAdded} chapter(s), updated ${result.chaptersUpdated} chapter(s), and merged ${result.questionsAdded} question(s).`,
          'success'
        );
        this.selectSubject(this.state.subjectId, this.state.chapterId);
        this.showToast('Curriculum updated & saved to localStorage!');
      } catch (err) {
        this.setJsonFeedback(err.message, 'error');
      }
    });

    document.getElementById('btn-reset-curriculum').addEventListener('click', () => {
      if (!window.confirm('Reset all subjects back to the default JSON files? Custom imported chapters will be removed.')) {
        return;
      }
      this.dataManager.resetToDefaults();
      this.selectSubject(this.state.subjectId);
      this.closeJsonModal();
      this.showToast('Curriculum restored to default JSON files.');
    });

    // Keyboard escape closes modal
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.jsonModal.hidden) {
        this.closeJsonModal();
      }
    });
  }

  closeMobileSidebar() {
    this.sidebar.classList.remove('open');
    this.backdrop.classList.remove('visible');
  }

  /* ==================== NAVIGATION ==================== */

  selectSubject(subjectId, preferredChapterId = null) {
    const subject = this.dataManager.getSubject(subjectId);
    if (!subject) return;

    this.state.subjectId = subjectId;
    document.body.setAttribute('data-subject', subjectId);

    // Update active subject button
    document.querySelectorAll('.subject-btn').forEach((btn) => {
      const active = btn.dataset.subject === subjectId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    // Pick chapter
    const chapter =
      (preferredChapterId && subject.chapters.find((c) => c.id === preferredChapterId)) ||
      subject.chapters[0];

    this.state.chapterId = chapter ? chapter.id : null;
    this.saveNavState();

    this.renderChapterList();
    this.updateModeTabLabels();
    this.renderActiveChapter();

    // Update Interactive Lab simulation for STEM subjects (or pause for EEN)
    if (this.state.activeTab === 'lab') {
      if (subjectId === 'english_eng') {
        this.visualizer.pause();
      } else {
        this.visualizer.mount(subjectId);
      }
    }
  }

  updateModeTabLabels() {
    const isEen = this.state.subjectId === 'english_eng';
    const tab1 = document.getElementById('tab-btn-1');
    const tab2 = document.getElementById('tab-btn-2');
    const tab3 = document.getElementById('tab-btn-3');

    if (tab1) {
      tab1.querySelector('.tab-icon').textContent = isEen ? 'Aa' : '∑';
      tab1.querySelector('.tab-label').textContent = isEen ? 'Glossary & Flashcards' : 'Formula Vault';
    }
    if (tab2) {
      tab2.querySelector('.tab-icon').textContent = isEen ? '⇄' : '◎';
      tab2.querySelector('.tab-label').textContent = isEen ? 'Process Builder' : 'Interactive Lab';
    }
    if (tab3) {
      tab3.querySelector('.tab-icon').textContent = '✓';
      tab3.querySelector('.tab-label').textContent = isEen ? 'Exam Practice (A1–A4)' : 'Practice Quiz';
    }

    this.stemFormulaView.hidden = isEen;
    this.eenGlossaryView.hidden = !isEen;
    this.stemLabView.hidden = isEen;
    this.eenProcessView.hidden = !isEen;
  }

  selectChapter(chapterId) {
    this.state.chapterId = chapterId;
    this.eenState.flashcardIndex = 0;
    this.eenState.flashcardFlipped = false;
    this.saveNavState();
    this.renderChapterList();
    this.renderActiveChapter();
    this.closeMobileSidebar();
  }

  switchTab(tabName) {
    this.state.activeTab = tabName;
    this.saveNavState();

    document.querySelectorAll('.mode-tab').forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `panel-${tabName}`);
    });

    const isEen = this.state.subjectId === 'english_eng';

    if (tabName === 'lab') {
      if (isEen) {
        this.visualizer.pause();
        const chapter = this.dataManager.getChapter(this.state.subjectId, this.state.chapterId);
        this.renderEenProcessBuilder(chapter);
      } else {
        this.visualizer.mount(this.state.subjectId);
      }
    } else {
      this.visualizer.pause();
    }

    if (tabName === 'formulas') {
      renderMath(isEen ? this.eenGlossaryView : this.formulaGridEl);
    } else if (tabName === 'quiz') {
      this.quizEngine.render();
    }
  }

  /* ==================== RENDERING ==================== */

  renderChapterList() {
    const subject = this.dataManager.getSubject(this.state.subjectId);
    if (!subject) return;

    this.chapterListEl.innerHTML = '';

    subject.chapters.forEach((chapter) => {
      const btn = document.createElement('button');
      btn.className = `chapter-item${chapter.id === this.state.chapterId ? ' active' : ''}`;
      const stats = this.dataManager.getChapterQuestionStats(chapter);
      const reviewed = this.dataManager.isChapterReviewed(chapter.id);

      btn.innerHTML = `
        <span class="chapter-item-title">${this.escapeHtml(chapter.title)}</span>
        <span class="chapter-item-meta">
          <span>${stats.solved}/${stats.total} quiz</span>
          ${reviewed ? '<span class="chapter-check">✓ Reviewed</span>' : '<span>Open</span>'}
        </span>
      `;
      btn.addEventListener('click', () => this.selectChapter(chapter.id));
      this.chapterListEl.appendChild(btn);
    });

    this.refreshProgressUI();
  }

  renderActiveChapter() {
    const subject = this.dataManager.getSubject(this.state.subjectId);
    const chapter = this.dataManager.getChapter(this.state.subjectId, this.state.chapterId);
    if (!subject || !chapter) return;

    this.subjectCodePill.textContent = subject.code;
    this.subjectNameCrumb.textContent = subject.name;
    this.chapterTitleEl.textContent = chapter.title;
    this.chapterSummaryEl.textContent = chapter.summary || '';

    if (subject.id === 'english_eng') {
      this.renderEenGlossary(chapter);
      this.renderEenProcessBuilder(chapter);
    } else {
      this.renderFormulas(chapter);
      this.updateChapterReviewedButton();
    }

    // Load chapter into Quiz Engine
    this.quizEngine.loadChapter(subject.id, chapter);
    if (this.state.activeTab === 'quiz') {
      this.quizEngine.render();
    }
  }

  /* ==================== ENGLISH FOR ENGINEERING: AREA 1 (GLOSSARY & FLASHCARDS) ==================== */

  getFilteredEenVocab(currentChapter) {
    const subject = this.dataManager.getSubject('english_eng');
    const sourceChapters =
      this.eenState.sessionScope === 'all' && subject
        ? subject.chapters
        : currentChapter
        ? [currentChapter]
        : [];

    const q = this.eenState.searchQuery.trim().toLowerCase();
    const list = [];

    for (const ch of sourceChapters) {
      for (const item of ch.vocabulary || []) {
        const status = this.dataManager.getVocabStatus(item.id);
        if (this.eenState.masteryFilter === 'mastered' && status !== 'mastered') continue;
        if (this.eenState.masteryFilter === 'review' && status !== 'review') continue;

        if (q) {
          const hay = [
            item.term,
            item.pos,
            item.definition,
            item.example,
            ...(item.conditionKeywords || []),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) continue;
        }
        list.push({ ...item, sessionTitle: ch.title, status });
      }
    }
    return list;
  }

  renderEenGlossary(chapter) {
    const reviewed = this.dataManager.isChapterReviewed(this.state.chapterId);

    this.eenGlossaryView.innerHTML = `
      <div class="een-toolbar">
        <div class="een-filters">
          <input
            id="een-vocab-search"
            class="input-text een-search-input"
            type="text"
            placeholder="Search term, definition, or keyword (shall, provided that...)"
            value="${this.escapeHtml(this.eenState.searchQuery)}"
          />
          <select id="een-session-scope" class="input-select" style="width:auto">
            <option value="current" ${this.eenState.sessionScope === 'current' ? 'selected' : ''}>Current Session</option>
            <option value="all" ${this.eenState.sessionScope === 'all' ? 'selected' : ''}>All Sessions</option>
          </select>
          <select id="een-mastery-filter" class="input-select" style="width:auto">
            <option value="all" ${this.eenState.masteryFilter === 'all' ? 'selected' : ''}>All Status</option>
            <option value="mastered" ${this.eenState.masteryFilter === 'mastered' ? 'selected' : ''}>Đã thuộc (Mastered)</option>
            <option value="review" ${this.eenState.masteryFilter === 'review' ? 'selected' : ''}>Cần ôn lại (Review)</option>
          </select>
        </div>

        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <div class="quiz-mode-pills">
            <button id="een-view-glossary" class="pill-toggle ${this.eenState.viewMode === 'glossary' ? 'active' : ''}">
              Glossary
            </button>
            <button id="een-view-flashcards" class="pill-toggle ${this.eenState.viewMode === 'flashcards' ? 'active' : ''}">
              Flashcards
            </button>
          </div>
          <button id="een-btn-session-done" class="btn btn-secondary ${reviewed ? 'completed' : ''}">
            ${reviewed ? '✓ Session Reviewed' : 'Mark Session Reviewed'}
          </button>
        </div>
      </div>

      <div id="een-vocab-body"></div>
    `;

    // Bind toolbar events
    document.getElementById('een-vocab-search').addEventListener('input', (e) => {
      this.eenState.searchQuery = e.target.value;
      this.eenState.flashcardIndex = 0;
      this.eenState.flashcardFlipped = false;
      this.renderEenVocabBody(chapter);
    });

    document.getElementById('een-session-scope').addEventListener('change', (e) => {
      this.eenState.sessionScope = e.target.value;
      this.eenState.flashcardIndex = 0;
      this.eenState.flashcardFlipped = false;
      this.renderEenVocabBody(chapter);
    });

    document.getElementById('een-mastery-filter').addEventListener('change', (e) => {
      this.eenState.masteryFilter = e.target.value;
      this.eenState.flashcardIndex = 0;
      this.eenState.flashcardFlipped = false;
      this.renderEenVocabBody(chapter);
    });

    document.getElementById('een-view-glossary').addEventListener('click', () => {
      this.eenState.viewMode = 'glossary';
      this.renderEenGlossary(chapter);
    });

    document.getElementById('een-view-flashcards').addEventListener('click', () => {
      this.eenState.viewMode = 'flashcards';
      this.eenState.flashcardFlipped = false;
      this.renderEenGlossary(chapter);
    });

    document.getElementById('een-btn-session-done').addEventListener('click', () => {
      const isNowReviewed = this.dataManager.toggleChapterReviewed(this.state.chapterId);
      this.refreshProgressUI();
      this.renderEenGlossary(chapter);
      this.showToast(isNowReviewed ? 'Session marked as reviewed!' : 'Session review mark cleared.');
    });

    this.renderEenVocabBody(chapter);
  }

  renderEenVocabBody(chapter) {
    const bodyEl = document.getElementById('een-vocab-body');
    if (!bodyEl) return;

    const items = this.getFilteredEenVocab(chapter);

    if (items.length === 0) {
      bodyEl.innerHTML = `
        <div class="empty-state">
          <h3>No matching engineering terms</h3>
          <p>Try clearing your search query or switching to "All Sessions".</p>
        </div>
      `;
      return;
    }

    if (this.eenState.viewMode === 'flashcards') {
      if (this.eenState.flashcardIndex >= items.length) this.eenState.flashcardIndex = 0;
      const card = items[this.eenState.flashcardIndex];
      const kwHtml = (card.conditionKeywords || [])
        .map((k) => `<span class="keyword-chip">${this.escapeHtml(k)}</span>`)
        .join('');

      bodyEl.innerHTML = `
        <div class="flashcard-stage">
          <div class="flashcard-nav">
            <span class="mono-stat">Card ${this.eenState.flashcardIndex + 1} / ${items.length}</span>
            <span class="muted-label">Click card to flip</span>
          </div>

          <div id="een-flashcard-scene" class="flashcard-scene ${this.eenState.flashcardFlipped ? 'flipped' : ''}">
            <div class="flashcard-inner">
              <div class="flashcard-face flashcard-front">
                <span class="pos-badge">${this.escapeHtml(card.pos || 'term')}</span>
                <h3>${card.term}</h3>
                ${kwHtml ? `<div class="keyword-row">${kwHtml}</div>` : ''}
                <span class="muted-label" style="margin-top:8px">Tap to reveal technical definition &amp; circuit example</span>
              </div>
              <div class="flashcard-face flashcard-back">
                <div class="vocab-card-top">
                  <strong>${card.term}</strong>
                  <span class="pos-badge">${this.escapeHtml(card.pos || 'term')}</span>
                </div>
                <p class="vocab-def">${card.definition}</p>
                <p class="vocab-example"><strong>ECE Example:</strong> ${card.example}</p>
                ${kwHtml ? `<div class="keyword-row"><span class="muted-label" style="font-size:0.75rem">Keywords:</span> ${kwHtml}</div>` : ''}
              </div>
            </div>
          </div>

          <div class="flashcard-nav">
            <button id="fc-prev" class="btn btn-secondary">← Previous</button>
            <div style="display:flex; gap:8px;">
              <button class="vocab-status-btn ${card.status === 'mastered' ? 'active-mastered' : ''}" data-fc-status="mastered">
                ✓ Đã thuộc
              </button>
              <button class="vocab-status-btn ${card.status === 'review' ? 'active-review' : ''}" data-fc-status="review">
                ↻ Cần ôn lại
              </button>
            </div>
            <button id="fc-next" class="btn btn-primary">Next →</button>
          </div>
        </div>
      `;

      document.getElementById('een-flashcard-scene').addEventListener('click', () => {
        this.eenState.flashcardFlipped = !this.eenState.flashcardFlipped;
        document
          .getElementById('een-flashcard-scene')
          .classList.toggle('flipped', this.eenState.flashcardFlipped);
      });

      document.getElementById('fc-prev').addEventListener('click', () => {
        this.eenState.flashcardIndex = (this.eenState.flashcardIndex - 1 + items.length) % items.length;
        this.eenState.flashcardFlipped = false;
        this.renderEenVocabBody(chapter);
      });

      document.getElementById('fc-next').addEventListener('click', () => {
        this.eenState.flashcardIndex = (this.eenState.flashcardIndex + 1) % items.length;
        this.eenState.flashcardFlipped = false;
        this.renderEenVocabBody(chapter);
      });

      bodyEl.querySelectorAll('[data-fc-status]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = btn.dataset.fcStatus;
          const nextStatus = card.status === target ? 'unmarked' : target;
          this.dataManager.setVocabStatus(card.id, nextStatus);
          this.refreshProgressUI();
          this.renderEenVocabBody(chapter);
        });
      });

      renderMath(bodyEl);
      return;
    }

    // Glossary Grid View
    bodyEl.innerHTML = `
      <div class="vocab-grid">
        ${items
          .map((item) => {
            const kwHtml = (item.conditionKeywords || [])
              .map((k) => `<span class="keyword-chip">${this.escapeHtml(k)}</span>`)
              .join('');
            const statusCls =
              item.status === 'mastered'
                ? 'status-mastered'
                : item.status === 'review'
                ? 'status-review'
                : '';

            return `
              <article class="vocab-card ${statusCls}">
                <div class="vocab-card-top">
                  <h3 class="vocab-term">${item.term}</h3>
                  <span class="pos-badge">${this.escapeHtml(item.pos || 'term')}</span>
                </div>
                <p class="vocab-def">${item.definition}</p>
                <p class="vocab-example"><strong>Circuit / MCU Example:</strong> ${item.example}</p>
                ${
                  kwHtml
                    ? `<div class="keyword-row"><span class="muted-label" style="font-size:0.75rem">Condition cues:</span> ${kwHtml}</div>`
                    : ''
                }
                <div class="vocab-actions">
                  <button
                    class="vocab-status-btn ${item.status === 'mastered' ? 'active-mastered' : ''}"
                    data-vocab-id="${item.id}"
                    data-status="mastered"
                  >
                    ✓ Đã thuộc
                  </button>
                  <button
                    class="vocab-status-btn ${item.status === 'review' ? 'active-review' : ''}"
                    data-vocab-id="${item.id}"
                    data-status="review"
                  >
                    ↻ Cần ôn lại
                  </button>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    `;

    bodyEl.querySelectorAll('[data-vocab-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.vocabId;
        const target = btn.dataset.status;
        const current = this.dataManager.getVocabStatus(id);
        this.dataManager.setVocabStatus(id, current === target ? 'unmarked' : target);
        this.refreshProgressUI();
        this.renderEenVocabBody(chapter);
      });
    });

    renderMath(bodyEl);
  }

  /* ==================== ENGLISH FOR ENGINEERING: AREA 2 (PROCESS BUILDER) ==================== */

  getShuffledStepOrder(task) {
    if (!this.eenState.processOrders[task.id]) {
      const indices = task.steps.map((_, i) => i);
      // Fisher-Yates shuffle ensuring it is not already in exact sorted order
      for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
      }
      if (indices.length > 1 && indices.every((v, idx) => v === idx)) {
        [indices[0], indices[1]] = [indices[1], indices[0]];
      }
      this.eenState.processOrders[task.id] = indices;
    }
    return this.eenState.processOrders[task.id];
  }

  evaluateProcessParagraph(text, keySpecs = []) {
    const lower = text.toLowerCase();
    const connectors = ['first', 'next', 'then', 'after that', 'subsequently', 'finally'];
    const foundConnectors = connectors.filter((c) => new RegExp(`\\b${c}\\b`, 'i').test(text));

    // Simple heuristic for Present Simple Passive (is/are + past participle ending in -ed/-en/irregulars)
    const hasPassive =
      /\b(is|are)\s+(?:being\s+)?(?:\w+ed|converted|stepped|sampled|digitized|compared|generated|adjusted|driven|monitored|disconnected|verified|calculated|computed|approved|amplified|filtered|packaged|transmitted|measured|evaluated|sent|stored|reset|kept|reduced|stabilized)\b/i.test(
        text
      );
    const hasInformalPronoun = /\b(i|we|you|my|our|your)\b/i.test(text);

    const matchedSpecs = keySpecs.filter((spec) => lower.includes(spec.toLowerCase()));

    return {
      foundConnectors,
      connectorsOk: foundConnectors.length >= 3,
      passiveOk: hasPassive && !hasInformalPronoun,
      hasPassive,
      hasInformalPronoun,
      matchedSpecs,
      specsOk: keySpecs.length === 0 || matchedSpecs.length === keySpecs.length,
    };
  }

  renderEenProcessBuilder(chapter) {
    const tasks = chapter?.processTasks || [];
    if (tasks.length === 0) {
      this.eenProcessView.innerHTML = `
        <div class="empty-state">
          <h3>No Process Description tasks in this session</h3>
          <p>Use "Import / Backup JSON" to add embedded process tasks for this session.</p>
        </div>
      `;
      return;
    }

    const task = tasks[0];
    const order = this.getShuffledStepOrder(task);
    const checked = Boolean(this.eenState.processChecked[task.id]);
    const draft = this.eenState.processDrafts[task.id] || '';
    const showModel = Boolean(this.eenState.processShowModel[task.id]);
    const evalRes = this.evaluateProcessParagraph(draft, task.keySpecs || []);
    const allOrderCorrect = order.every((origIdx, pos) => origIdx === pos);

    this.eenProcessView.innerHTML = `
      <div class="process-layout">
        <!-- Left: Drag & Drop / Click Sequence Ordering -->
        <section class="process-card">
          <div class="lab-stage-header" style="margin-bottom:0">
            <div>
              <h3>1. Sequence Ordering: ${this.escapeHtml(task.title)}</h3>
              <p class="muted-label" style="margin-top:4px">${task.scenario}</p>
            </div>
          </div>

          <div id="een-sequence-list" class="sequence-list">
            ${order
              .map((origIdx, pos) => {
                let stateCls = '';
                if (checked) {
                  stateCls = origIdx === pos ? 'step-correct' : 'step-wrong';
                }
                return `
                  <div class="sequence-item ${stateCls}" draggable="true" data-seq-pos="${pos}">
                    <span class="seq-index">${pos + 1}</span>
                    <span class="seq-text">${task.steps[origIdx]}</span>
                    <div class="seq-move-btns">
                      <button class="seq-move-btn" data-move-up="${pos}" ${pos === 0 ? 'disabled' : ''} aria-label="Move up">▲</button>
                      <button class="seq-move-btn" data-move-down="${pos}" ${pos === order.length - 1 ? 'disabled' : ''} aria-label="Move down">▼</button>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>

          ${
            checked
              ? `<div class="feedback-banner ${allOrderCorrect ? 'correct' : 'wrong'}">
                   ${
                     allOrderCorrect
                       ? '✓ Perfect sequence! All embedded system stages are in the exact logical order.'
                       : 'Some steps are out of order (highlighted in red). Drag or use ▲/▼ arrows to reorder.'
                   }
                 </div>`
              : ''
          }

          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button id="een-btn-check-seq" class="btn btn-primary">Check Sequence</button>
            <button id="een-btn-shuffle-seq" class="btn btn-secondary">Shuffle</button>
            <button id="een-btn-solve-seq" class="btn btn-ghost">Show Correct Order</button>
          </div>
        </section>

        <!-- Right: Technical Paragraph Writer & Self-Check Checklist -->
        <section class="process-card">
          <h3>2. Technical Process Paragraph Builder</h3>
          <p class="muted-label">
            Rewrite the workflow as a cohesive engineering paragraph using <strong>Present Simple Passive</strong>,
            <strong>sequence connectors</strong>, and exact <strong>specifications &amp; units</strong>.
          </p>

          <div>
            <span class="section-label" style="display:block; margin-bottom:6px">Required Specs &amp; Units to Preserve</span>
            <div id="een-spec-chips" class="spec-chips">
              ${(task.keySpecs || [])
                .map(
                  (spec) => `
                    <span class="spec-chip ${evalRes.matchedSpecs.includes(spec) ? 'matched' : ''}">
                      ${evalRes.matchedSpecs.includes(spec) ? '✓ ' : ''}${this.escapeHtml(spec)}
                    </span>
                  `
                )
                .join('')}
            </div>
          </div>

          <textarea
            id="een-process-textarea"
            class="json-textarea"
            rows="7"
            placeholder="First, the ambient signal is measured by... Next, ... Then, ... After that, ... Finally, ..."
          >${this.escapeHtml(draft)}</textarea>

          <div id="een-checklist-box" class="checklist-box">
            <div class="checklist-row ${evalRes.connectorsOk ? 'passed' : ''}">
              <span>${evalRes.connectorsOk ? '✓' : '○'}</span>
              <span>Sequence connectors used (${evalRes.foundConnectors.length}/3 min: First, Next, Then, After that, Finally)</span>
            </div>
            <div class="checklist-row ${evalRes.passiveOk ? 'passed' : ''}">
              <span>${evalRes.passiveOk ? '✓' : '○'}</span>
              <span>Formal Passive Voice &amp; Present Simple (${evalRes.hasInformalPronoun ? 'remove personal pronouns I/we/you' : evalRes.hasPassive ? 'passive detected' : 'add "is/are + past participle"'})</span>
            </div>
            <div class="checklist-row ${evalRes.specsOk ? 'passed' : ''}">
              <span>${evalRes.specsOk ? '✓' : '○'}</span>
              <span>Exact parameters &amp; SI units preserved (${evalRes.matchedSpecs.length}/${(task.keySpecs || []).length})</span>
            </div>
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button id="een-btn-toggle-model" class="btn btn-secondary">
              ${showModel ? 'Hide Model Paragraph' : 'Show Model Paragraph'}
            </button>
          </div>

          ${
            showModel
              ? `<div class="model-answer-box">
                   <strong style="color:var(--accent); display:block; margin-bottom:4px;">Model Technical Description:</strong>
                   ${this.escapeHtml(task.modelParagraph || '')}
                 </div>`
              : ''
          }
        </section>
      </div>
    `;

    // Drag & Drop handlers
    const seqItems = this.eenProcessView.querySelectorAll('.sequence-item');
    seqItems.forEach((el) => {
      el.addEventListener('dragstart', () => {
        this.eenState.dragSrcIndex = parseInt(el.dataset.seqPos, 10);
      });
      el.addEventListener('dragover', (e) => {
        e.preventDefault();
        el.classList.add('drag-over');
      });
      el.addEventListener('dragleave', () => {
        el.classList.remove('drag-over');
      });
      el.addEventListener('drop', (e) => {
        e.preventDefault();
        el.classList.remove('drag-over');
        const targetPos = parseInt(el.dataset.seqPos, 10);
        const srcPos = this.eenState.dragSrcIndex;
        if (srcPos !== null && srcPos !== targetPos) {
          const [moved] = order.splice(srcPos, 1);
          order.splice(targetPos, 0, moved);
          this.eenState.processChecked[task.id] = false;
          this.renderEenProcessBuilder(chapter);
        }
        this.eenState.dragSrcIndex = null;
      });
    });

    // Up / Down click handlers (mobile friendly)
    this.eenProcessView.querySelectorAll('[data-move-up]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pos = parseInt(btn.dataset.moveUp, 10);
        if (pos > 0) {
          [order[pos - 1], order[pos]] = [order[pos], order[pos - 1]];
          this.eenState.processChecked[task.id] = false;
          this.renderEenProcessBuilder(chapter);
        }
      });
    });

    this.eenProcessView.querySelectorAll('[data-move-down]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pos = parseInt(btn.dataset.moveDown, 10);
        if (pos < order.length - 1) {
          [order[pos], order[pos + 1]] = [order[pos + 1], order[pos]];
          this.eenState.processChecked[task.id] = false;
          this.renderEenProcessBuilder(chapter);
        }
      });
    });

    document.getElementById('een-btn-check-seq').addEventListener('click', () => {
      this.eenState.processChecked[task.id] = true;
      if (order.every((origIdx, pos) => origIdx === pos)) {
        this.dataManager.markProcessTaskCompleted(task.id);
        this.refreshProgressUI();
        this.showToast('Process sequence verified & saved!');
      }
      this.renderEenProcessBuilder(chapter);
    });

    document.getElementById('een-btn-shuffle-seq').addEventListener('click', () => {
      delete this.eenState.processOrders[task.id];
      this.eenState.processChecked[task.id] = false;
      this.renderEenProcessBuilder(chapter);
    });

    document.getElementById('een-btn-solve-seq').addEventListener('click', () => {
      this.eenState.processOrders[task.id] = task.steps.map((_, i) => i);
      this.eenState.processChecked[task.id] = true;
      this.renderEenProcessBuilder(chapter);
    });

    // Live paragraph evaluation without losing textarea focus
    document.getElementById('een-process-textarea').addEventListener('input', (e) => {
      const val = e.target.value;
      this.eenState.processDrafts[task.id] = val;
      const live = this.evaluateProcessParagraph(val, task.keySpecs || []);

      const chipsEl = document.getElementById('een-spec-chips');
      if (chipsEl) {
        chipsEl.innerHTML = (task.keySpecs || [])
          .map(
            (spec) => `
              <span class="spec-chip ${live.matchedSpecs.includes(spec) ? 'matched' : ''}">
                ${live.matchedSpecs.includes(spec) ? '✓ ' : ''}${this.escapeHtml(spec)}
              </span>
            `
          )
          .join('');
      }

      const checkEl = document.getElementById('een-checklist-box');
      if (checkEl) {
        checkEl.innerHTML = `
          <div class="checklist-row ${live.connectorsOk ? 'passed' : ''}">
            <span>${live.connectorsOk ? '✓' : '○'}</span>
            <span>Sequence connectors used (${live.foundConnectors.length}/3 min: First, Next, Then, After that, Finally)</span>
          </div>
          <div class="checklist-row ${live.passiveOk ? 'passed' : ''}">
            <span>${live.passiveOk ? '✓' : '○'}</span>
            <span>Formal Passive Voice &amp; Present Simple (${live.hasInformalPronoun ? 'remove personal pronouns I/we/you' : live.hasPassive ? 'passive detected' : 'add "is/are + past participle"'})</span>
          </div>
          <div class="checklist-row ${live.specsOk ? 'passed' : ''}">
            <span>${live.specsOk ? '✓' : '○'}</span>
            <span>Exact parameters &amp; SI units preserved (${live.matchedSpecs.length}/${(task.keySpecs || []).length})</span>
          </div>
        `;
      }
    });

    document.getElementById('een-btn-toggle-model').addEventListener('click', () => {
      this.eenState.processShowModel[task.id] = !this.eenState.processShowModel[task.id];
      this.renderEenProcessBuilder(chapter);
    });

    renderMath(this.eenProcessView);
  }

  renderFormulas(chapter) {
    const formulas = chapter.formulas || [];
    this.formulaCountLabel.textContent = `${formulas.length} core formula${formulas.length === 1 ? '' : 's'} & theorem${formulas.length === 1 ? '' : 's'}`;

    if (formulas.length === 0) {
      this.formulaGridEl.innerHTML = `
        <div class="empty-state">
          <h3>No formulas in this chapter yet</h3>
          <p>Use "Import / Backup JSON" to add formulas from NotebookLM.</p>
        </div>
      `;
      return;
    }

    this.formulaGridEl.innerHTML = formulas
      .map((f) => {
        const tagsHtml = (f.tags || [])
          .map((t) => `<span class="tag">${this.escapeHtml(t)}</span>`)
          .join('');
        return `
          <article class="formula-card">
            <div class="formula-card-header">
              <h3 class="formula-card-title">${this.escapeHtml(f.title)}</h3>
              <div class="formula-tags">${tagsHtml}</div>
            </div>
            <div class="formula-math-box">$$${f.latex}$$</div>
            <p class="formula-explanation">${this.escapeHtml(f.explanation || '')}</p>
          </article>
        `;
      })
      .join('');

    // Re-render KaTeX across all newly inserted formula cards
    renderMath(this.formulaGridEl);
  }

  updateChapterReviewedButton() {
    const reviewed = this.dataManager.isChapterReviewed(this.state.chapterId);
    this.btnMarkChapterDone.textContent = reviewed
      ? '✓ Chapter Reviewed'
      : 'Mark Chapter Reviewed';
    this.btnMarkChapterDone.classList.toggle('completed', reviewed);
  }

  refreshProgressUI() {
    const pct = this.dataManager.getSubjectMasteryPercent(this.state.subjectId);
    this.subjectProgressText.textContent = `${pct}%`;
    this.subjectProgressFill.style.width = `${pct}%`;

    const wrongTotal = this.dataManager.getWrongQuestionEntries().length;
    this.wrongCountBadge.textContent = String(wrongTotal);
    this.quizWrongBadge.textContent = String(wrongTotal);

    // Update chapter list counters without losing scroll position
    const subject = this.dataManager.getSubject(this.state.subjectId);
    if (subject) {
      const items = this.chapterListEl.querySelectorAll('.chapter-item');
      subject.chapters.forEach((chapter, idx) => {
        const item = items[idx];
        if (!item) return;
        const stats = this.dataManager.getChapterQuestionStats(chapter);
        const reviewed = this.dataManager.isChapterReviewed(chapter.id);
        const meta = item.querySelector('.chapter-item-meta');
        if (meta) {
          meta.innerHTML = `
            <span>${stats.solved}/${stats.total} quiz</span>
            ${reviewed ? '<span class="chapter-check">✓ Reviewed</span>' : '<span>Open</span>'}
          `;
        }
      });
    }
  }

  /* ==================== MODAL & TOAST HELPERS ==================== */

  openJsonModal() {
    this.jsonFeedback.hidden = true;
    this.jsonModal.hidden = false;
    this.jsonInputArea.focus();
  }

  closeJsonModal() {
    this.jsonModal.hidden = true;
  }

  setJsonFeedback(message, type) {
    this.jsonFeedback.textContent = message;
    this.jsonFeedback.className = `json-feedback ${type}`;
    this.jsonFeedback.hidden = false;
  }

  showToast(message) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    this.toastContainer.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3000);
  }

  escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}

// Boot the application once DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  const app = new StemStudioApp();
  app.init();
});
