/**
 * js/main.js
 * ---------------------------------------------------------------------------
 * Application controller for VGU STEM Studio.
 * Coordinates subject/chapter navigation (including virtual Summary & Review
 * and Mock Exam items), Formula Vault rendering, EEN Glossary/Process Builder,
 * Random Exercises, Mock Exam, and Cloud Sync / JSON modal.
 */

import {
  DataManager,
  renderMath,
  t,
  loc,
  getLang,
  setLang,
  escapeHtml,
  sanitizeHtml,
  isEditableTarget,
  filterQuickRefItems,
} from './dataManager.js';
import { RandomPracticeEngine, MockExamEngine } from './quiz.js';

const STATE_KEY = 'vgu_stem_studio_nav_state_v1';
const VALID_TABS = new Set(['formulas', 'process', 'random-practice']);

class StemStudioApp {
  constructor() {
    this.dataManager = new DataManager();
    this.state = this.loadNavState();

    // DOM References
    this.appShell = document.querySelector('.app-shell');
    this.sidebar = document.getElementById('sidebar');
    this.backdrop = document.getElementById('sidebar-backdrop');
    this.btnCloseSidebar = document.getElementById('btn-close-sidebar');
    this.btnReopenSidebar = document.getElementById('btn-reopen-sidebar');
    this.semesterWs26Group = document.getElementById('semester-group-ws26');
    this.btnToggleSemesterWs26 = document.getElementById('btn-toggle-semester-ws26');
    this.chapterNavPanel = document.getElementById('chapter-navigator');
    this.chapterNavSubjectBadge = document.getElementById('chapter-nav-subject-badge');
    this.chapterNavActiveCrumb = document.getElementById('chapter-nav-active-crumb');
    this.btnToggleChapterNav = document.getElementById('btn-toggle-chapter-nav');
    this.chapterNavToggleLabel = document.getElementById('chapter-nav-toggle-label');
    this.chapterListEl = document.getElementById('chapter-list');
    this.chapterSpecialListEl = document.getElementById('chapter-special-list');
    this.subjectProgressText = document.getElementById('subject-progress-text');
    this.subjectProgressFill = document.getElementById('subject-progress-fill');
    this.wrongCountBadge = document.getElementById('wrong-count-badge');
    this.savedCountBadge = document.getElementById('saved-count-badge');

    this.subjectCodePill = document.getElementById('subject-code-pill');
    this.subjectNameCrumb = document.getElementById('subject-name-crumb');
    this.chapterTitleEl = document.getElementById('chapter-title');
    this.chapterSummaryEl = document.getElementById('chapter-summary');
    this.modeTabsEl = document.getElementById('mode-tabs');

    this.formulaCountLabel = document.getElementById('formula-count-label');
    this.formulaGridEl = document.getElementById('formula-grid');
    this.btnMarkChapterDone = document.getElementById('btn-mark-chapter-done');
    this.btnMarkAllExercisesDone = document.getElementById('btn-mark-all-exercises-done');

    // Subject-specific view containers (STEM vs English for Engineering)
    this.stemFormulaView = document.getElementById('stem-formula-view');
    this.eenGlossaryView = document.getElementById('een-glossary-view');
    this.eenProcessView = document.getElementById('een-process-view');

    // EEN Interactive State
    this.eenState = {
      searchQuery: '',
      sessionScope: 'current', // 'current' | 'all'
      masteryFilter: 'all', // 'all' | 'mastered' | 'review'
      viewMode: 'glossary', // 'glossary' | 'flashcards'
      flashcardIndex: 0,
      flashcardFlipped: false,
      selectedProcessTaskIdx: 0,
      // Process Builder state keyed by taskId
      processDrafts: {},
      processOrders: {},
      processChecked: {},
      processShowModel: {},
      dragSrcIndex: null,
    };

    // Modal DOM (Cloud Run Sync)
    this.jsonModal = document.getElementById('json-modal');

    this.cloudUrlInput = document.getElementById('cloud-url-input');
    this.cloudPinInput = document.getElementById('cloud-pin-input');
    this.cloudAutoPullToggle = document.getElementById('cloud-autopull-toggle');
    this.cloudAutoPushToggle = document.getElementById('cloud-autopush-toggle');
    this.cloudSpinner = document.getElementById('cloud-spinner');
    this.cloudStatusDot = document.getElementById('cloud-status-dot');
    this.cloudLastSyncedText = document.getElementById('cloud-last-synced-text');
    this.cloudFeedback = document.getElementById('cloud-feedback');
    this.btnCloudPush = document.getElementById('btn-cloud-push');
    this.btnCloudPull = document.getElementById('btn-cloud-pull');
    this._backgroundPullInFlight = false;

    this.toastContainer = document.getElementById('toast-container');

    // Formula / Glossary Quick-Ref Drawer & Keyboard Shortcuts Popover
    this.formulaDrawer = document.getElementById('formula-drawer');
    this.formulaDrawerBackdrop = document.getElementById('formula-drawer-backdrop');
    this.formulaDrawerTitle = document.getElementById('formula-drawer-title');
    this.formulaDrawerSearch = document.getElementById('formula-drawer-search');
    this.formulaDrawerBody = document.getElementById('formula-drawer-body');
    this.btnOpenFormulaDrawer = document.getElementById('btn-open-formula-drawer');
    this.btnFormulaDrawerLabel = document.getElementById('btn-formula-drawer-label');
    this.btnCloseFormulaDrawer = document.getElementById('btn-close-formula-drawer');

    this.shortcutsPopover = document.getElementById('shortcuts-popover');
    this.shortcutsPopoverBody = document.getElementById('shortcuts-popover-body');
    this.btnShortcutsHelp = document.getElementById('btn-shortcuts-help');
    this.btnCloseShortcuts = document.getElementById('btn-close-shortcuts');

    this.reportPopover = document.getElementById('report-issue-popover');
    this.btnReportIssue = document.getElementById('btn-report-issue');
    this.btnCloseReportIssue = document.getElementById('btn-close-report-issue');
    this.reportForm = document.getElementById('report-issue-form');
    this.reportContextInput = document.getElementById('report-issue-context');
    this.reportMessageInput = document.getElementById('report-issue-message');
    this.reportStatusEl = document.getElementById('report-issue-status');
    this.btnSubmitReportIssue = document.getElementById('btn-submit-report-issue');

    this.drawerState = {
      open: false,
      scope: 'chapter', // 'chapter' | 'all'
      query: '',
    };
    this.shortcutsOpen = false;
    this.reportOpen = false;
    this._reportInFlight = false;

    // Sub-modules
    this.randomPractice = new RandomPracticeEngine({
      controlsEl: document.getElementById('random-controls-bar'),
      eenBarEl: document.getElementById('random-een-bar'),
      stageEl: document.getElementById('random-stage'),
      progressMetaEl: document.getElementById('random-progress-meta'),
      dataManager: this.dataManager,
      onProgressChanged: () => this.refreshProgressUI(),
      onToast: (msg) => this.showToast(msg),
      onToggleMarkAllDone: () => this.handleToggleMarkAllChapterExercises(),
    });

    this.mockExam = new MockExamEngine({
      rootEl: document.getElementById('mock-exam-root'),
      dataManager: this.dataManager,
      onProgressChanged: () => this.refreshProgressUI(),
      onToast: (msg) => this.showToast(msg),
      onExamStarted: () => this.closeFormulaDrawer(),
      onJumpToChapter: ({ subjectId, chapterId, preferWrongMode }) => {
        this.state.subjectId = subjectId;
        this.state.chapterId = chapterId;
        this.state.activeTab = 'random-practice';
        this.saveNavState();
        this.updateModeTabLabels();
        this.renderChapterList();
        this.renderActiveChapter({ preserveQuizState: true });
        if (preferWrongMode) {
          this.randomPractice.enterWrongReviewMode(subjectId, chapterId, chapterId);
        } else {
          this.randomPractice.mode = 'practice';
          this.randomPractice.setContext(subjectId, chapterId, { reshuffle: false });
        }
        this.refreshProgressUI();
      },
    });
  }

  loadNavState() {
    const fallback = {
      subjectId: 'physics',
      chapterId: 'phy-lec-1',
      activeTab: 'formulas',
      sidebarCollapsed: false,
      chaptersCollapsed: false,
      semesterWs26Collapsed: false,
    };
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return fallback;
      }
      const merged = {
        subjectId:
          typeof parsed.subjectId === 'string' && parsed.subjectId
            ? parsed.subjectId
            : fallback.subjectId,
        chapterId:
          typeof parsed.chapterId === 'string' && parsed.chapterId
            ? parsed.chapterId
            : fallback.chapterId,
        activeTab: VALID_TABS.has(parsed.activeTab) ? parsed.activeTab : fallback.activeTab,
        sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
        chaptersCollapsed: Boolean(parsed.chaptersCollapsed),
        semesterWs26Collapsed: Boolean(parsed.semesterWs26Collapsed),
      };
      return merged;
    } catch {
      return fallback;
    }
  }

  saveNavState() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(this.state));
    } catch {
      // ignore storage errors
    }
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

    this.dataManager.setOnCloudSyncUpdate(() => this.updateCloudStatusDisplay());
    this.bindEvents();
    this.applySidebarState({ notifyResize: false });
    this.applySemesterWs26State();
    this.applyChapterNavState();
    this.syncStaticI18n();
    this.syncCloudConfigUI();
    if (!this.dataManager.getSubject(this.state.subjectId)) {
      this.state.subjectId = 'physics';
      this.state.chapterId = null;
    }
    this.selectSubject(this.state.subjectId, this.state.chapterId);

    // Non-blocking Startup Auto-Pull + Smart Merge when enabled & configured
    const cfg = this.dataManager.getCloudConfig();
    if (cfg.autoPull && cfg.backendUrl && cfg.pin) {
      this.runBackgroundCloudPull();
    }
  }

  /**
   * Switch global language (EN <-> VI), save to localStorage, update all UI
   * labels, Quiz views, and re-render KaTeX formulas.
   */
  applyLanguage(lang) {
    setLang(lang);
    this.syncStaticI18n();
    this.updateModeTabLabels();
    this.renderChapterList();
    // Preserve active Quiz / Flashcards / Process Builder state — only re-render text & KaTeX
    this.renderActiveChapter({ preserveQuizState: true });

    // Re-render Random Practice and Mock Exam in place without losing state
    this.randomPractice.refreshLanguage();
    this.mockExam.refreshLanguage();

    // Guarantee KaTeX re-renders cleanly across the active workspace
    renderMath(document.querySelector('.main-content'));
  }

  syncStaticI18n() {
    const lang = getLang();
    document.documentElement.lang = lang;

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      const active = btn.dataset.lang === lang;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (!key) return;
      const translated = t(key);
      if (translated && translated !== key) {
        el.textContent = translated;
      }
    });

    if (this.cloudUrlInput) {
      this.cloudUrlInput.placeholder = t('cloudUrlPlaceholder');
    }
    if (this.cloudPinInput) {
      this.cloudPinInput.placeholder = t('cloudPinPlaceholder');
    }
    if (this.reportMessageInput) {
      this.reportMessageInput.placeholder = t('reportMessagePlaceholder');
    }
    if (this.btnReportIssue) {
      this.btnReportIssue.title = t('reportIssueTitle');
    }
    if (this.btnCloseSidebar) {
      const closeLabel = t('closeSidebarLabel');
      this.btnCloseSidebar.setAttribute('aria-label', closeLabel);
      this.btnCloseSidebar.title = closeLabel;
    }
    if (this.btnReopenSidebar) {
      const openLabel = t('openSidebarLabel');
      this.btnReopenSidebar.setAttribute('aria-label', openLabel);
      this.btnReopenSidebar.title = openLabel;
    }
    this.applyChapterNavState();
    this.updateCloudStatusDisplay();
    this.updateDrawerChromeI18n();
    if (this.shortcutsOpen) this.renderShortcutsPopover();
    if (this.drawerState.open) this.renderFormulaDrawerBody();
  }

  bindEvents() {
    // Language Switcher (EN / VI) — Sidebar & Mobile Topbar
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.lang !== getLang()) {
          this.applyLanguage(btn.dataset.lang);
        }
      });
    });

    // Semester accordion (Winter Semester 2026): collapse/expand
    if (this.btnToggleSemesterWs26) {
      this.btnToggleSemesterWs26.addEventListener('click', () => {
        this.setSemesterWs26Collapsed(!this.state.semesterWs26Collapsed);
      });
    }

    // Subject switcher buttons
    document.querySelectorAll('.subject-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectSubject(btn.dataset.subject);
        this.closeMobileSidebar();
      });
    });

    // Studio Mode Tabs (Formulas / Lab / Random Exercises / Mock Exam)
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
      this.showToast(reviewed ? t('toastChapterMarked') : t('toastChapterCleared'));
    });

    // Mark All Exercises Done (Formula Vault toolbar)
    if (this.btnMarkAllExercisesDone) {
      this.btnMarkAllExercisesDone.addEventListener('click', () => {
        this.handleToggleMarkAllChapterExercises();
      });
    }

    // Chapter Navigator: collapse/expand
    if (this.btnToggleChapterNav) {
      this.btnToggleChapterNav.addEventListener('click', () => {
        this.setChaptersCollapsed(!this.state.chaptersCollapsed);
      });
    }

    // Saved Exercises sidebar shortcut -> Random Exercises in Saved mode
    document.getElementById('btn-saved-shortcut').addEventListener('click', () => {
      if (this.dataManager.isMockExamChapter(this.state.chapterId)) {
        this.state.chapterId = this.dataManager.getSummaryChapterId(this.state.subjectId);
        this.saveNavState();
        this.renderChapterList();
        this.renderActiveChapter({ preserveQuizState: true });
      }
      this.switchTab('random-practice');
      this.randomPractice.enterSavedReviewMode(this.state.subjectId, this.state.chapterId);
      this.refreshProgressUI();
      this.closeMobileSidebar();
    });

    // Review Mistakes sidebar shortcut -> Random Exercises in Review Mistakes mode
    document.getElementById('btn-review-wrong-shortcut').addEventListener('click', () => {
      if (this.dataManager.isMockExamChapter(this.state.chapterId)) {
        this.state.chapterId = this.dataManager.getSummaryChapterId(this.state.subjectId);
        this.saveNavState();
        this.renderChapterList();
        this.renderActiveChapter({ preserveQuizState: true });
      }
      this.switchTab('random-practice');
      this.randomPractice.enterWrongReviewMode(this.state.subjectId, this.state.chapterId);
      this.refreshProgressUI();
      this.closeMobileSidebar();
    });

    // Sidebar Toggle (Desktop collapse + Mobile drawer)
    document.getElementById('btn-open-sidebar').addEventListener('click', () => {
      this.sidebar.classList.add('open');
      this.backdrop.classList.add('visible');
    });
    if (this.btnCloseSidebar) {
      this.btnCloseSidebar.addEventListener('click', () => {
        if (window.innerWidth <= 900) {
          this.closeMobileSidebar();
        } else {
          this.setSidebarCollapsed(true);
        }
      });
    }
    if (this.btnReopenSidebar) {
      this.btnReopenSidebar.addEventListener('click', () => {
        if (window.innerWidth <= 900) {
          this.sidebar.classList.add('open');
          this.backdrop.classList.add('visible');
        } else {
          this.setSidebarCollapsed(false);
        }
      });
    }
    this.backdrop.addEventListener('click', () => this.closeMobileSidebar());

    // Cloud Run Sync Modal
    const openModal = () => this.openJsonModal();
    document.getElementById('btn-open-json-modal').addEventListener('click', openModal);
    document.getElementById('btn-mobile-json').addEventListener('click', openModal);
    document.getElementById('btn-close-json-modal').addEventListener('click', () => this.closeJsonModal());
    document.getElementById('btn-cancel-cloud').addEventListener('click', () => this.closeJsonModal());

    // Eye button to show/hide Personal PIN
    document.getElementById('btn-toggle-pin-vis').addEventListener('click', (e) => {
      const isPassword = this.cloudPinInput.type === 'password';
      this.cloudPinInput.type = isPassword ? 'text' : 'password';
      e.currentTarget.textContent = isPassword ? '🙈' : '👁';
    });

    // Auto-Pull & Auto-Push toggles persist immediately
    const persistCloudToggles = () => {
      this.dataManager.saveCloudConfig({
        backendUrl: this.cloudUrlInput.value,
        pin: this.cloudPinInput.value,
        autoPull: this.cloudAutoPullToggle.checked,
        autoPush: this.cloudAutoPushToggle.checked,
      });
      this.updateCloudStatusDisplay();
    };
    this.cloudAutoPullToggle.addEventListener('change', persistCloudToggles);
    this.cloudAutoPushToggle.addEventListener('change', persistCloudToggles);

    // Save Config button
    document.getElementById('btn-cloud-save-config').addEventListener('click', () => {
      this.dataManager.saveCloudConfig({
        backendUrl: this.cloudUrlInput.value,
        pin: this.cloudPinInput.value,
        autoPull: this.cloudAutoPullToggle.checked,
        autoPush: this.cloudAutoPushToggle.checked,
      });
      this.syncCloudConfigUI();
      this.setCloudFeedback(t('cloudConfigSaved'), 'success');
      this.showToast(t('cloudConfigSaved'));
    });

    // Clear Config button
    document.getElementById('btn-cloud-clear').addEventListener('click', () => {
      this.dataManager.clearCloudConfig();
      this.syncCloudConfigUI();
      this.setCloudFeedback(t('cloudCleared'), 'success');
      this.showToast(t('cloudCleared'));
    });

    // Push to Cloud
    this.btnCloudPush.addEventListener('click', () => this.runCloudPush());

    // Pull from Cloud (Smart Merge)
    this.btnCloudPull.addEventListener('click', () => this.runCloudPull());

    // Visibility Auto-Pull (60-second cooldown after last successful sync)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      const cfg = this.dataManager.getCloudConfig();
      if (!cfg.autoPull || !cfg.backendUrl || !cfg.pin) return;
      if (Date.now() - this.dataManager.getLastSyncSuccessAt() < 60_000) return;
      this.runBackgroundCloudPull();
    });

    this.jsonModal.addEventListener('click', (e) => {
      if (e.target === this.jsonModal) this.closeJsonModal();
    });

    // Formula / Glossary Quick-Ref Drawer events
    if (this.btnOpenFormulaDrawer) {
      this.btnOpenFormulaDrawer.addEventListener('click', () => this.toggleFormulaDrawer());
    }
    if (this.btnCloseFormulaDrawer) {
      this.btnCloseFormulaDrawer.addEventListener('click', () => this.closeFormulaDrawer());
    }
    if (this.formulaDrawerBackdrop) {
      this.formulaDrawerBackdrop.addEventListener('click', () => this.closeFormulaDrawer());
    }
    if (this.formulaDrawerSearch) {
      this.formulaDrawerSearch.addEventListener('input', (e) => {
        this.drawerState.query = e.target.value;
        this.renderFormulaDrawerBody();
      });
    }
    document.querySelectorAll('[data-drawer-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextScope = btn.dataset.drawerScope === 'all' ? 'all' : 'chapter';
        if (this.drawerState.scope === nextScope) return;
        this.drawerState.scope = nextScope;
        this.syncDrawerScopeButtons();
        this.renderFormulaDrawerBody();
      });
    });

    // Keyboard Shortcuts Help Popover events
    if (this.btnShortcutsHelp) {
      this.btnShortcutsHelp.addEventListener('click', () => this.toggleShortcutsPopover());
    }
    if (this.btnCloseShortcuts) {
      this.btnCloseShortcuts.addEventListener('click', () => this.closeShortcutsPopover());
    }

    // Quick Report Issue Popover events
    if (this.btnReportIssue) {
      this.btnReportIssue.addEventListener('click', () => this.toggleReportIssuePopover());
    }
    if (this.btnCloseReportIssue) {
      this.btnCloseReportIssue.addEventListener('click', () => this.closeReportIssuePopover());
    }
    if (this.reportForm) {
      this.reportForm.addEventListener('submit', (e) => this.handleReportIssueSubmit(e));
    }

    // Global Keyboard Shortcuts
    window.addEventListener('keydown', (e) => this.handleGlobalKeydown(e));
  }

  closeMobileSidebar() {
    this.sidebar.classList.remove('open');
    this.backdrop.classList.remove('visible');
  }

  applySidebarState({ notifyResize = true } = {}) {
    if (!this.appShell) return;
    this.appShell.classList.toggle('sidebar-collapsed', Boolean(this.state.sidebarCollapsed));
    if (notifyResize) {
      setTimeout(() => window.dispatchEvent(new Event('resize')), 280);
    }
  }

  setSidebarCollapsed(collapsed) {
    this.state.sidebarCollapsed = Boolean(collapsed);
    this.saveNavState();
    this.applySidebarState({ notifyResize: true });
  }

  applySemesterWs26State() {
    if (!this.semesterWs26Group) return;
    const collapsed = Boolean(this.state.semesterWs26Collapsed);
    this.semesterWs26Group.classList.toggle('collapsed', collapsed);
    if (this.btnToggleSemesterWs26) {
      this.btnToggleSemesterWs26.setAttribute('aria-expanded', String(!collapsed));
    }
  }

  setSemesterWs26Collapsed(collapsed) {
    this.state.semesterWs26Collapsed = Boolean(collapsed);
    this.saveNavState();
    this.applySemesterWs26State();
  }

  applyChapterNavState() {
    if (!this.chapterNavPanel) return;
    const collapsed = Boolean(this.state.chaptersCollapsed);
    this.chapterNavPanel.classList.toggle('collapsed', collapsed);
    if (this.btnToggleChapterNav) {
      this.btnToggleChapterNav.setAttribute('aria-expanded', String(!collapsed));
    }
    if (this.chapterNavToggleLabel) {
      this.chapterNavToggleLabel.textContent = collapsed
        ? t('expandChapters')
        : t('collapseChapters');
    }
    this.updateChapterNavActiveCrumb();
  }

  setChaptersCollapsed(collapsed) {
    this.state.chaptersCollapsed = Boolean(collapsed);
    this.saveNavState();
    this.applyChapterNavState();
  }

  updateChapterNavActiveCrumb() {
    if (!this.chapterNavActiveCrumb) return;
    const collapsed = Boolean(this.state.chaptersCollapsed);
    this.chapterNavActiveCrumb.hidden = !collapsed;
    if (!collapsed) return;

    const subject = this.dataManager.getSubject(this.state.subjectId);
    if (!subject) {
      this.chapterNavActiveCrumb.textContent = '';
      return;
    }
    if (this.dataManager.isMockExamChapter(this.state.chapterId)) {
      this.chapterNavActiveCrumb.textContent = `⏱ ${t('mockExamChapterTitle')}`;
    } else if (this.dataManager.isSummaryChapter(this.state.chapterId)) {
      this.chapterNavActiveCrumb.textContent = `✦ ${t('summaryChapterTitle')}`;
    } else {
      const ch = this.dataManager.getChapter(this.state.subjectId, this.state.chapterId);
      this.chapterNavActiveCrumb.textContent = ch ? loc(ch, 'title') : '';
    }
  }

  /* ==================== NAVIGATION ==================== */

  resolveValidChapterId(subject, preferredChapterId = null) {
    if (!subject) return null;
    const summaryId = this.dataManager.getSummaryChapterId(subject.id);
    const mockExamId = this.dataManager.getMockExamChapterId(subject.id);

    if (preferredChapterId === summaryId || preferredChapterId === mockExamId) {
      return preferredChapterId;
    }
    if (preferredChapterId && subject.chapters.some((c) => c.id === preferredChapterId)) {
      return preferredChapterId;
    }
    return subject.chapters[0] ? subject.chapters[0].id : summaryId;
  }

  selectSubject(subjectId, preferredChapterId = null) {
    const subject = this.dataManager.getSubject(subjectId);
    if (!subject) return;

    const subjectChanged = this.state.subjectId !== subjectId;
    if (subjectChanged) {
      this.mockExam.stopTimer();
    }

    this.state.subjectId = subjectId;
    document.body.setAttribute('data-subject', subjectId);

    // Process Builder tab only exists for English for Engineering
    if (subjectId !== 'english_eng' && this.state.activeTab === 'process') {
      this.state.activeTab = 'formulas';
    }

    // Update active subject button
    document.querySelectorAll('.subject-btn').forEach((btn) => {
      const active = btn.dataset.subject === subjectId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    this.state.chapterId = this.resolveValidChapterId(subject, preferredChapterId);
    this.eenState.selectedProcessTaskIdx = 0;
    this.saveNavState();

    this.renderChapterList();
    this.updateModeTabLabels();
    this.renderActiveChapter({ preserveQuizState: false });
  }

  updateModeTabLabels() {
    const isEen = this.state.subjectId === 'english_eng';
    const isMockExam = this.dataManager.isMockExamChapter(this.state.chapterId);
    const tab1 = document.getElementById('tab-btn-1');
    const tab2 = document.getElementById('tab-btn-2');
    const tab4 = document.getElementById('tab-btn-4');

    if (this.modeTabsEl) {
      this.modeTabsEl.hidden = isMockExam;
    }

    if (tab1) {
      tab1.querySelector('.tab-icon').textContent = isEen ? 'Aa' : '∑';
      tab1.querySelector('.tab-label').textContent = isEen ? t('tabGlossary') : t('tabFormulas');
    }
    if (tab2) {
      tab2.hidden = !isEen;
      tab2.querySelector('.tab-icon').textContent = '⇄';
      tab2.querySelector('.tab-label').textContent = t('tabProcess');
    }
    if (tab4) {
      tab4.querySelector('.tab-label').textContent = t('tabRandom');
    }

    this.stemFormulaView.hidden = isEen;
    this.eenGlossaryView.hidden = !isEen;
    this.eenProcessView.hidden = !isEen;
    this.updateDrawerChromeI18n();
  }

  selectChapter(chapterId) {
    if (
      this.state.chapterId !== chapterId &&
      this.dataManager.isMockExamChapter(this.state.chapterId)
    ) {
      this.mockExam.stopTimer();
    }
    this.state.chapterId = chapterId;
    this.eenState.flashcardIndex = 0;
    this.eenState.flashcardFlipped = false;
    this.eenState.selectedProcessTaskIdx = 0;
    this.saveNavState();
    this.updateModeTabLabels();
    this.renderChapterList();
    this.renderActiveChapter({ preserveQuizState: false });
    this.closeMobileSidebar();
  }

  applyActivePanelVisibility({ triggerTabEffects = true } = {}) {
    const isMockExam = this.dataManager.isMockExamChapter(this.state.chapterId);
    if (this.modeTabsEl) {
      this.modeTabsEl.hidden = isMockExam;
    }

    if (isMockExam) {
      this.randomPractice.stopQuestionTimer();
      document.querySelectorAll('.tab-panel').forEach((panel) => {
        panel.classList.toggle('active', panel.id === 'panel-mock-exam');
      });
      return;
    }

    let safeTab = VALID_TABS.has(this.state.activeTab) ? this.state.activeTab : 'formulas';
    if (safeTab === 'process' && this.state.subjectId !== 'english_eng') {
      safeTab = 'formulas';
    }
    this.state.activeTab = safeTab;

    document.querySelectorAll('.mode-tab').forEach((btn) => {
      const active = btn.dataset.tab === safeTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `panel-${safeTab}`);
    });

    if (!triggerTabEffects) return;

    const isEen = this.state.subjectId === 'english_eng';
    if (safeTab !== 'random-practice') {
      this.randomPractice.stopQuestionTimer();
    }

    if (safeTab === 'formulas') {
      renderMath(isEen ? this.eenGlossaryView : this.formulaGridEl);
    } else if (safeTab === 'process' && isEen) {
      const isSummary = this.dataManager.isSummaryChapter(this.state.chapterId);
      const chapter = isSummary
        ? null
        : this.dataManager.getChapter(this.state.subjectId, this.state.chapterId);
      this.renderEenProcessBuilder(chapter, { isSummary });
    } else if (safeTab === 'random-practice') {
      this.randomPractice.setContext(this.state.subjectId, this.state.chapterId, {
        reshuffle: false,
      });
    }
  }

  switchTab(tabName) {
    if (this.dataManager.isMockExamChapter(this.state.chapterId)) return;
    let safeTab = VALID_TABS.has(tabName) ? tabName : 'formulas';
    if (safeTab === 'process' && this.state.subjectId !== 'english_eng') {
      safeTab = 'formulas';
    }
    this.state.activeTab = safeTab;
    this.saveNavState();
    this.applyActivePanelVisibility({ triggerTabEffects: true });
  }

  /* ==================== RENDERING ==================== */

  /**
   * Re-render the entire workspace cleanly from current state and progress
   * (called after Cloud Pull / Auto-Pull and full state refreshes).
   * Preserves in-progress Random Exercises state so tab switching never reshuffles.
   */
  renderAll() {
    this.syncStaticI18n();
    this.updateCloudStatusDisplay();

    if (!this.dataManager.getSubject(this.state.subjectId)) {
      this.state.subjectId = 'physics';
      this.state.chapterId = null;
    }

    const subject = this.dataManager.getSubject(this.state.subjectId);
    this.state.chapterId = this.resolveValidChapterId(subject, this.state.chapterId);
    this.saveNavState();

    document.body.setAttribute('data-subject', this.state.subjectId);
    document.querySelectorAll('.subject-btn').forEach((btn) => {
      const active = btn.dataset.subject === this.state.subjectId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    this.updateModeTabLabels();
    this.renderChapterList();
    this.renderActiveChapter({ preserveQuizState: true });

    if (this.dataManager.isMockExamChapter(this.state.chapterId)) {
      this.mockExam.refreshLanguage();
    } else if (this.state.activeTab === 'random-practice') {
      this.randomPractice.refreshLanguage();
    }

    this.refreshProgressUI();
    renderMath(document.querySelector('.main-content'));
  }

  renderChapterList() {
    const subject = this.dataManager.getSubject(this.state.subjectId);
    if (!subject) return;

    if (this.chapterNavSubjectBadge) {
      this.chapterNavSubjectBadge.textContent = loc(subject, 'name');
    }

    this.chapterListEl.innerHTML = '';

    // 1. Regular curriculum chapters (spacious responsive grid)
    subject.chapters.forEach((chapter) => {
      const btn = document.createElement('button');
      btn.className = `chapter-item${chapter.id === this.state.chapterId ? ' active' : ''}`;
      btn.dataset.chapterId = chapter.id;
      const stats = this.dataManager.getChapterQuestionStats(chapter);
      const reviewed = this.dataManager.isChapterReviewed(chapter.id);

      btn.innerHTML = `
        <span class="chapter-item-title">${escapeHtml(loc(chapter, 'title'))}</span>
        <span class="chapter-item-meta">
          <span>${t('quizCount', { solved: stats.solved, total: stats.total })}</span>
          ${reviewed ? `<span class="chapter-check">${t('reviewedBadge')}</span>` : `<span>${t('openBadge')}</span>`}
        </span>
      `;
      btn.addEventListener('click', () => this.selectChapter(chapter.id));
      this.chapterListEl.appendChild(btn);
    });

    // 2 & 3. Distinct Special Cards Row: Summary & Review + Mock Exam
    const specialContainer = this.chapterSpecialListEl || this.chapterListEl;
    if (this.chapterSpecialListEl) {
      this.chapterSpecialListEl.innerHTML = '';
    }

    const summaryId = this.dataManager.getSummaryChapterId(subject.id);
    const subjStats = this.dataManager.getSubjectQuestionStats(subject.id);
    const summaryBtn = document.createElement('button');
    summaryBtn.className = `chapter-item virtual-chapter summary-chapter${summaryId === this.state.chapterId ? ' active' : ''}`;
    summaryBtn.dataset.chapterId = summaryId;
    summaryBtn.innerHTML = `
      <span class="chapter-item-title"><span class="chapter-virtual-icon" aria-hidden="true">✦</span> ${escapeHtml(t('summaryChapterTitle'))}</span>
      <span class="chapter-item-meta">
        <span>${t('quizCount', { solved: subjStats.solved, total: subjStats.total })}</span>
        <span class="chapter-virtual-tag">${t('summaryChapterBadge')}</span>
      </span>
    `;
    summaryBtn.addEventListener('click', () => this.selectChapter(summaryId));
    specialContainer.appendChild(summaryBtn);

    const mockExamId = this.dataManager.getMockExamChapterId(subject.id);
    const mockCfg = this.mockExam.getExamConfig(subject.id);
    const mockPoolLen = this.dataManager.getMockExamPool(subject.id).length;
    const mockCount = Math.min(mockCfg.count, mockPoolLen);
    const mockDone = this.dataManager.isMockExamCompleted(subject.id);

    const mockBtn = document.createElement('button');
    mockBtn.className = `chapter-item virtual-chapter mock-exam-chapter${mockExamId === this.state.chapterId ? ' active' : ''}`;
    mockBtn.dataset.chapterId = mockExamId;
    mockBtn.innerHTML = `
      <span class="chapter-item-title"><span class="chapter-virtual-icon" aria-hidden="true">⏱</span> ${escapeHtml(t('mockExamChapterTitle'))}</span>
      <span class="chapter-item-meta">
        <span>${t('mockQuestionsCount', { n: mockCount })} · ${t('mockMinutes', { m: mockCfg.minutes })}</span>
        ${mockDone ? `<span class="chapter-check">${t('mockCompletedBadge')}</span>` : `<span class="mock-pending-badge">${t('mockNotTakenBadge')}</span>`}
      </span>
    `;
    mockBtn.addEventListener('click', () => this.selectChapter(mockExamId));
    specialContainer.appendChild(mockBtn);

    this.updateChapterNavActiveCrumb();
    this.refreshProgressUI();
  }

  renderActiveChapter({ preserveQuizState = false } = {}) {
    const subject = this.dataManager.getSubject(this.state.subjectId);
    if (!subject) return;

    this.subjectCodePill.textContent = subject.code;
    this.subjectNameCrumb.textContent = loc(subject, 'name');

    // Special Case 1: Mock Exam standalone view
    if (this.dataManager.isMockExamChapter(this.state.chapterId)) {
      this.chapterTitleEl.textContent = `${t('mockExamChapterTitle')} — ${loc(subject, 'name')}`;
      this.chapterSummaryEl.textContent = t('mockExamChapterDesc');
      this.applyActivePanelVisibility({ triggerTabEffects: false });
      this.mockExam.setSubject(subject.id);
      return;
    }

    // Special Case 2: Virtual Summary & Review chapter vs Regular chapter
    const isSummary = this.dataManager.isSummaryChapter(this.state.chapterId);
    const chapter = isSummary
      ? null
      : this.dataManager.getChapter(this.state.subjectId, this.state.chapterId);
    if (!isSummary && !chapter) return;

    if (isSummary) {
      this.chapterTitleEl.textContent = t('summaryChapterTitle');
      this.chapterSummaryEl.textContent = t('summaryChapterDesc');
    } else {
      this.chapterTitleEl.textContent = loc(chapter, 'title');
      this.chapterSummaryEl.textContent = loc(chapter, 'summary') || '';
    }
    renderMath(this.chapterTitleEl);
    renderMath(this.chapterSummaryEl);

    if (subject.id === 'english_eng') {
      this.renderEenGlossary(chapter, { isSummary });
      this.renderEenProcessBuilder(chapter, { isSummary });
    } else {
      this.renderFormulas(chapter, { isSummary });
      this.updateChapterReviewedButton();
      this.updateMarkAllDoneButton();
    }

    this.applyActivePanelVisibility({ triggerTabEffects: false });

    // Preserve active Random Exercises state across Cloud Pull / language toggle;
    // when changing chapters, restore from sessionCache or initialize without forced reshuffle
    if (!preserveQuizState) {
      this.randomPractice.setContext(subject.id, this.state.chapterId, { reshuffle: false });
    }
    if (this.drawerState.open) {
      this.renderFormulaDrawerBody();
    }
  }

  /* ==================== ENGLISH FOR ENGINEERING: AREA 1 (GLOSSARY & FLASHCARDS) ==================== */

  getFilteredEenVocab(currentChapter, { isSummary = false } = {}) {
    const subject = this.dataManager.getSubject('english_eng');
    const useAll = isSummary || this.eenState.sessionScope === 'all';
    const sourceChapters =
      useAll && subject ? subject.chapters : currentChapter ? [currentChapter] : [];

    const q = this.eenState.searchQuery.trim().toLowerCase();
    const list = [];

    for (const ch of sourceChapters) {
      for (const item of ch.vocabulary || []) {
        const status = this.dataManager.getVocabStatus(item.id);
        const saved = this.dataManager.isVocabSaved(item.id);
        if (this.eenState.masteryFilter === 'mastered' && status !== 'mastered') continue;
        if (this.eenState.masteryFilter === 'review' && status !== 'review') continue;
        if (this.eenState.masteryFilter === 'bookmarked' && !saved) continue;

        if (q) {
          const hay = [
            item.term,
            item.pos,
            item.definition,
            item.definition_vi || '',
            item.example,
            ...(item.conditionKeywords || []),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) continue;
        }
        list.push({ ...item, sessionTitle: loc(ch, 'title'), _chapterObj: ch, status, saved });
      }
    }
    return list;
  }

  renderEenGlossary(chapter, { isSummary = false } = {}) {
    const reviewed = !isSummary && this.dataManager.isChapterReviewed(this.state.chapterId);
    const stats = !isSummary && chapter ? this.dataManager.getChapterQuestionStats(chapter) : { solved: 0, total: 0 };
    const allSolved = !isSummary && chapter && stats.total > 0 && this.dataManager.areAllChapterQuestionsSolved(chapter);

    this.eenGlossaryView.innerHTML = `
      <div class="een-toolbar">
        <div class="een-filters">
          <input
            id="een-vocab-search"
            class="input-text een-search-input"
            type="text"
            placeholder="${t('searchVocabPlaceholder')}"
            value="${escapeHtml(this.eenState.searchQuery)}"
          />
          ${
            !isSummary
              ? `
                <select id="een-session-scope" class="input-select" style="width:auto">
                  <option value="current" ${this.eenState.sessionScope === 'current' ? 'selected' : ''}>${t('currentSession')}</option>
                  <option value="all" ${this.eenState.sessionScope === 'all' ? 'selected' : ''}>${t('allSessions')}</option>
                </select>
              `
              : ''
          }
          <select id="een-mastery-filter" class="input-select" style="width:auto">
            <option value="all" ${this.eenState.masteryFilter === 'all' ? 'selected' : ''}>${t('allStatus')}</option>
            <option value="bookmarked" ${this.eenState.masteryFilter === 'bookmarked' ? 'selected' : ''}>${t('statusBookmarked')}</option>
            <option value="mastered" ${this.eenState.masteryFilter === 'mastered' ? 'selected' : ''}>${t('statusMastered')}</option>
            <option value="review" ${this.eenState.masteryFilter === 'review' ? 'selected' : ''}>${t('statusReview')}</option>
          </select>
        </div>

        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <div class="quiz-mode-pills">
            <button id="een-view-glossary" class="pill-toggle ${this.eenState.viewMode === 'glossary' ? 'active' : ''}">
              ${t('glossaryMode')}
            </button>
            <button id="een-view-flashcards" class="pill-toggle ${this.eenState.viewMode === 'flashcards' ? 'active' : ''}">
              ${t('flashcardsMode')}
            </button>
          </div>
          ${
            !isSummary && stats.total > 0
              ? `
                <button id="een-btn-mark-all-exercises-done" class="btn btn-secondary btn-mark-all-done ${allSolved ? 'completed' : ''}">
                  ${allSolved ? t('allDoneBadgeBtn', { n: stats.total }) : t('markAllDoneBtn')}
                </button>
              `
              : ''
          }
          ${
            !isSummary
              ? `
                <button id="een-btn-session-done" class="btn btn-secondary ${reviewed ? 'completed' : ''}">
                  ${reviewed ? t('sessionReviewed') : t('markSessionReviewed')}
                </button>
              `
              : ''
          }
        </div>
      </div>

      <div id="een-vocab-body"></div>
    `;

    // Bind toolbar events
    document.getElementById('een-vocab-search').addEventListener('input', (e) => {
      this.eenState.searchQuery = e.target.value;
      this.eenState.flashcardIndex = 0;
      this.eenState.flashcardFlipped = false;
      this.renderEenVocabBody(chapter, { isSummary });
    });

    const scopeEl = document.getElementById('een-session-scope');
    if (scopeEl) {
      scopeEl.addEventListener('change', (e) => {
        this.eenState.sessionScope = e.target.value;
        this.eenState.flashcardIndex = 0;
        this.eenState.flashcardFlipped = false;
        this.renderEenVocabBody(chapter, { isSummary });
      });
    }

    document.getElementById('een-mastery-filter').addEventListener('change', (e) => {
      this.eenState.masteryFilter = e.target.value;
      this.eenState.flashcardIndex = 0;
      this.eenState.flashcardFlipped = false;
      this.renderEenVocabBody(chapter, { isSummary });
    });

    document.getElementById('een-view-glossary').addEventListener('click', () => {
      this.eenState.viewMode = 'glossary';
      this.renderEenGlossary(chapter, { isSummary });
    });

    document.getElementById('een-view-flashcards').addEventListener('click', () => {
      this.eenState.viewMode = 'flashcards';
      this.eenState.flashcardFlipped = false;
      this.renderEenGlossary(chapter, { isSummary });
    });

    const eenMarkAllBtn = document.getElementById('een-btn-mark-all-exercises-done');
    if (eenMarkAllBtn) {
      eenMarkAllBtn.addEventListener('click', () => {
        this.handleToggleMarkAllChapterExercises();
      });
    }

    const sessionDoneBtn = document.getElementById('een-btn-session-done');
    if (sessionDoneBtn) {
      sessionDoneBtn.addEventListener('click', () => {
        const isNowReviewed = this.dataManager.toggleChapterReviewed(this.state.chapterId);
        this.refreshProgressUI();
        this.renderEenGlossary(chapter, { isSummary });
        this.showToast(isNowReviewed ? t('toastSessionMarked') : t('toastSessionCleared'));
      });
    }

    this.renderEenVocabBody(chapter, { isSummary });
  }

  renderEenVocabBody(chapter, { isSummary = false } = {}) {
    const bodyEl = document.getElementById('een-vocab-body');
    if (!bodyEl) return;

    const items = this.getFilteredEenVocab(chapter, { isSummary });

    if (items.length === 0) {
      bodyEl.innerHTML = `
        <div class="empty-state">
          <h3>${t('noVocabTitle')}</h3>
          <p>${t('noVocabDesc')}</p>
        </div>
      `;
      return;
    }

    if (this.eenState.viewMode === 'flashcards') {
      if (this.eenState.flashcardIndex >= items.length) this.eenState.flashcardIndex = 0;
      const card = items[this.eenState.flashcardIndex];
      const kwHtml = (card.conditionKeywords || [])
        .map((k) => `<span class="keyword-chip">${escapeHtml(k)}</span>`)
        .join('');
      const sourceBadgeHtml =
        isSummary && card.sessionTitle
          ? `<span class="pill formula-source-badge">${escapeHtml(card.sessionTitle)}</span>`
          : '';

      const bookmarkBtnHtml = `
        <button
          type="button"
          class="bookmark-btn vocab-bookmark-btn ${card.saved ? 'saved' : ''}"
          data-vocab-bookmark="${escapeHtml(card.id)}"
          aria-pressed="${card.saved ? 'true' : 'false'}"
          title="${escapeHtml(card.saved ? t('unbookmarkVocabTitle') : t('bookmarkVocabTitle'))}"
        >
          <span class="bookmark-star" aria-hidden="true">${card.saved ? '★' : '☆'}</span>
        </button>
      `;

      bodyEl.innerHTML = `
        <div class="flashcard-stage">
          <div class="flashcard-nav">
            <span class="mono-stat">${t('cardCounter', { cur: this.eenState.flashcardIndex + 1, total: items.length })}</span>
            <span class="muted-label">${t('clickToFlip')}</span>
          </div>

          <div id="een-flashcard-scene" class="flashcard-scene ${this.eenState.flashcardFlipped ? 'flipped' : ''}">
            <div class="flashcard-inner">
              <div class="flashcard-face flashcard-front">
                ${bookmarkBtnHtml}
                ${sourceBadgeHtml}
                <span class="pos-badge">${escapeHtml(card.pos || 'term')}</span>
                <h3>${sanitizeHtml(card.term)}</h3>
                ${kwHtml ? `<div class="keyword-row">${kwHtml}</div>` : ''}
                <span class="muted-label" style="margin-top:8px">${t('tapToReveal')}</span>
              </div>
              <div class="flashcard-face flashcard-back">
                <div class="vocab-card-top">
                  <strong>${sanitizeHtml(card.term)}</strong>
                  <div class="vocab-card-top-meta">
                    <span class="pos-badge">${escapeHtml(card.pos || 'term')}</span>
                    ${bookmarkBtnHtml}
                  </div>
                </div>
                ${sourceBadgeHtml}
                <p class="vocab-def">${sanitizeHtml(loc(card, 'definition'))}</p>
                <p class="vocab-example"><strong>${t('eceExample')}</strong> ${sanitizeHtml(card.example)}</p>
                ${kwHtml ? `<div class="keyword-row"><span class="muted-label" style="font-size:0.75rem">${t('conditionCues')}</span> ${kwHtml}</div>` : ''}
              </div>
            </div>
          </div>

          <div class="flashcard-nav">
            <button id="fc-prev" class="btn btn-secondary">${t('prevBtn')}</button>
            <div style="display:flex; gap:8px;">
              <button class="vocab-status-btn ${card.status === 'mastered' ? 'active-mastered' : ''}" data-fc-status="mastered">
                ${t('btnMastered')}
              </button>
              <button class="vocab-status-btn ${card.status === 'review' ? 'active-review' : ''}" data-fc-status="review">
                ${t('btnReview')}
              </button>
            </div>
            <button id="fc-next" class="btn btn-primary">${t('nextBtn')}</button>
          </div>
        </div>
      `;

      bodyEl.querySelectorAll('[data-vocab-bookmark]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const nowSaved = this.dataManager.toggleSavedVocab(card.id);
          if (!nowSaved && this.eenState.masteryFilter === 'bookmarked') {
            this.eenState.flashcardFlipped = false;
          }
          this.refreshProgressUI();
          this.renderEenVocabBody(chapter, { isSummary });
        });
      });

      document.getElementById('een-flashcard-scene').addEventListener('click', () => {
        this.eenState.flashcardFlipped = !this.eenState.flashcardFlipped;
        document
          .getElementById('een-flashcard-scene')
          .classList.toggle('flipped', this.eenState.flashcardFlipped);
      });

      document.getElementById('fc-prev').addEventListener('click', () => {
        this.eenState.flashcardIndex = (this.eenState.flashcardIndex - 1 + items.length) % items.length;
        this.eenState.flashcardFlipped = false;
        this.renderEenVocabBody(chapter, { isSummary });
      });

      document.getElementById('fc-next').addEventListener('click', () => {
        this.eenState.flashcardIndex = (this.eenState.flashcardIndex + 1) % items.length;
        this.eenState.flashcardFlipped = false;
        this.renderEenVocabBody(chapter, { isSummary });
      });

      bodyEl.querySelectorAll('[data-fc-status]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = btn.dataset.fcStatus;
          const nextStatus = card.status === target ? 'unmarked' : target;
          this.dataManager.setVocabStatus(card.id, nextStatus);
          this.refreshProgressUI();
          this.renderEenVocabBody(chapter, { isSummary });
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
              .map((k) => `<span class="keyword-chip">${escapeHtml(k)}</span>`)
              .join('');
            const statusCls =
              item.status === 'mastered'
                ? 'status-mastered'
                : item.status === 'review'
                ? 'status-review'
                : '';
            const sourceBadge =
              isSummary && item.sessionTitle
                ? `<div class="formula-source-row"><span class="pill formula-source-badge">${escapeHtml(item.sessionTitle)}</span></div>`
                : '';

            return `
              <article class="vocab-card ${statusCls}">
                ${sourceBadge}
                <div class="vocab-card-top">
                  <h3 class="vocab-term">${sanitizeHtml(item.term)}</h3>
                  <div class="vocab-card-top-meta">
                    <span class="pos-badge">${escapeHtml(item.pos || 'term')}</span>
                    <button
                      type="button"
                      class="bookmark-btn vocab-bookmark-btn ${item.saved ? 'saved' : ''}"
                      data-vocab-bookmark="${escapeHtml(item.id)}"
                      aria-pressed="${item.saved ? 'true' : 'false'}"
                      title="${escapeHtml(item.saved ? t('unbookmarkVocabTitle') : t('bookmarkVocabTitle'))}"
                    >
                      <span class="bookmark-star" aria-hidden="true">${item.saved ? '★' : '☆'}</span>
                    </button>
                  </div>
                </div>
                <p class="vocab-def">${sanitizeHtml(loc(item, 'definition'))}</p>
                <p class="vocab-example"><strong>${t('eceExample')}</strong> ${sanitizeHtml(item.example)}</p>
                ${
                  kwHtml
                    ? `<div class="keyword-row"><span class="muted-label" style="font-size:0.75rem">${t('conditionCues')}</span> ${kwHtml}</div>`
                    : ''
                }
                <div class="vocab-actions">
                  <button
                    class="vocab-status-btn ${item.status === 'mastered' ? 'active-mastered' : ''}"
                    data-vocab-id="${item.id}"
                    data-status="mastered"
                  >
                    ${t('btnMastered')}
                  </button>
                  <button
                    class="vocab-status-btn ${item.status === 'review' ? 'active-review' : ''}"
                    data-vocab-id="${item.id}"
                    data-status="review"
                  >
                    ${t('btnReview')}
                  </button>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    `;

    bodyEl.querySelectorAll('[data-vocab-bookmark]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.vocabBookmark;
        this.dataManager.toggleSavedVocab(id);
        this.refreshProgressUI();
        this.renderEenVocabBody(chapter, { isSummary });
      });
    });

    bodyEl.querySelectorAll('[data-vocab-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.vocabId;
        const target = btn.dataset.status;
        const current = this.dataManager.getVocabStatus(id);
        this.dataManager.setVocabStatus(id, current === target ? 'unmarked' : target);
        this.refreshProgressUI();
        this.renderEenVocabBody(chapter, { isSummary });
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

  renderEenProcessBuilder(chapter, { isSummary = false } = {}) {
    let tasks = [];
    if (isSummary) {
      const subject = this.dataManager.getSubject('english_eng');
      for (const ch of subject?.chapters || []) {
        for (const taskItem of ch.processTasks || []) {
          tasks.push({ ...taskItem, _sessionTitle: loc(ch, 'title') });
        }
      }
    } else {
      tasks = chapter?.processTasks || [];
    }

    if (tasks.length === 0) {
      this.eenProcessView.innerHTML = `
        <div class="empty-state">
          <h3>${t('noProcessTitle')}</h3>
          <p>${t('noProcessDesc')}</p>
        </div>
      `;
      return;
    }

    if (this.eenState.selectedProcessTaskIdx >= tasks.length) {
      this.eenState.selectedProcessTaskIdx = 0;
    }
    const task = tasks[this.eenState.selectedProcessTaskIdx] || tasks[0];
    const order = this.getShuffledStepOrder(task);
    const checked = Boolean(this.eenState.processChecked[task.id]);
    const draft = this.eenState.processDrafts[task.id] || '';
    const showModel = Boolean(this.eenState.processShowModel[task.id]);
    const evalRes = this.evaluateProcessParagraph(draft, task.keySpecs || []);
    const allOrderCorrect = order.every((origIdx, pos) => origIdx === pos);
    const passiveNote = evalRes.hasInformalPronoun
      ? t('chkPassivePronoun')
      : evalRes.hasPassive
      ? t('chkPassiveOk')
      : t('chkPassiveNeed');

    const taskPickerHtml =
      tasks.length > 1
        ? `
          <div class="een-exam-bar" style="margin-bottom:18px; max-width:100%;">
            <div class="een-section-pills">
              ${tasks
                .map(
                  (tk, idx) => `
                    <button class="een-sec-pill ${idx === this.eenState.selectedProcessTaskIdx ? 'active' : ''}" data-process-task-idx="${idx}">
                      ${idx + 1}. ${escapeHtml(tk.title)}
                    </button>
                  `
                )
                .join('')}
            </div>
          </div>
        `
        : '';

    this.eenProcessView.innerHTML = `
      ${taskPickerHtml}
      <div class="process-layout">
        <!-- Left: Drag & Drop / Click Sequence Ordering -->
        <section class="process-card">
          <div class="lab-stage-header" style="margin-bottom:0">
            <div>
              <h3>${t('seqHeading', { title: escapeHtml(task.title) })}</h3>
              <p class="muted-label" style="margin-top:4px">${sanitizeHtml(loc(task, 'scenario'))}</p>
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
                    <span class="seq-text">${sanitizeHtml(task.steps[origIdx])}</span>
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
                   ${allOrderCorrect ? t('seqCorrectMsg') : t('seqWrongMsg')}
                 </div>`
              : ''
          }

          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button id="een-btn-check-seq" class="btn btn-primary">${t('checkSequence')}</button>
            <button id="een-btn-shuffle-seq" class="btn btn-secondary">${t('shuffleBtn')}</button>
            <button id="een-btn-solve-seq" class="btn btn-ghost">${t('showCorrectOrder')}</button>
          </div>
        </section>

        <!-- Right: Technical Paragraph Writer & Self-Check Checklist -->
        <section class="process-card">
          <h3>${t('paraHeading')}</h3>
          <p class="muted-label">${t('paraIntro')}</p>

          <div>
            <span class="section-label" style="display:block; margin-bottom:6px">${t('requiredSpecs')}</span>
            <div id="een-spec-chips" class="spec-chips">
              ${(task.keySpecs || [])
                .map(
                  (spec) => `
                    <span class="spec-chip ${evalRes.matchedSpecs.includes(spec) ? 'matched' : ''}">
                      ${evalRes.matchedSpecs.includes(spec) ? '✓ ' : ''}${escapeHtml(spec)}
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
            placeholder="${t('paraPlaceholder')}"
          >${escapeHtml(draft)}</textarea>

          <div id="een-checklist-box" class="checklist-box">
            <div class="checklist-row ${evalRes.connectorsOk ? 'passed' : ''}">
              <span>${evalRes.connectorsOk ? '✓' : '○'}</span>
              <span>${t('chkConnectors', { n: evalRes.foundConnectors.length })}</span>
            </div>
            <div class="checklist-row ${evalRes.passiveOk ? 'passed' : ''}">
              <span>${evalRes.passiveOk ? '✓' : '○'}</span>
              <span>${t('chkPassive', { note: passiveNote })}</span>
            </div>
            <div class="checklist-row ${evalRes.specsOk ? 'passed' : ''}">
              <span>${evalRes.specsOk ? '✓' : '○'}</span>
              <span>${t('chkSpecs', { m: evalRes.matchedSpecs.length, t: (task.keySpecs || []).length })}</span>
            </div>
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button id="een-btn-toggle-model" class="btn btn-secondary">
              ${showModel ? t('hideModelPara') : t('showModelPara')}
            </button>
          </div>

          ${
            showModel
              ? `<div class="model-answer-box">
                   <strong style="color:var(--accent); display:block; margin-bottom:4px;">${t('modelDescLabel')}</strong>
                   ${escapeHtml(task.modelParagraph || '')}
                 </div>`
              : ''
          }
        </section>
      </div>
    `;

    // Task selector buttons (when Summary & Review aggregates multiple process tasks)
    this.eenProcessView.querySelectorAll('[data-process-task-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.eenState.selectedProcessTaskIdx = parseInt(btn.dataset.processTaskIdx, 10) || 0;
        this.renderEenProcessBuilder(chapter, { isSummary });
      });
    });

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
          this.renderEenProcessBuilder(chapter, { isSummary });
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
          this.renderEenProcessBuilder(chapter, { isSummary });
        }
      });
    });

    this.eenProcessView.querySelectorAll('[data-move-down]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pos = parseInt(btn.dataset.moveDown, 10);
        if (pos < order.length - 1) {
          [order[pos], order[pos + 1]] = [order[pos + 1], order[pos]];
          this.eenState.processChecked[task.id] = false;
          this.renderEenProcessBuilder(chapter, { isSummary });
        }
      });
    });

    document.getElementById('een-btn-check-seq').addEventListener('click', () => {
      this.eenState.processChecked[task.id] = true;
      if (order.every((origIdx, pos) => origIdx === pos)) {
        this.dataManager.markProcessTaskCompleted(task.id);
        this.refreshProgressUI();
        this.showToast(t('toastProcessVerified'));
      }
      this.renderEenProcessBuilder(chapter, { isSummary });
    });

    document.getElementById('een-btn-shuffle-seq').addEventListener('click', () => {
      delete this.eenState.processOrders[task.id];
      this.eenState.processChecked[task.id] = false;
      this.renderEenProcessBuilder(chapter, { isSummary });
    });

    document.getElementById('een-btn-solve-seq').addEventListener('click', () => {
      this.eenState.processOrders[task.id] = task.steps.map((_, i) => i);
      this.eenState.processChecked[task.id] = true;
      this.renderEenProcessBuilder(chapter, { isSummary });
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
                ${live.matchedSpecs.includes(spec) ? '✓ ' : ''}${escapeHtml(spec)}
              </span>
            `
          )
          .join('');
      }

      const checkEl = document.getElementById('een-checklist-box');
      if (checkEl) {
        const livePassiveNote = live.hasInformalPronoun
          ? t('chkPassivePronoun')
          : live.hasPassive
          ? t('chkPassiveOk')
          : t('chkPassiveNeed');
        checkEl.innerHTML = `
          <div class="checklist-row ${live.connectorsOk ? 'passed' : ''}">
            <span>${live.connectorsOk ? '✓' : '○'}</span>
            <span>${t('chkConnectors', { n: live.foundConnectors.length })}</span>
          </div>
          <div class="checklist-row ${live.passiveOk ? 'passed' : ''}">
            <span>${live.passiveOk ? '✓' : '○'}</span>
            <span>${t('chkPassive', { note: livePassiveNote })}</span>
          </div>
          <div class="checklist-row ${live.specsOk ? 'passed' : ''}">
            <span>${live.specsOk ? '✓' : '○'}</span>
            <span>${t('chkSpecs', { m: live.matchedSpecs.length, t: (task.keySpecs || []).length })}</span>
          </div>
        `;
      }
    });

    document.getElementById('een-btn-toggle-model').addEventListener('click', () => {
      this.eenState.processShowModel[task.id] = !this.eenState.processShowModel[task.id];
      this.renderEenProcessBuilder(chapter, { isSummary });
    });

    renderMath(this.eenProcessView);
  }

  renderFormulas(chapter, { isSummary = false } = {}) {
    const formulas = isSummary
      ? this.dataManager.getAllSubjectFormulas(this.state.subjectId)
      : chapter?.formulas || [];
    this.formulaCountLabel.textContent = t('coreFormulasCount', { n: formulas.length });

    if (formulas.length === 0) {
      this.formulaGridEl.innerHTML = `
        <div class="empty-state">
          <h3>${t('noFormulasTitle')}</h3>
          <p>${t('noFormulasDesc')}</p>
        </div>
      `;
      return;
    }

    this.formulaGridEl.innerHTML = formulas
      .map((f) => {
        const tagsHtml = (f.tags || [])
          .map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`)
          .join('');
        const sourceBadgeHtml =
          isSummary && f._sourceChapterObj
            ? `<div class="formula-source-row"><span class="pill formula-source-badge">${escapeHtml(loc(f._sourceChapterObj, 'title'))}</span></div>`
            : '';
        return `
          <article class="formula-card">
            ${sourceBadgeHtml}
            <div class="formula-card-header">
              <h3 class="formula-card-title">${escapeHtml(loc(f, 'title'))}</h3>
              <div class="formula-tags">${tagsHtml}</div>
            </div>
            <div class="formula-math-box">$$${escapeHtml(f.latex)}$$</div>
            <p class="formula-explanation">${escapeHtml(loc(f, 'explanation') || '')}</p>
          </article>
        `;
      })
      .join('');

    // Re-render KaTeX across all newly inserted formula cards
    renderMath(this.formulaGridEl);
  }

  updateChapterReviewedButton() {
    const isVirtual = this.dataManager.isVirtualChapter(this.state.chapterId);
    this.btnMarkChapterDone.hidden = isVirtual;
    if (isVirtual) return;

    const reviewed = this.dataManager.isChapterReviewed(this.state.chapterId);
    this.btnMarkChapterDone.textContent = reviewed
      ? t('chapterReviewed')
      : t('markChapterReviewed');
    this.btnMarkChapterDone.classList.toggle('completed', reviewed);
  }

  updateMarkAllDoneButton() {
    if (!this.btnMarkAllExercisesDone) return;
    const isVirtual = this.dataManager.isVirtualChapter(this.state.chapterId);
    if (isVirtual) {
      this.btnMarkAllExercisesDone.hidden = true;
      return;
    }
    const chapter = this.dataManager.getChapter(this.state.subjectId, this.state.chapterId);
    const stats = chapter ? this.dataManager.getChapterQuestionStats(chapter) : { solved: 0, total: 0 };
    if (!chapter || stats.total === 0) {
      this.btnMarkAllExercisesDone.hidden = true;
      return;
    }

    const allSolved = this.dataManager.areAllChapterQuestionsSolved(chapter);
    this.btnMarkAllExercisesDone.hidden = false;
    this.btnMarkAllExercisesDone.textContent = allSolved
      ? t('allDoneBadgeBtn', { n: stats.total })
      : t('markAllDoneBtn');
    this.btnMarkAllExercisesDone.classList.toggle('completed', allSolved);
  }

  handleToggleMarkAllChapterExercises() {
    if (this.dataManager.isVirtualChapter(this.state.chapterId)) return;
    const chapter = this.dataManager.getChapter(this.state.subjectId, this.state.chapterId);
    if (!chapter) return;

    const stats = this.dataManager.getChapterQuestionStats(chapter);
    if (stats.total === 0) return;

    const allSolved = this.dataManager.areAllChapterQuestionsSolved(chapter);
    if (!allSolved) {
      const count = this.dataManager.markAllChapterQuestionsDone(
        this.state.subjectId,
        this.state.chapterId
      );
      this.updateChapterReviewedButton();
      this.updateMarkAllDoneButton();
      if (this.state.subjectId === 'english_eng') {
        this.renderEenGlossary(chapter, { isSummary: false });
      }
      if (!this.dataManager.isMockExamChapter(this.state.chapterId)) {
        if (
          this.randomPractice.mode === 'practice' &&
          this.randomPractice.practiceStyle === 'classic' &&
          this.randomPractice.classicView === 'list'
        ) {
          this.randomPractice.render();
        } else {
          this.randomPractice.renderControls();
        }
      }
      this.refreshProgressUI();
      this.showToast(t('toastAllExercisesMarked', { n: count }));
    } else {
      if (!window.confirm(t('confirmUnmarkAllDone', { n: stats.total }))) return;
      this.dataManager.unmarkAllChapterQuestionsDone(
        this.state.subjectId,
        this.state.chapterId
      );
      this.updateChapterReviewedButton();
      this.updateMarkAllDoneButton();
      if (this.state.subjectId === 'english_eng') {
        this.renderEenGlossary(chapter, { isSummary: false });
      }
      if (!this.dataManager.isMockExamChapter(this.state.chapterId)) {
        if (
          this.randomPractice.mode === 'practice' &&
          this.randomPractice.practiceStyle === 'classic' &&
          this.randomPractice.classicView === 'list'
        ) {
          this.randomPractice.render();
        } else {
          this.randomPractice.renderControls();
        }
      }
      this.refreshProgressUI();
      this.showToast(t('toastAllExercisesCleared'));
    }
  }

  refreshProgressUI() {
    const pct = this.dataManager.getSubjectMasteryPercent(this.state.subjectId);
    this.subjectProgressText.textContent = `${pct}%`;
    this.subjectProgressFill.style.width = `${pct}%`;

    const wrongTotal = this.dataManager.getWrongQuestionEntries(
      this.state.subjectId,
      null
    ).length;
    this.wrongCountBadge.textContent = String(wrongTotal);

    const savedTotal = this.dataManager.getSavedQuestionEntries(
      this.state.subjectId,
      null
    ).length;
    if (this.savedCountBadge) {
      this.savedCountBadge.textContent = String(savedTotal);
    }

    if (!this.dataManager.isMockExamChapter(this.state.chapterId)) {
      this.randomPractice.updateWrongBadge(this.state.subjectId, this.state.chapterId);
    }

    // Update chapter list counters without losing scroll position
    const subject = this.dataManager.getSubject(this.state.subjectId);
    if (subject) {
      subject.chapters.forEach((chapter) => {
        const item = this.chapterListEl.querySelector(
          `.chapter-item[data-chapter-id="${CSS.escape(chapter.id)}"]`
        );
        if (!item) return;
        const stats = this.dataManager.getChapterQuestionStats(chapter);
        const reviewed = this.dataManager.isChapterReviewed(chapter.id);
        const meta = item.querySelector('.chapter-item-meta');
        if (meta) {
          meta.innerHTML = `
            <span>${t('quizCount', { solved: stats.solved, total: stats.total })}</span>
            ${reviewed ? `<span class="chapter-check">${t('reviewedBadge')}</span>` : `<span>${t('openBadge')}</span>`}
          `;
        }
      });

      // Update Summary & Review virtual item counter
      const specialRoot = this.chapterSpecialListEl || this.chapterListEl;
      const summaryId = this.dataManager.getSummaryChapterId(subject.id);
      const summaryItem = specialRoot.querySelector(
        `.chapter-item[data-chapter-id="${CSS.escape(summaryId)}"]`
      );
      if (summaryItem) {
        const subjStats = this.dataManager.getSubjectQuestionStats(subject.id);
        const meta = summaryItem.querySelector('.chapter-item-meta');
        if (meta) {
          meta.innerHTML = `
            <span>${t('quizCount', { solved: subjStats.solved, total: subjStats.total })}</span>
            <span class="chapter-virtual-tag">${t('summaryChapterBadge')}</span>
          `;
        }
      }

      // Update Mock Exam virtual item completion status
      const mockExamId = this.dataManager.getMockExamChapterId(subject.id);
      const mockItem = specialRoot.querySelector(
        `.chapter-item[data-chapter-id="${CSS.escape(mockExamId)}"]`
      );
      if (mockItem) {
        const mockCfg = this.mockExam.getExamConfig(subject.id);
        const mockPoolLen = this.dataManager.getMockExamPool(subject.id).length;
        const mockCount = Math.min(mockCfg.count, mockPoolLen);
        const mockDone = this.dataManager.isMockExamCompleted(subject.id);
        const meta = mockItem.querySelector('.chapter-item-meta');
        if (meta) {
          meta.innerHTML = `
            <span>${t('mockQuestionsCount', { n: mockCount })} · ${t('mockMinutes', { m: mockCfg.minutes })}</span>
            ${mockDone ? `<span class="chapter-check">${t('mockCompletedBadge')}</span>` : `<span class="mock-pending-badge">${t('mockNotTakenBadge')}</span>`}
          `;
        }
      }
    }

    // Keep Mark All Done button in sync (e.g. after solving the last exercise in a chapter)
    this.updateMarkAllDoneButton();
    if (this.state.subjectId === 'english_eng') {
      const eenMarkAllBtn = document.getElementById('een-btn-mark-all-exercises-done');
      if (eenMarkAllBtn && !this.dataManager.isVirtualChapter(this.state.chapterId)) {
        const ch = this.dataManager.getChapter(this.state.subjectId, this.state.chapterId);
        const stats = ch ? this.dataManager.getChapterQuestionStats(ch) : { solved: 0, total: 0 };
        const allSolved = ch && stats.total > 0 && this.dataManager.areAllChapterQuestionsSolved(ch);
        eenMarkAllBtn.textContent = allSolved
          ? t('allDoneBadgeBtn', { n: stats.total })
          : t('markAllDoneBtn');
        eenMarkAllBtn.classList.toggle('completed', allSolved);
      }
    }
    const rndMarkAllBtn = document.getElementById('rnd-btn-mark-all-done');
    if (rndMarkAllBtn && !this.dataManager.isVirtualChapter(this.state.chapterId)) {
      const ch = this.dataManager.getChapter(this.state.subjectId, this.state.chapterId);
      const stats = ch ? this.dataManager.getChapterQuestionStats(ch) : { solved: 0, total: 0 };
      const allSolved = ch && stats.total > 0 && this.dataManager.areAllChapterQuestionsSolved(ch);
      rndMarkAllBtn.textContent = allSolved
        ? t('allDoneBadgeBtn', { n: stats.total })
        : t('markAllDoneBtn');
      rndMarkAllBtn.classList.toggle('completed', allSolved);
    }
  }

  /* ==================== MODAL & TOAST HELPERS ==================== */

  openJsonModal() {
    if (this.cloudFeedback) this.cloudFeedback.hidden = true;
    this.syncCloudConfigUI();
    this.jsonModal.hidden = false;
  }

  closeJsonModal() {
    this.jsonModal.hidden = true;
    // Always re-mask PIN when closing modal
    if (this.cloudPinInput) {
      this.cloudPinInput.type = 'password';
      const eyeBtn = document.getElementById('btn-toggle-pin-vis');
      if (eyeBtn) eyeBtn.textContent = '👁';
    }
  }

  syncCloudConfigUI() {
    const cfg = this.dataManager.getCloudConfig();
    if (this.cloudUrlInput) this.cloudUrlInput.value = cfg.backendUrl;
    if (this.cloudPinInput) this.cloudPinInput.value = cfg.pin;
    if (this.cloudAutoPullToggle) this.cloudAutoPullToggle.checked = cfg.autoPull;
    if (this.cloudAutoPushToggle) this.cloudAutoPushToggle.checked = cfg.autoPush;
    this.updateCloudStatusDisplay();
  }

  updateCloudStatusDisplay(syncingMsg = null) {
    if (!this.cloudLastSyncedText) return;
    const cfg = this.dataManager.getCloudConfig();
    const isSyncing = Boolean(syncingMsg);

    if (this.cloudSpinner) this.cloudSpinner.hidden = !isSyncing;
    if (this.cloudStatusDot) {
      this.cloudStatusDot.hidden = isSyncing;
      this.cloudStatusDot.classList.toggle('connected', Boolean(cfg.backendUrl && cfg.pin));
    }

    if (isSyncing) {
      this.cloudLastSyncedText.textContent = syncingMsg;
    } else if (cfg.lastSynced) {
      this.cloudLastSyncedText.textContent = t('cloudLastSynced', { time: cfg.lastSynced });
    } else {
      this.cloudLastSyncedText.textContent = t('cloudNeverSynced');
    }
  }

  setCloudFeedback(message, type) {
    if (!this.cloudFeedback) return;
    this.cloudFeedback.textContent = message;
    this.cloudFeedback.className = `json-feedback ${type}`;
    this.cloudFeedback.hidden = false;
  }

  setCloudButtonsBusy(busy) {
    if (this.btnCloudPush) this.btnCloudPush.disabled = busy;
    if (this.btnCloudPull) this.btnCloudPull.disabled = busy;
  }

  async runCloudPush() {
    this.dataManager.saveCloudConfig({
      backendUrl: this.cloudUrlInput.value,
      pin: this.cloudPinInput.value,
      autoPull: this.cloudAutoPullToggle.checked,
      autoPush: this.cloudAutoPushToggle.checked,
    });

    this.setCloudButtonsBusy(true);
    this.cloudFeedback.hidden = true;
    this.updateCloudStatusDisplay(t('cloudSyncingPush'));

    try {
      await this.dataManager.pushToCloud();
      this.updateCloudStatusDisplay();
      const msg = t('cloudPushSuccess');
      this.setCloudFeedback(msg, 'success');
      this.showToast(msg);
    } catch (err) {
      this.updateCloudStatusDisplay();
      this.setCloudFeedback(err.message, 'error');
    } finally {
      this.setCloudButtonsBusy(false);
    }
  }

  async runCloudPull() {
    this.dataManager.saveCloudConfig({
      backendUrl: this.cloudUrlInput.value,
      pin: this.cloudPinInput.value,
      autoPull: this.cloudAutoPullToggle.checked,
      autoPush: this.cloudAutoPushToggle.checked,
    });

    this.setCloudButtonsBusy(true);
    this.cloudFeedback.hidden = true;
    this.updateCloudStatusDisplay(t('cloudSyncingPull'));

    try {
      const res = await this.dataManager.pullFromCloud({ merge: true });
      if (res.hasChanges) {
        this.renderAll();
      } else {
        this.updateCloudStatusDisplay();
      }
      const msg = res.hasChanges ? t('cloudPullSuccess') : t('cloudPullNoChanges');
      this.setCloudFeedback(msg, 'success');
      this.showToast(msg);
    } catch (err) {
      this.updateCloudStatusDisplay();
      this.setCloudFeedback(err.message, 'error');
    } finally {
      this.setCloudButtonsBusy(false);
    }
  }

  async runBackgroundCloudPull() {
    if (this._backgroundPullInFlight) return;
    this._backgroundPullInFlight = true;
    try {
      const res = await this.dataManager.pullFromCloud({ merge: true });
      if (res.hasChanges) {
        this.renderAll();
        this.showToast(t('cloudAutoPullToast'));
      } else {
        this.updateCloudStatusDisplay();
      }
    } catch (err) {
      console.warn('Background Cloud Auto-Pull skipped:', err);
    } finally {
      this._backgroundPullInFlight = false;
    }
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

  /* ==================== FORMULA / GLOSSARY QUICK-REF DRAWER ==================== */

  updateDrawerChromeI18n() {
    const isEen = this.state.subjectId === 'english_eng';
    if (this.btnFormulaDrawerLabel) {
      this.btnFormulaDrawerLabel.textContent = isEen
        ? t('drawerBtnGlossary')
        : t('drawerBtnFormulas');
    }
    if (this.formulaDrawerTitle) {
      this.formulaDrawerTitle.textContent = isEen
        ? t('drawerTitleGlossary')
        : t('drawerTitleFormulas');
    }
    if (this.formulaDrawerSearch) {
      this.formulaDrawerSearch.placeholder = isEen
        ? t('drawerSearchGlossary')
        : t('drawerSearchFormulas');
    }
  }

  syncDrawerScopeButtons() {
    document.querySelectorAll('[data-drawer-scope]').forEach((btn) => {
      const active = btn.dataset.drawerScope === this.drawerState.scope;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  isDrawerBlockedByMockExam() {
    return (
      this.dataManager.isMockExamChapter(this.state.chapterId) &&
      this.mockExam.isExamActive()
    );
  }

  openFormulaDrawer() {
    if (this.isDrawerBlockedByMockExam()) {
      this.showToast(t('drawerBlockedMock'));
      return;
    }
    this.drawerState.open = true;
    this.updateDrawerChromeI18n();
    this.syncDrawerScopeButtons();
    if (this.formulaDrawer) {
      this.formulaDrawer.classList.add('open');
      this.formulaDrawer.setAttribute('aria-hidden', 'false');
    }
    if (this.formulaDrawerBackdrop) {
      this.formulaDrawerBackdrop.hidden = false;
    }
    this.renderFormulaDrawerBody();
  }

  closeFormulaDrawer() {
    if (!this.drawerState.open) return;
    this.drawerState.open = false;
    if (this.formulaDrawer) {
      this.formulaDrawer.classList.remove('open');
      this.formulaDrawer.setAttribute('aria-hidden', 'true');
    }
    if (this.formulaDrawerBackdrop) {
      this.formulaDrawerBackdrop.hidden = true;
    }
  }

  toggleFormulaDrawer() {
    if (this.drawerState.open) this.closeFormulaDrawer();
    else this.openFormulaDrawer();
  }

  resolveDrawerChapterId() {
    // When practicing a question (e.g. in Summary, Review Mistakes, Saved), focus on that question's chapter
    if (this.state.activeTab === 'random-practice') {
      const activeItem = this.randomPractice.getCurrentItem();
      if (activeItem?.chapterId && !this.dataManager.isVirtualChapter(activeItem.chapterId)) {
        return activeItem.chapterId;
      }
    }
    if (!this.dataManager.isVirtualChapter(this.state.chapterId)) {
      return this.state.chapterId;
    }
    return null;
  }

  renderFormulaDrawerBody() {
    if (!this.formulaDrawerBody) return;
    const subject = this.dataManager.getSubject(this.state.subjectId);
    if (!subject) return;

    const isEen = subject.id === 'english_eng';
    const targetChapterId = this.resolveDrawerChapterId();
    const useAll = this.drawerState.scope === 'all' || !targetChapterId;

    let rawItems = [];
    if (isEen) {
      const chapters = useAll
        ? subject.chapters || []
        : [this.dataManager.getChapter(subject.id, targetChapterId)].filter(Boolean);
      for (const ch of chapters) {
        for (const item of ch.vocabulary || []) {
          rawItems.push({ ...item, _sourceChapterObj: ch });
        }
      }
    } else if (useAll) {
      rawItems = this.dataManager.getAllSubjectFormulas(subject.id);
    } else {
      const ch = this.dataManager.getChapter(subject.id, targetChapterId);
      rawItems = (ch?.formulas || []).map((f) => ({ ...f, _sourceChapterObj: ch }));
    }

    const filtered = filterQuickRefItems(rawItems, this.drawerState.query, getLang());
    if (filtered.length === 0) {
      this.formulaDrawerBody.innerHTML = `
        <div class="empty-state" style="padding:28px 14px;">
          <p class="muted-label" style="margin:0;">${escapeHtml(t('drawerEmpty'))}</p>
        </div>
      `;
      return;
    }

    if (isEen) {
      this.formulaDrawerBody.innerHTML = filtered
        .map((item) => {
          const sourceBadge =
            useAll && item._sourceChapterObj
              ? `<span class="drawer-item-source" title="${escapeHtml(loc(item._sourceChapterObj, 'title'))}">${escapeHtml(loc(item._sourceChapterObj, 'title'))}</span>`
              : `<span class="pos-badge">${escapeHtml(item.pos || 'term')}</span>`;
          return `
            <article class="drawer-item-card">
              <div class="drawer-item-top">
                <h4 class="drawer-item-title">${sanitizeHtml(item.term)}</h4>
                ${sourceBadge}
              </div>
              <p class="drawer-item-desc">${sanitizeHtml(loc(item, 'definition'))}</p>
            </article>
          `;
        })
        .join('');
    } else {
      this.formulaDrawerBody.innerHTML = filtered
        .map((f) => {
          const sourceBadge =
            useAll && f._sourceChapterObj
              ? `<span class="drawer-item-source" title="${escapeHtml(loc(f._sourceChapterObj, 'title'))}">${escapeHtml(loc(f._sourceChapterObj, 'title'))}</span>`
              : '';
          const tagsHtml = (f.tags || [])
            .map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`)
            .join('');
          return `
            <article class="drawer-item-card">
              <div class="drawer-item-top">
                <h4 class="drawer-item-title">${escapeHtml(loc(f, 'title'))}</h4>
                ${sourceBadge}
              </div>
              <div class="drawer-math-box">$$${escapeHtml(f.latex)}$$</div>
              ${
                loc(f, 'explanation')
                  ? `<p class="drawer-item-desc">${escapeHtml(loc(f, 'explanation'))}</p>`
                  : ''
              }
              ${tagsHtml ? `<div class="drawer-item-tags">${tagsHtml}</div>` : ''}
            </article>
          `;
        })
        .join('');
    }

    renderMath(this.formulaDrawerBody);
  }

  /* ==================== QUICK REPORT ISSUE POPOVER ==================== */

  buildCurrentReportContext() {
    const parts = [];
    const subject = this.dataManager.getSubject(this.state.subjectId);
    if (subject) parts.push(loc(subject, 'name'));

    if (this.dataManager.isMockExamChapter(this.state.chapterId)) {
      parts.push(t('mockExamChapterTitle'));
    } else if (this.dataManager.isSummaryChapter(this.state.chapterId)) {
      parts.push(t('summaryChapterTitle'));
    } else {
      const ch = this.dataManager.getChapter(this.state.subjectId, this.state.chapterId);
      if (ch) parts.push(loc(ch, 'title'));
    }

    if (!this.dataManager.isMockExamChapter(this.state.chapterId)) {
      const isEen = this.state.subjectId === 'english_eng';
      if (this.state.activeTab === 'formulas') {
        const subMode = isEen
          ? ` (${this.eenState.viewMode === 'flashcards' ? t('flashcardsMode') : t('glossaryMode')})`
          : '';
        parts.push((isEen ? t('tabGlossary') : t('tabFormulas')) + subMode);
      } else if (this.state.activeTab === 'process') {
        parts.push(t('tabProcess'));
      } else if (this.state.activeTab === 'random') {
        parts.push(t('tabRandom'));
        const curItem = this.randomPractice?.isQuestionActive?.()
          ? this.randomPractice.queue?.[this.randomPractice.currentIndex]
          : null;
        const curQId = curItem?.question?.id || curItem?.id;
        if (curQId) parts.push(`Q: ${curQId}`);
      }
    }

    return parts.filter(Boolean).join(' · ');
  }

  toggleReportIssuePopover() {
    if (this.reportOpen) {
      this.closeReportIssuePopover();
      return;
    }
    this.closeShortcutsPopover();
    this.reportOpen = true;
    if (this.reportContextInput) {
      this.reportContextInput.value = this.buildCurrentReportContext();
    }
    if (this.reportStatusEl) {
      this.reportStatusEl.textContent = '';
      this.reportStatusEl.hidden = true;
    }
    if (this.reportPopover) {
      this.reportPopover.hidden = false;
    }
    if (this.btnReportIssue) {
      this.btnReportIssue.setAttribute('aria-expanded', 'true');
    }
    if (this.reportMessageInput) {
      this.reportMessageInput.focus();
    }
  }

  closeReportIssuePopover() {
    if (!this.reportOpen) return;
    this.reportOpen = false;
    if (this.reportPopover) {
      this.reportPopover.hidden = true;
    }
    if (this.btnReportIssue) {
      this.btnReportIssue.setAttribute('aria-expanded', 'false');
    }
  }

  async handleReportIssueSubmit(e) {
    e.preventDefault();
    if (this._reportInFlight) return;

    const context = this.reportContextInput ? this.reportContextInput.value.trim() : '';
    const message = this.reportMessageInput ? this.reportMessageInput.value.trim() : '';

    if (!message) {
      if (this.reportStatusEl) {
        this.reportStatusEl.textContent = t('reportErrEmpty');
        this.reportStatusEl.hidden = false;
      }
      if (this.reportMessageInput) this.reportMessageInput.focus();
      return;
    }

    this._reportInFlight = true;
    if (this.reportStatusEl) {
      this.reportStatusEl.textContent = '';
      this.reportStatusEl.hidden = true;
    }
    if (this.btnSubmitReportIssue) {
      this.btnSubmitReportIssue.disabled = true;
      this.btnSubmitReportIssue.textContent = t('reportSendingBtn');
    }

    try {
      await this.dataManager.reportIssue({
        context,
        message,
        pageUrl: window.location.href,
      });
      if (this.reportMessageInput) this.reportMessageInput.value = '';
      this.closeReportIssuePopover();
      this.showToast(t('reportSuccessToast'), 'success');
    } catch (err) {
      const msg = err?.message || 'Unknown error';
      if (this.reportStatusEl) {
        this.reportStatusEl.textContent = `${t('reportFailedPrefix')}${msg}`;
        this.reportStatusEl.hidden = false;
      }
      this.showToast(`${t('reportFailedPrefix')}${msg}`, 'error');
    } finally {
      this._reportInFlight = false;
      if (this.btnSubmitReportIssue) {
        this.btnSubmitReportIssue.disabled = false;
        this.btnSubmitReportIssue.textContent = t('reportSendBtn');
      }
    }
  }

  /* ==================== KEYBOARD SHORTCUTS POPOVER & HANDLER ==================== */

  toggleShortcutsPopover() {
    if (!this.shortcutsOpen) this.closeReportIssuePopover();
    this.shortcutsOpen = !this.shortcutsOpen;
    if (this.shortcutsPopover) {
      this.shortcutsPopover.hidden = !this.shortcutsOpen;
    }
    if (this.shortcutsOpen) {
      this.renderShortcutsPopover();
    }
  }

  closeShortcutsPopover() {
    if (!this.shortcutsOpen) return;
    this.shortcutsOpen = false;
    if (this.shortcutsPopover) {
      this.shortcutsPopover.hidden = true;
    }
  }

  renderShortcutsPopover() {
    if (!this.shortcutsPopoverBody) return;
    const renderRows = (rows) =>
      rows
        .map(
          ([keys, label]) => `
            <div class="shortcut-row">
              <span>${escapeHtml(label)}</span>
              <span class="shortcut-keys">${keys.map((k) => `<kbd class="kbd-hint">${escapeHtml(k)}</kbd>`).join('')}</span>
            </div>
          `
        )
        .join('');

    this.shortcutsPopoverBody.innerHTML = `
      <div>
        <h5 class="shortcuts-group-title">${escapeHtml(t('scGroupPractice'))}</h5>
        <div class="shortcuts-list">
          ${renderRows([
            [['1–4', 'A–D'], t('scSelectOption')],
            [['Enter'], t('scCheckOrNext')],
            [['H'], t('scRevealHint')],
            [['S'], t('scBookmark')],
            [['K'], t('scSkip')],
            [['←', '→'], t('scClassicNav')],
          ])}
        </div>
      </div>
      <div>
        <h5 class="shortcuts-group-title">${escapeHtml(t('scGroupMock'))}</h5>
        <div class="shortcuts-list">
          ${renderRows([
            [['1–4', 'A–D'], t('scSelectOption')],
            [['←', '→'], t('scMockNav')],
            [['G'], t('scMockFlag')],
          ])}
        </div>
      </div>
      <div>
        <h5 class="shortcuts-group-title">${escapeHtml(t('scGroupFlashcards'))}</h5>
        <div class="shortcuts-list">
          ${renderRows([
            [['Space'], t('scFlipCard')],
            [['←', '→'], t('scCardNav')],
            [['1', '2'], t('scCardStatus')],
          ])}
        </div>
      </div>
      <div>
        <h5 class="shortcuts-group-title">${escapeHtml(t('scGroupGlobal'))}</h5>
        <div class="shortcuts-list">
          ${renderRows([
            [['F'], t('scToggleDrawer')],
            [['?'], t('scToggleHelp')],
            [['Esc'], t('scCloseOverlay')],
          ])}
        </div>
      </div>
    `;
  }

  handleEenFlashcardShortcut(e) {
    const isSummary = this.dataManager.isSummaryChapter(this.state.chapterId);
    const chapter = isSummary
      ? null
      : this.dataManager.getChapter(this.state.subjectId, this.state.chapterId);
    const items = this.getFilteredEenVocab(chapter, { isSummary });
    if (items.length === 0) return false;

    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      this.eenState.flashcardFlipped = !this.eenState.flashcardFlipped;
      const scene = document.getElementById('een-flashcard-scene');
      if (scene) scene.classList.toggle('flipped', this.eenState.flashcardFlipped);
      return true;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.eenState.flashcardIndex = (this.eenState.flashcardIndex - 1 + items.length) % items.length;
      this.eenState.flashcardFlipped = false;
      this.renderEenVocabBody(chapter, { isSummary });
      return true;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      this.eenState.flashcardIndex = (this.eenState.flashcardIndex + 1) % items.length;
      this.eenState.flashcardFlipped = false;
      this.renderEenVocabBody(chapter, { isSummary });
      return true;
    }
    if (e.key === '1' || e.key === '2') {
      const idx = this.eenState.flashcardIndex < items.length ? this.eenState.flashcardIndex : 0;
      const card = items[idx];
      if (!card) return false;
      const target = e.key === '1' ? 'mastered' : 'review';
      const nextStatus = card.status === target ? 'unmarked' : target;
      this.dataManager.setVocabStatus(card.id, nextStatus);
      this.refreshProgressUI();
      this.renderEenVocabBody(chapter, { isSummary });
      return true;
    }
    return false;
  }

  handleGlobalKeydown(e) {
    // 1. Escape always closes top-most overlay in priority order
    if (e.key === 'Escape') {
      if (this.jsonModal && !this.jsonModal.hidden) {
        this.closeJsonModal();
        return;
      }
      if (this.reportOpen) {
        this.closeReportIssuePopover();
        return;
      }
      if (this.shortcutsOpen) {
        this.closeShortcutsPopover();
        return;
      }
      if (this.drawerState.open) {
        this.closeFormulaDrawer();
        return;
      }
      if (this.sidebar && this.sidebar.classList.contains('open')) {
        this.closeMobileSidebar();
      }
      return;
    }

    // Ignore when modifier keys (Ctrl/Cmd/Alt) are held, modal/report is open, or user is typing in a field
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.jsonModal && !this.jsonModal.hidden) return;
    if (this.reportOpen) return;
    if (isEditableTarget(e.target)) return;

    const keyLower = typeof e.key === 'string' ? e.key.toLowerCase() : '';

    // 2. Global '?' help toggle & 'F' Formula/Glossary Drawer toggle
    if (e.key === '?') {
      e.preventDefault();
      this.toggleShortcutsPopover();
      return;
    }

    if (keyLower === 'f') {
      e.preventDefault();
      this.toggleFormulaDrawer();
      return;
    }

    // Do not fire background quiz shortcuts while the Formula Drawer is open
    if (this.drawerState.open) return;

    const mapMcqKeyToIndex = (k) => {
      if (k === '1' || k === 'a') return 0;
      if (k === '2' || k === 'b') return 1;
      if (k === '3' || k === 'c') return 2;
      if (k === '4' || k === 'd') return 3;
      return -1;
    };

    // 3. Active Mock Exam Room
    if (
      this.dataManager.isMockExamChapter(this.state.chapterId) &&
      this.mockExam.isExamActive()
    ) {
      const optIdx = mapMcqKeyToIndex(keyLower);
      if (optIdx >= 0) {
        if (this.mockExam.selectMcqOption(optIdx)) e.preventDefault();
        return;
      }
      if (e.key === 'ArrowLeft') {
        if (this.mockExam.navigateExam(-1)) e.preventDefault();
        return;
      }
      if (e.key === 'ArrowRight') {
        if (this.mockExam.navigateExam(1)) e.preventDefault();
        return;
      }
      if (keyLower === 'g' || keyLower === 'm') {
        if (this.mockExam.toggleFlagCurrent()) e.preventDefault();
        return;
      }
      return;
    }

    // 4. Random Exercises & Review modes
    if (
      !this.dataManager.isMockExamChapter(this.state.chapterId) &&
      this.state.activeTab === 'random-practice' &&
      this.randomPractice.isQuestionActive()
    ) {
      const optIdx = mapMcqKeyToIndex(keyLower);
      if (optIdx >= 0) {
        if (this.randomPractice.selectMcqOption(optIdx)) e.preventDefault();
        return;
      }
      if (e.key === 'Enter') {
        if (this.randomPractice.triggerPrimaryAction()) e.preventDefault();
        return;
      }
      if (keyLower === 'h') {
        if (this.randomPractice.revealNextHint()) e.preventDefault();
        return;
      }
      if (keyLower === 's') {
        if (this.randomPractice.toggleCurrentBookmark()) e.preventDefault();
        return;
      }
      if (keyLower === 'k') {
        if (this.randomPractice.skipCurrentQuestion()) e.preventDefault();
        return;
      }
      if (e.key === 'ArrowLeft') {
        if (this.randomPractice.navigateClassic(-1)) e.preventDefault();
        return;
      }
      if (e.key === 'ArrowRight') {
        if (this.randomPractice.navigateClassic(1)) e.preventDefault();
        return;
      }
      return;
    }

    // 5. EEN Flashcards
    if (
      this.state.subjectId === 'english_eng' &&
      this.state.activeTab === 'formulas' &&
      this.eenState.viewMode === 'flashcards'
    ) {
      this.handleEenFlashcardShortcut(e);
    }
  }
}

// Boot the application once DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  const app = new StemStudioApp();
  app.init();
});
