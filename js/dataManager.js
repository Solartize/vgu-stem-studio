/**
 * js/dataManager.js
 * ---------------------------------------------------------------------------
 * Handles curriculum loading from ./data/*.json, NotebookLM JSON import/merge,
 * backup export, and localStorage persistence for both curriculum and student
 * progress (reviewed chapters, mastered questions, and wrong-answer bank).
 */

const CURRICULUM_VERSION = 9;

export const SYNC_PROGRESS_KEYS = [
  'completedChapters',
  'wrongAnswers',
  'savedQuestions',
  'skippedQuestions',
  'masteredFormulas',
  'flashcardProgress',
  'quizStats',
];

const STORAGE_KEYS = {
  CURRICULUM: 'vgu_stem_studio_curriculum_v1', // legacy key (cleared automatically on version bump)
  CUSTOM_ADDITIONS: 'vgu_stem_studio_custom_additions_v1',
  CURRICULUM_VERSION: 'vgu_stem_studio_curriculum_version',
  PROGRESS: 'vgu_stem_studio_progress_v1',
  LANG: 'vgu_stem_studio_lang_v1',
  GIST_CONFIG: 'vgu_stem_studio_gist_config_v1',
};

const GIST_FILENAME = 'vgu-stem-studio-data.json';

/* ==========================================================================
   BILINGUAL I18N ENGINE (EN / VI)
   ========================================================================== */

let currentLang = 'en';
try {
  const savedLang = localStorage.getItem(STORAGE_KEYS.LANG);
  if (savedLang === 'en' || savedLang === 'vi') currentLang = savedLang;
} catch {
  currentLang = 'en';
}

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  currentLang = lang === 'vi' ? 'vi' : 'en';
  try {
    localStorage.setItem(STORAGE_KEYS.LANG, currentLang);
  } catch {
    // ignore storage errors
  }
  document.documentElement.lang = currentLang;
  return currentLang;
}

/**
 * Resolve a localized field from a JSON object.
 * Supports both { en, vi } objects and companion `${field}_vi` keys.
 */
export function loc(obj, field, lang = currentLang) {
  if (!obj) return '';
  const base = obj[field];
  if (base && typeof base === 'object' && !Array.isArray(base)) {
    return base[lang] ?? base.en ?? '';
  }
  if (lang === 'vi' && obj[`${field}_vi`] !== undefined && obj[`${field}_vi`] !== null) {
    return obj[`${field}_vi`];
  }
  return base ?? '';
}

export const I18N = {
  en: {
    brandSubtitle: 'ECE Engineering Hub',
    subjectsLabel: 'Subjects',
    subjectMastery: 'Subject Mastery',
    chaptersLabel: 'Chapters & Lectures',
    reviewMistakes: 'Review Mistakes',
    savedExercises: 'Saved Exercises',
    importBackupBtn: '⇄ Import / Backup JSON',
    subj_physics: 'Physics 1',
    subj_linalg: 'Linear Algebra',
    subj_calculus: 'Calculus 1',
    subj_english_eng: 'English for Engineering',
    tabFormulas: 'Formula Vault',
    tabLab: 'Interactive Lab',
    tabQuiz: 'Practice Quiz',
    tabGlossary: 'Glossary & Flashcards',
    tabProcess: 'Process Builder',
    tabExam: 'Exam Practice (A1–A4)',
    tabRandom: 'Random Exercises',
    tabMockExam: 'Mock Exam',
    // Random Exercises
    rndScopeLabel: 'Scope',
    rndScopeChapter: 'Current Chapter',
    rndScopeAll: 'All Chapters Mixed',
    rndScopeWrong: 'Review Mistakes',
    rndScopeSaved: 'Saved',
    rndScopeUnanswered: 'Unanswered',
    rndPracticeMode: 'Random Set',
    rndTimerToggle: 'Timer (2m/q)',
    rndTimeUpBanner: "⏱ Time's up!",
    skipBtn: 'Skip',
    toastQuestionSkipped: 'Skipped — saved to Unanswered.',
    toastTimeUp: "Time's up! Added to Unanswered for later review.",
    noUnansweredTitle: 'No unanswered or skipped questions!',
    noUnansweredDesc: 'All skipped or timed-out questions in this subject have been cleared.',
    noUnansweredChapterDesc: 'No unanswered questions in this chapter! Switch Scope to "All Chapters Mixed" or keep practicing.',
    unansweredReviewComplete: 'Unanswered Questions Review Complete',
    closeSidebarLabel: 'Close sidebar',
    openSidebarLabel: 'Open sidebar',
    bookmarkSave: 'Save',
    bookmarkSaved: 'Saved',
    toastQuestionSaved: 'Question saved to bookmarks!',
    toastQuestionUnsaved: 'Removed from saved questions.',
    noSavedTitle: 'No saved questions yet',
    noSavedDesc: 'Click the ☆ Save button on any exercise or Mock Exam review card to bookmark it for later.',
    noSavedChapterDesc: 'No saved questions in this chapter. Switch Scope to "All Chapters Mixed" or bookmark a question.',
    noWrongChapterDesc: 'No wrong answers in this chapter! Switch Scope to "All Chapters Mixed" or keep practicing.',
    savedReviewComplete: 'Saved Exercises Review Complete',
    rndCountLabel: 'Set Size',
    rndCountAll: 'All',
    rndCountN: '{n} Questions',
    rndShuffleBtn: '↻ Shuffle New Set',
    rndSourceBadge: 'Source: {src}',
    rndEmptyTitle: 'No exercises available for this scope',
    rndEmptyDesc: 'Try switching to "All Chapters Mixed" or importing exercises via JSON.',
    rndCompleteTitle: 'Random Set Complete',
    rndNewSetBtn: 'Shuffle Another Set',
    // Mock Exam
    mockLobbyBadge: 'VGU Official Exam Simulation',
    mockSubjectLabel: 'Subject',
    mockCountLabel: 'Exam Length',
    mockDurationLabel: 'Time Limit',
    mockMinutes: '{m} minutes',
    mockQuestionsCount: '{n} questions',
    mockTimerToggleLabel: 'Enable Countdown Timer',
    mockTimerToggleHint: 'Auto-submits when time expires. Hints & explanations stay hidden during the exam.',
    mockStartBtn: 'Start Random Mock Exam',
    mockPoolInfo: 'Exam Bank: {pool} verified questions (randomized questions & shuffled options each attempt)',
    mockTimeLeft: 'Time Left',
    mockUntimed: 'Untimed Mode',
    mockQuestionGrid: 'Question Navigator',
    mockFlagBtn: '⚑ Flag for Review',
    mockUnflagBtn: '⚑ Flagged',
    mockPrevBtn: '← Previous',
    mockNextBtn: 'Next →',
    mockSubmitBtn: 'Submit Exam',
    mockConfirmUnanswered: 'You still have {n} unanswered question(s). Are you sure you want to submit the exam?',
    mockConfirmSubmit: 'Submit your exam now and view your score?',
    mockTimeUpMsg: 'Time is up! Your exam has been submitted automatically.',
    mockResultBadge: 'Mock Exam Result',
    mockPassed: 'PASS (VGU Standard ≥ 5.0)',
    mockFailed: 'NEEDS REVIEW (< 5.0)',
    mockScore100: 'Score (100-pt)',
    mockScore10: 'VGU Grade (10-pt)',
    mockCorrectCount: 'Correct / Wrong',
    mockTimeUsed: 'Time Used',
    mockGenerateNewBtn: '↻ Generate New Exam',
    mockBackLobbyBtn: 'Back to Exam Lobby',
    mockMistakesSynced: '{n} missed question(s) were automatically added to "Review Mistakes".',
    mockReviewHeading: 'Detailed Question-by-Question Review',
    mockYourAnswer: 'Your answer:',
    mockCorrectAnswer: 'Correct answer:',
    mockNotAnswered: '(Not answered)',
    mockLegendAnswered: 'Answered',
    mockLegendFlagged: 'Flagged',
    mockLegendEmpty: 'Unanswered',
    markChapterReviewed: 'Mark Chapter Reviewed',
    chapterReviewed: '✓ Chapter Reviewed',
    markSessionReviewed: 'Mark Session Reviewed',
    sessionReviewed: '✓ Session Reviewed',
    toastChapterMarked: 'Chapter marked as reviewed!',
    toastChapterCleared: 'Chapter review mark cleared.',
    toastSessionMarked: 'Session marked as reviewed!',
    toastSessionCleared: 'Session review mark cleared.',
    toastBackupDownloaded: 'Curriculum backup downloaded (.json)',
    toastCurriculumUpdated: 'Curriculum updated & saved to localStorage!',
    toastCurriculumReset: 'Curriculum restored to default JSON files.',
    toastProcessVerified: 'Process sequence verified & saved!',
    confirmReset: 'Reset all subjects back to the default JSON files? Custom imported chapters will be removed.',
    reviewedBadge: '✓ Reviewed',
    openBadge: 'Open',
    quizCount: '{solved}/{total} quiz',
    coreFormulasCount: '{n} core formulas & theorems',
    noFormulasTitle: 'No formulas in this chapter yet',
    noFormulasDesc: 'Use "Import / Backup JSON" to add formulas from NotebookLM.',
    paramsControls: 'Parameters & Controls',
    chapterPractice: 'Chapter Practice',
    examPracticeBtn: 'Exam Practice (A1–A4)',
    reviewWrongBtn: 'Review Wrong Answers',
    // Quiz
    noWrongTitle: 'No wrong answers to review!',
    noWrongDesc: 'You have cleared all mistakes. Practice a chapter quiz to test your skills.',
    goToChapterQuiz: 'Go to Random Exercises',
    noQuestionsTitle: 'No practice questions in this chapter',
    noQuestionsDesc: 'Use "Import / Backup JSON" in the sidebar to add questions from NotebookLM.',
    questionCounter: 'Question {cur} / {total}',
    mcqLabel: 'Multiple Choice',
    numericLabel: 'Numeric Answer',
    sectionPrefix: 'Section {sec} · ',
    scoreLabel: 'Score: {c}/{a}',
    numericPlaceholder: 'Enter numeric value...',
    showHint: 'Show Step-by-Step Hint ({cur}/{total})',
    allHintsShown: 'All {total} Hints Shown',
    stepLabel: 'STEP {n}',
    checkAnswer: 'Check Answer',
    nextQuestion: 'Next Question →',
    viewSummary: 'View Summary',
    correctBanner: '✓ Correct!',
    wrongBanner: '✕ Not quite right.',
    expectedLabel: 'Expected:',
    sessionComplete: 'Session Complete',
    mistakeReviewComplete: 'Mistake Review Complete',
    chapterPracticeComplete: 'Chapter Practice Complete',
    summaryPerfect: 'Outstanding work! Every problem in this set was solved accurately.',
    summaryMissed: 'Any missed problems were automatically saved to your "Review Wrong Answers" queue.',
    practiceAgain: 'Practice Again',
    reviewWrongCount: 'Review Wrong Answers ({n})',
    // EEN Exam Bar
    eenAllSec: 'All (A1–A4)',
    eenA1: 'A1: Vocab',
    eenA2: 'A2: Reading',
    eenA3: 'A3: Datasheet',
    eenA4: 'A4: Tech Comm',
    eenScopeSession: 'Current Session Only',
    eenScopeFull: 'Full VGU Mock Exam (All Sessions)',
    eenTimerLabel: '90-Min Exam',
    startBtn: 'Start',
    pauseBtn: 'Pause',
    playBtn: 'Play',
    resetBtn: 'Reset',
    // EEN Glossary
    searchVocabPlaceholder: 'Search term, definition, or keyword (shall, provided that...)',
    currentSession: 'Current Session',
    allSessions: 'All Sessions',
    allStatus: 'All Status',
    statusMastered: 'Mastered (Đã thuộc)',
    statusReview: 'Needs Review (Cần ôn lại)',
    glossaryMode: 'Glossary',
    flashcardsMode: 'Flashcards',
    noVocabTitle: 'No matching engineering terms',
    noVocabDesc: 'Try clearing your search query or switching to "All Sessions".',
    cardCounter: 'Card {cur} / {total}',
    clickToFlip: 'Click card to flip',
    tapToReveal: 'Tap to reveal technical definition & circuit example',
    eceExample: 'Circuit / MCU Example:',
    conditionCues: 'Condition cues:',
    prevBtn: '← Previous',
    nextBtn: 'Next →',
    btnMastered: '✓ Mastered',
    btnReview: '↻ Review',
    // EEN Process Builder
    noProcessTitle: 'No Process Description tasks in this session',
    noProcessDesc: 'Use "Import / Backup JSON" to add embedded process tasks for this session.',
    seqHeading: '1. Sequence Ordering: {title}',
    seqCorrectMsg: '✓ Perfect sequence! All embedded system stages are in the exact logical order.',
    seqWrongMsg: 'Some steps are out of order (highlighted in red). Drag or use ▲/▼ arrows to reorder.',
    checkSequence: 'Check Sequence',
    shuffleBtn: 'Shuffle',
    showCorrectOrder: 'Show Correct Order',
    paraHeading: '2. Technical Process Paragraph Builder',
    paraIntro: 'Rewrite the workflow as a cohesive engineering paragraph using Present Simple Passive, sequence connectors, and exact specifications & units.',
    requiredSpecs: 'Required Specs & Units to Preserve',
    paraPlaceholder: 'First, the ambient signal is measured by... Next, ... Then, ... After that, ... Finally, ...',
    chkConnectors: 'Sequence connectors used ({n}/3 min: First, Next, Then, After that, Finally)',
    chkPassive: 'Formal Passive Voice & Present Simple ({note})',
    chkPassivePronoun: 'remove personal pronouns I/we/you',
    chkPassiveOk: 'passive detected',
    chkPassiveNeed: 'add "is/are + past participle"',
    chkSpecs: 'Exact parameters & SI units preserved ({m}/{t})',
    showModelPara: 'Show Model Paragraph',
    hideModelPara: 'Hide Model Paragraph',
    modelDescLabel: 'Model Technical Description:',
    // JSON Modal
    modalTitle: 'Import / Update Curriculum JSON',
    modalSubtitle: 'Paste JSON exported from NotebookLM to add new chapters or practice questions without editing code.',
    targetSubjectLabel: 'Target Subject',
    autoDetectOpt: 'Auto-detect from JSON',
    loadSampleBtn: 'Load Sample Chapter JSON',
    exportBackupBtn: 'Export Backup (.json)',
    jsonPayloadLabel: 'JSON Payload (supports full subject, single chapter/session, array, or { chapterId, questions/mcqs })',
    resetDefaultBtn: 'Reset to Default Data',
    cancelBtn: 'Cancel',
    mergeSaveBtn: 'Merge & Save to LocalStorage',
    sampleLoadedMsg: 'Sample NotebookLM chapter template loaded. Click "Merge & Save" to add it.',
    pasteFirstMsg: 'Please paste a JSON payload first.',
    mergeSuccessMsg: 'Success! Added {a} chapter(s), updated {u} chapter(s), and merged {q} question(s).',
    // Visualizers
    phyTitle: 'Projectile & Vector Lab',
    phySubtitle: 'Real-time 2D kinematics with live velocity decomposition (vx, vy, and resultant v).',
    phyV0: 'Initial Velocity (v₀)',
    phyAngle: 'Launch Angle (θ)',
    phyGravity: 'Gravity (g)',
    phyTime: 'Time Scrubber (t)',
    phyEarth: 'Earth (9.81)',
    phyMoon: 'Moon (1.62)',
    phyMars: 'Mars (3.71)',
    phyJupiter: 'Jupiter (24.8)',
    phyLegend: '<strong>Vector Legend:</strong><br/>• <span style="color:#38bdf8">Cyan</span> = Total velocity <strong>v</strong> (tangent to path)<br/>• <span style="color:#34d399">Emerald</span> = Constant horizontal <strong>vₓ</strong><br/>• <span style="color:#fbbf24">Amber</span> = Vertical <strong>vᵧ</strong> (zero at apex)',
    phyTelPos: 'Position (x, y)',
    phyTelVel: 'Velocity (vx, vy)',
    phyTelSpeed: 'Speed |v|',
    phyTelRange: 'Range / Flight T',
    laTitle: '2D Matrix Transformation Lab',
    laSubtitle: 'Drag basis vectors î (cyan) and ĵ (rose) directly on the grid, or edit the 2×2 matrix entries.',
    laEigenOn: 'Eigenvectors: ON',
    laEigenOff: 'Eigenvectors: OFF',
    laResetId: 'Reset Identity',
    laMatLabel: 'Transformation Matrix A = [ î\'  ĵ\' ]',
    laPresetsLabel: 'Quick Matrix Presets',
    laPresetShear: 'Horizontal Shear',
    laPresetRot: 'Rotate 45°',
    laPresetScale: 'Anisotropic Scale',
    laPresetSym: 'Symmetric (Real λ)',
    laPresetReflect: 'Reflect X-axis',
    laPresetSingular: 'Singular (det=0)',
    laTip: '<strong>Interactive Tip:</strong> Click &amp; drag the glowing tips of <span style="color:#38bdf8">î\'</span> or <span style="color:#f472b6">ĵ\'</span> on the canvas. Gold dashed lines indicate real <strong>eigenvector spans</strong> where A·v = λv.',
    laTelDet: 'Determinant det(A)',
    laTelTrace: 'Trace tr(A)',
    laTelEigen: 'Eigenvalues',
    laTelStatus: 'Space Status',
    laStatusSingular: 'Singular (Rank < 2)',
    laStatusPos: 'Invertible (+Orient)',
    laStatusNeg: 'Invertible (Flipped)',
    calcTitle: 'Derivative & Riemann Sum Lab',
    calcSubtitle: 'Explore tangent slope f\'(x₀) and Riemann rectangle approximations for definite integrals.',
    calcLeft: 'Left Riemann',
    calcMid: 'Midpoint Riemann',
    calcRight: 'Right Riemann',
    calcFnLabel: 'Function f(x)',
    calcFnSyntax: 'JS / Math syntax',
    calcPresetQuad: 'Quadratic',
    calcPresetCubic: 'Cubic',
    calcPresetGauss: 'Gaussian Bell',
    calcX0: 'Tangent Point (x₀)',
    calcN: 'Riemann Rectangles (n)',
    calcBounds: 'Integral Bounds [a, b]',
    calcGuide: '<strong>Visual Guide:</strong> Slide <strong>x₀</strong> to move the gold tangent line, and increase <strong>n</strong> to watch the Riemann sum converge to the exact definite integral.',
    calcTelSlope: 'f(x₀) & Slope f\'(x₀)',
    calcTelRiemann: 'Riemann Sum (n={n})',
    calcTelExact: 'Exact Integral ∫',
    calcTelErr: 'Approx. Error |Δ|',
    // GitHub Gist Cloud Sync
    dataSyncBtn: '☁ Cloud Sync / JSON',
    modalTabCloud: '☁ GitHub Gist Cloud Sync',
    modalTabLocal: '⇄ Local JSON Import / Backup',
    gistDesc: 'Sync all 4 subjects, progress, flashcards, and wrong-answer history across devices using a private GitHub Secret Gist.',
    gistTokenLabel: 'GitHub Personal Access Token (requires "gist" scope)',
    gistTokenPlaceholder: 'ghp_xxxxxxxxxxxxxxxxxxxx',
    gistIdLabel: 'Gist ID (optional — leave blank to auto-create on first Push)',
    gistIdPlaceholder: 'Auto-created on first Push, or paste existing Gist ID',
    gistAutoPullLabel: 'Auto-Pull on Startup',
    gistAutoPullHint: 'Automatically download latest cloud data when opening VGU STEM Studio.',
    gistSaveConfigBtn: 'Save Config',
    gistClearBtn: 'Disconnect / Clear Token',
    gistPushBtn: '↑ Push to Gist (Upload)',
    gistPullBtn: '↓ Pull from Gist (Download)',
    gistLastSynced: 'Last synced: {time}',
    gistNeverSynced: 'Not synced yet',
    gistSyncingPush: 'Uploading to GitHub Gist...',
    gistSyncingPull: 'Downloading from GitHub Gist...',
    gistConfigSaved: 'GitHub Gist configuration saved locally.',
    gistDisconnected: 'Disconnected. Token & Gist config cleared from this browser.',
    gistPushCreated: 'Secret Gist created & synced! Gist ID saved automatically.',
    gistPushSuccess: 'Successfully pushed all 4 subjects & progress to GitHub Gist!',
    gistPullSuccess: 'Successfully pulled latest data & progress from GitHub Gist!',
    gistAutoPullToast: 'Cloud Sync: Latest data pulled from GitHub Gist.',
    gistErrNoToken: 'Please enter a GitHub Personal Access Token (with "gist" scope) first.',
    gistErrNoGistId: 'Please enter a Gist ID first, or click "Push to Gist" to create a new Secret Gist.',
    gistErrAuth: 'Authentication failed (401). Your GitHub Token is invalid or expired.',
    gistErrForbidden: 'Access denied (403). Make sure your token has the "gist" permission or check rate limits.',
    gistErrNotFound: 'Gist not found (404). Please verify the Gist ID and token permissions.',
    gistErrMissingFile: 'The Gist does not contain "vgu-stem-studio-data.json".',
    gistErrNetwork: 'Network error. Please check your internet connection and try again.',
    gistErrBadJson: 'Cloud Gist file is not valid VGU STEM Studio JSON.',
  },
  vi: {
    brandSubtitle: 'Cổng Học Tập Kỹ Thuật ECE',
    subjectsLabel: 'Môn học',
    subjectMastery: 'Tiến độ môn học',
    chaptersLabel: 'Chương & Bài giảng',
    reviewMistakes: 'Ôn câu làm sai',
    savedExercises: 'Câu hỏi đã lưu',
    importBackupBtn: '⇄ Nhập / Sao lưu JSON',
    subj_physics: 'Vật lý 1 (Physics 1)',
    subj_linalg: 'Đại số Tuyến tính (Linear Algebra)',
    subj_calculus: 'Giải tích 1 (Calculus 1)',
    subj_english_eng: 'English for Engineering',
    tabFormulas: 'Kho Công Thức',
    tabLab: 'Mô Phỏng Tương Tác',
    tabQuiz: 'Luyện Đề',
    tabGlossary: 'Từ Vựng & Flashcards',
    tabProcess: 'Mô Tả Quy Trình',
    tabExam: 'Luyện Đề (A1–A4)',
    tabRandom: 'Bài tập Ngẫu nhiên',
    tabMockExam: 'Thi thử',
    // Random Exercises
    rndScopeLabel: 'Phạm vi',
    rndScopeChapter: 'Chương hiện tại',
    rndScopeAll: 'Tổng hợp tất cả các chương',
    rndScopeWrong: 'Ôn tập câu làm sai',
    rndScopeSaved: 'Câu đã lưu',
    rndScopeUnanswered: 'Câu chưa làm',
    rndPracticeMode: 'Luyện ngẫu nhiên',
    rndTimerToggle: 'Bấm giờ (2p/câu)',
    rndTimeUpBanner: '⏱ Hết giờ!',
    skipBtn: 'Bỏ qua',
    toastQuestionSkipped: 'Đã bỏ qua — lưu vào Câu chưa làm.',
    toastTimeUp: 'Hết giờ! Câu hỏi đã được lưu vào Câu chưa làm để ôn lại sau.',
    noUnansweredTitle: 'Không có câu chưa làm nào!',
    noUnansweredDesc: 'Bạn đã giải xong toàn bộ câu bỏ qua hoặc hết giờ trong môn này.',
    noUnansweredChapterDesc: 'Không có câu chưa làm nào trong chương này! Hãy chuyển Phạm vi sang "Tổng hợp tất cả các chương" hoặc tiếp tục luyện tập.',
    unansweredReviewComplete: 'Hoàn thành ôn câu chưa làm',
    closeSidebarLabel: 'Đóng thanh bên',
    openSidebarLabel: 'Mở thanh bên',
    bookmarkSave: 'Lưu câu này',
    bookmarkSaved: 'Đã lưu',
    toastQuestionSaved: 'Đã lưu câu hỏi vào danh sách quan trọng!',
    toastQuestionUnsaved: 'Đã bỏ lưu câu hỏi.',
    noSavedTitle: 'Chưa có câu hỏi nào được lưu',
    noSavedDesc: 'Nhấn nút ☆ Lưu câu này ở góc trên thẻ câu hỏi (hoặc phần xem lại Mock Exam) để ghim lại ôn sau.',
    noSavedChapterDesc: 'Chưa có câu hỏi nào được lưu trong chương này. Hãy chuyển Phạm vi sang "Tổng hợp tất cả các chương" hoặc lưu thêm câu hỏi.',
    noWrongChapterDesc: 'Bạn không có câu làm sai nào trong chương này! Hãy chuyển Phạm vi sang "Tổng hợp tất cả các chương" hoặc tiếp tục luyện tập.',
    savedReviewComplete: 'Hoàn thành ôn tập câu đã lưu',
    rndCountLabel: 'Số câu',
    rndCountAll: 'Toàn bộ',
    rndCountN: '{n} câu',
    rndShuffleBtn: '↻ Bốc bộ câu hỏi mới',
    rndSourceBadge: 'Nguồn: {src}',
    rndEmptyTitle: 'Chưa có bài tập cho phạm vi này',
    rndEmptyDesc: 'Hãy chuyển sang "Tổng hợp tất cả các chương" hoặc nhập thêm bài tập từ JSON.',
    rndCompleteTitle: 'Hoàn thành bộ bài tập ngẫu nhiên',
    rndNewSetBtn: 'Bốc bộ câu hỏi mới',
    // Mock Exam
    mockLobbyBadge: 'Mô phỏng Đề thi Chuẩn VGU',
    mockSubjectLabel: 'Môn thi',
    mockCountLabel: 'Số câu hỏi',
    mockDurationLabel: 'Thời gian làm bài',
    mockMinutes: '{m} phút',
    mockQuestionsCount: '{n} câu',
    mockTimerToggleLabel: 'Bật đồng hồ đếm ngược',
    mockTimerToggleHint: 'Tự động nộp bài khi hết giờ. Toàn bộ gợi ý & lời giải được ẩn trong lúc thi.',
    mockStartBtn: 'Bắt đầu thi thử (Start Random Mock Exam)',
    mockPoolInfo: 'Ngân hàng đề: {pool} câu chuẩn VGU (bốc ngẫu nhiên câu hỏi & xáo trộn đáp án mỗi lượt)',
    mockTimeLeft: 'Còn lại',
    mockUntimed: 'Không giới hạn giờ',
    mockQuestionGrid: 'Bảng điều hướng câu hỏi',
    mockFlagBtn: '⚑ Gắn cờ xem lại',
    mockUnflagBtn: '⚑ Đã gắn cờ',
    mockPrevBtn: '← Câu trước',
    mockNextBtn: 'Câu tiếp →',
    mockSubmitBtn: 'Nộp bài (Submit Exam)',
    mockConfirmUnanswered: 'Bạn vẫn còn {n} câu chưa trả lời. Bạn có chắc chắn muốn nộp bài không?',
    mockConfirmSubmit: 'Xác nhận nộp bài thi và chấm điểm ngay?',
    mockTimeUpMsg: 'Hết giờ làm bài! Hệ thống đã tự động nộp bài của bạn.',
    mockResultBadge: 'Kết quả Thi thử',
    mockPassed: 'ĐẠT (Chuẩn VGU ≥ 5.0)',
    mockFailed: 'CHƯA ĐẠT (< 5.0)',
    mockScore100: 'Thang 100 điểm',
    mockScore10: 'Quy đổi thang 10 VGU',
    mockCorrectCount: 'Đúng / Sai',
    mockTimeUsed: 'Thời gian hoàn thành',
    mockGenerateNewBtn: '↻ Thi thử đề mới (Generate New Exam)',
    mockBackLobbyBtn: 'Về sảnh chờ phòng thi',
    mockMistakesSynced: 'Đã tự động lưu {n} câu làm sai vào mục "Ôn câu làm sai" để ôn lại.',
    mockReviewHeading: 'Giải chi tiết từng câu hỏi',
    mockYourAnswer: 'Đáp án bạn chọn:',
    mockCorrectAnswer: 'Đáp án đúng:',
    mockNotAnswered: '(Chưa trả lời)',
    mockLegendAnswered: 'Đã làm',
    mockLegendFlagged: 'Gắn cờ',
    mockLegendEmpty: 'Chưa làm',
    markChapterReviewed: 'Đánh dấu đã ôn chương',
    chapterReviewed: '✓ Đã ôn xong chương',
    markSessionReviewed: 'Đánh dấu đã ôn Session',
    sessionReviewed: '✓ Đã ôn xong Session',
    toastChapterMarked: 'Đã đánh dấu hoàn thành ôn tập chương!',
    toastChapterCleared: 'Đã bỏ đánh dấu ôn tập chương.',
    toastSessionMarked: 'Đã đánh dấu hoàn thành Session!',
    toastSessionCleared: 'Đã bỏ đánh dấu Session.',
    toastBackupDownloaded: 'Đã tải xuống file sao lưu (.json)',
    toastCurriculumUpdated: 'Đã cập nhật dữ liệu & lưu vào localStorage!',
    toastCurriculumReset: 'Đã khôi phục dữ liệu mặc định từ file JSON.',
    toastProcessVerified: 'Đã xác nhận đúng trình tự & lưu tiến độ!',
    confirmReset: 'Khôi phục toàn bộ môn học về dữ liệu JSON mặc định? Các chương bạn tự nhập thêm sẽ bị xóa.',
    reviewedBadge: '✓ Đã ôn',
    openBadge: 'Chưa ôn',
    quizCount: '{solved}/{total} câu',
    coreFormulasCount: '{n} công thức & định lý trọng tâm',
    noFormulasTitle: 'Chưa có công thức trong chương này',
    noFormulasDesc: 'Dùng nút "Nhập / Sao lưu JSON" để thêm công thức từ NotebookLM.',
    paramsControls: 'Thông số & Điều khiển',
    chapterPractice: 'Luyện tập theo chương',
    examPracticeBtn: 'Luyện đề thi (A1–A4)',
    reviewWrongBtn: 'Ôn lại câu đã làm sai',
    // Quiz
    noWrongTitle: 'Không có câu làm sai nào cần ôn!',
    noWrongDesc: 'Bạn đã xử lý hết các lỗi sai. Hãy chuyển sang luyện tập theo chương để thử sức tiếp.',
    goToChapterQuiz: 'Về Bài tập Ngẫu nhiên',
    noQuestionsTitle: 'Chưa có câu hỏi trong chương này',
    noQuestionsDesc: 'Dùng nút "Nhập / Sao lưu JSON" ở thanh bên để thêm bài tập từ NotebookLM.',
    questionCounter: 'Câu {cur} / {total}',
    mcqLabel: 'Trắc nghiệm',
    numericLabel: 'Điền đáp án số',
    sectionPrefix: 'Phần {sec} · ',
    scoreLabel: 'Điểm: {c}/{a}',
    numericPlaceholder: 'Nhập giá trị số...',
    showHint: 'Xem gợi ý từng bước ({cur}/{total})',
    allHintsShown: 'Đã hiện đủ {total} bước gợi ý',
    stepLabel: 'BƯỚC {n}',
    checkAnswer: 'Kiểm tra đáp án',
    nextQuestion: 'Câu tiếp theo →',
    viewSummary: 'Xem tổng kết',
    correctBanner: '✓ Chính xác!',
    wrongBanner: '✕ Chưa chính xác.',
    expectedLabel: 'Đáp án đúng:',
    sessionComplete: 'Hoàn thành phiên luyện tập',
    mistakeReviewComplete: 'Hoàn thành ôn câu sai',
    chapterPracticeComplete: 'Hoàn thành luyện tập chương',
    summaryPerfect: 'Xuất sắc! Bạn đã giải chính xác toàn bộ câu hỏi trong bộ đề này.',
    summaryMissed: 'Các câu làm sai đã được tự động lưu vào mục "Ôn lại câu đã làm sai".',
    practiceAgain: 'Làm lại',
    reviewWrongCount: 'Ôn câu làm sai ({n})',
    // EEN Exam Bar
    eenAllSec: 'Tất cả (A1–A4)',
    eenA1: 'A1: Từ vựng',
    eenA2: 'A2: Đọc hiểu',
    eenA3: 'A3: Datasheet',
    eenA4: 'A4: Giao tiếp KT',
    eenScopeSession: 'Chỉ Session hiện tại',
    eenScopeFull: 'Đề thi thử VGU (Toàn bộ Session)',
    eenTimerLabel: 'Thi thử 90 phút',
    startBtn: 'Bắt đầu',
    pauseBtn: 'Tạm dừng',
    playBtn: 'Chạy',
    resetBtn: 'Đặt lại',
    // EEN Glossary
    searchVocabPlaceholder: 'Tìm thuật ngữ, giải nghĩa hoặc từ khóa (shall, provided that...)',
    currentSession: 'Session hiện tại',
    allSessions: 'Tất cả Session',
    allStatus: 'Mọi trạng thái',
    statusMastered: 'Đã thuộc',
    statusReview: 'Cần ôn lại',
    glossaryMode: 'Bảng từ vựng',
    flashcardsMode: 'Thẻ lật Flashcards',
    noVocabTitle: 'Không tìm thấy thuật ngữ phù hợp',
    noVocabDesc: 'Hãy xóa từ khóa tìm kiếm hoặc chọn "Tất cả Session".',
    cardCounter: 'Thẻ {cur} / {total}',
    clickToFlip: 'Bấm vào thẻ để lật',
    tapToReveal: 'Chạm để xem định nghĩa kỹ thuật & ví dụ mạch điện',
    eceExample: 'Ví dụ thực tế (Mạch / Vi điều khiển):',
    conditionCues: 'Từ khóa điều kiện cần nhớ:',
    prevBtn: '← Trước',
    nextBtn: 'Tiếp →',
    btnMastered: '✓ Đã thuộc',
    btnReview: '↻ Cần ôn lại',
    // EEN Process Builder
    noProcessTitle: 'Chưa có bài tập Quy trình trong Session này',
    noProcessDesc: 'Dùng nút "Nhập / Sao lưu JSON" để thêm bài tập hệ thống nhúng.',
    seqHeading: '1. Sắp xếp trình tự hoạt động: {title}',
    seqCorrectMsg: '✓ Chính xác tuyệt đối! Các bước vận hành hệ thống nhúng đã đúng trình tự logic.',
    seqWrongMsg: 'Một số bước đang sai vị trí (viền đỏ). Hãy kéo-thả hoặc bấm mũi tên ▲/▼ để sắp xếp lại.',
    checkSequence: 'Kiểm tra thứ tự',
    shuffleBtn: 'Xáo trộn',
    showCorrectOrder: 'Xem thứ tự đúng',
    paraHeading: '2. Luyện viết đoạn mô tả quy trình kỹ thuật',
    paraIntro: 'Viết lại quy trình bằng tiếng Anh kỹ thuật chuẩn: dùng thì Hiện tại đơn dạng Bị động (Present Simple Passive), đủ từ nối trình tự và giữ nguyên thông số & đơn vị SI.',
    requiredSpecs: 'Thông số & đơn vị bắt buộc phải giữ nguyên',
    paraPlaceholder: 'First, the ambient signal is measured by... Next, ... Then, ... After that, ... Finally, ...',
    chkConnectors: 'Từ nối trình tự đã dùng ({n}/3 tối thiểu: First, Next, Then, After that, Finally)',
    chkPassive: 'Câu bị động & Thì hiện tại đơn ({note})',
    chkPassivePronoun: 'tránh đại từ nhân xưng I/we/you',
    chkPassiveOk: 'đã có cấu trúc bị động',
    chkPassiveNeed: 'cần thêm "is/are + V3/ed"',
    chkSpecs: 'Giữ nguyên thông số & đơn vị SI ({m}/{t})',
    showModelPara: 'Xem đoạn văn mẫu chuẩn',
    hideModelPara: 'Ẩn đoạn văn mẫu',
    modelDescLabel: 'Đoạn mô tả kỹ thuật mẫu (Model Answer):',
    // JSON Modal
    modalTitle: 'Nhập / Cập nhật Dữ liệu JSON',
    modalSubtitle: 'Dán đoạn JSON xuất từ NotebookLM để tự động thêm chương/Session hoặc bài tập mới mà không cần sửa code.',
    targetSubjectLabel: 'Môn học đích',
    autoDetectOpt: 'Tự nhận diện từ JSON',
    loadSampleBtn: 'Tải mẫu JSON chương mới',
    exportBackupBtn: 'Xuất file sao lưu (.json)',
    jsonPayloadLabel: 'Nội dung JSON (hỗ trợ cả môn, 1 chương/Session, mảng chương hoặc { chapterId, questions/mcqs })',
    resetDefaultBtn: 'Khôi phục mặc định',
    cancelBtn: 'Đóng',
    mergeSaveBtn: 'Gộp & Lưu vào LocalStorage',
    sampleLoadedMsg: 'Đã nạp mẫu JSON chuẩn cho NotebookLM. Nhấn "Gộp & Lưu" để thêm vào ứng dụng.',
    pasteFirstMsg: 'Vui lòng dán nội dung JSON trước khi lưu.',
    mergeSuccessMsg: 'Thành công! Đã thêm {a} chương, cập nhật {u} chương và gộp {q} câu hỏi.',
    // Visualizers
    phyTitle: 'Phòng thí nghiệm Ném xiên & Vector (Projectile Lab)',
    phySubtitle: 'Mô phỏng động học 2D thời gian thực, hiển thị vector vận tốc thành phần (vx, vy) và vận tốc tổng v.',
    phyV0: 'Vận tốc đầu (v₀)',
    phyAngle: 'Góc ném (θ)',
    phyGravity: 'Gia tốc trọng trường (g)',
    phyTime: 'Thanh tua thời gian (t)',
    phyEarth: 'Trái Đất (9.81)',
    phyMoon: 'Mặt Trăng (1.62)',
    phyMars: 'Sao Hỏa (3.71)',
    phyJupiter: 'Sao Mộc (24.8)',
    phyLegend: '<strong>Chú thích Vector:</strong><br/>• <span style="color:#38bdf8">Xanh dương</span> = Vận tốc tổng <strong>v</strong> (tiếp tuyến quỹ đạo)<br/>• <span style="color:#34d399">Xanh lá</span> = Thành phần ngang <strong>vₓ</strong> (không đổi)<br/>• <span style="color:#fbbf24">Vàng</span> = Thành phần đứng <strong>vᵧ</strong> (bằng 0 tại đỉnh)',
    phyTelPos: 'Tọa độ (x, y)',
    phyTelVel: 'Vận tốc (vx, vy)',
    phyTelSpeed: 'Tốc độ |v|',
    phyTelRange: 'Tầm xa R / Thời gian bay T',
    laTitle: 'Biến đổi Tuyến tính Ma trận 2D (Matrix Transformation)',
    laSubtitle: 'Kéo thả trực tiếp vector cơ sở î (xanh) và ĵ (hồng) trên lưới tọa độ hoặc nhập hệ số ma trận 2×2.',
    laEigenOn: 'Vector riêng (Eigenvectors): BẬT',
    laEigenOff: 'Vector riêng (Eigenvectors): TẮT',
    laResetId: 'Ma trận đơn vị (I)',
    laMatLabel: 'Ma trận biến đổi A = [ î\'  ĵ\' ]',
    laPresetsLabel: 'Ma trận mẫu nhanh',
    laPresetShear: 'Trượt ngang (Shear)',
    laPresetRot: 'Quay 45° (Rotation)',
    laPresetScale: 'Co giãn trục (Scale)',
    laPresetSym: 'Đối xứng (λ thực)',
    laPresetReflect: 'Đối xứng trục X',
    laPresetSingular: 'Suy biến (det=0)',
    laTip: '<strong>Mẹo tương tác:</strong> Kéo thả đầu mút <span style="color:#38bdf8">î\'</span> hoặc <span style="color:#f472b6">ĵ\'</span> trên Canvas. Đường nét đứt vàng là phương <strong>Vector riêng (Eigenvectors)</strong> thỏa mãn A·v = λv.',
    laTelDet: 'Định thức det(A)',
    laTelTrace: 'Vết ma trận tr(A)',
    laTelEigen: 'Trị riêng (Eigenvalues)',
    laTelStatus: 'Trạng thái không gian',
    laStatusSingular: 'Suy biến (Hạng < 2)',
    laStatusPos: 'Khả nghịch (Giữ hướng)',
    laStatusNeg: 'Khả nghịch (Đảo hướng)',
    calcTitle: 'Đạo hàm & Tổng Riemann (Derivative & Riemann Sum)',
    calcSubtitle: 'Khám phá hệ số góc tiếp tuyến f\'(x₀) và xấp xỉ diện tích tích phân xác định bằng tổng Riemann.',
    calcLeft: 'Riemann Trái (Left)',
    calcMid: 'Riemann Giữa (Midpoint)',
    calcRight: 'Riemann Phải (Right)',
    calcFnLabel: 'Hàm số f(x)',
    calcFnSyntax: 'Cú pháp Toán / JS',
    calcPresetQuad: 'Bậc hai (Parabol)',
    calcPresetCubic: 'Bậc ba (Cubic)',
    calcPresetGauss: 'Chuông Gauss',
    calcX0: 'Điểm tiếp tuyến (x₀)',
    calcN: 'Số hình chữ nhật (n)',
    calcBounds: 'Cận tích phân [a, b]',
    calcGuide: '<strong>Hướng dẫn trực quan:</strong> Trượt <strong>x₀</strong> để quan sát tiếp tuyến vàng, tăng <strong>n</strong> để thấy Tổng Riemann (Riemann Sum) hội tụ về tích phân chính xác.',
    calcTelSlope: 'f(x₀) & Đạo hàm f\'(x₀)',
    calcTelRiemann: 'Tổng Riemann (n={n})',
    calcTelExact: 'Tích phân chính xác ∫',
    calcTelErr: 'Sai số xấp xỉ |Δ|',
    // GitHub Gist Cloud Sync
    dataSyncBtn: '☁ Đồng bộ Cloud / JSON',
    modalTabCloud: '☁ Đồng bộ GitHub Gist',
    modalTabLocal: '⇄ Nhập / Xuất JSON cục bộ',
    gistDesc: 'Đồng bộ 2 chiều toàn bộ 4 môn học, tiến độ, trạng thái Flashcard và câu làm sai giữa các thiết bị qua Secret Gist riêng tư.',
    gistTokenLabel: 'GitHub Personal Access Token (cần cấp quyền "gist")',
    gistTokenPlaceholder: 'ghp_xxxxxxxxxxxxxxxxxxxx',
    gistIdLabel: 'Gist ID (tùy chọn — để trống sẽ tự tạo Secret Gist mới khi Push lần đầu)',
    gistIdPlaceholder: 'Tự động tạo ở lần Push đầu tiên, hoặc dán Gist ID có sẵn',
    gistAutoPullLabel: 'Tự động tải về khi mở web (Auto-Pull on Startup)',
    gistAutoPullHint: 'Tự động kéo dữ liệu mới nhất từ Gist mỗi khi khởi động VGU STEM Studio.',
    gistSaveConfigBtn: 'Lưu cấu hình',
    gistClearBtn: 'Ngắt kết nối / Xóa Token',
    gistPushBtn: '↑ Đẩy lên Gist (Push)',
    gistPullBtn: '↓ Tải từ Gist (Pull)',
    gistLastSynced: 'Đồng bộ lần cuối: {time}',
    gistNeverSynced: 'Chưa đồng bộ lần nào',
    gistSyncingPush: 'Đang tải dữ liệu lên GitHub Gist...',
    gistSyncingPull: 'Đang tải dữ liệu từ GitHub Gist...',
    gistConfigSaved: 'Đã lưu cấu hình GitHub Gist trên trình duyệt.',
    gistDisconnected: 'Đã ngắt kết nối và xóa sạch Token khỏi trình duyệt này.',
    gistPushCreated: 'Đã tạo Secret Gist mới và đồng bộ thành công! Gist ID đã được tự lưu.',
    gistPushSuccess: 'Đã đẩy toàn bộ dữ liệu 4 môn & tiến độ lên GitHub Gist!',
    gistPullSuccess: 'Đã tải dữ liệu mới nhất từ GitHub Gist và làm mới giao diện!',
    gistAutoPullToast: 'Cloud Sync: Đã tự động đồng bộ dữ liệu mới nhất từ Gist.',
    gistErrNoToken: 'Vui lòng nhập GitHub Personal Access Token (có quyền "gist") trước.',
    gistErrNoGistId: 'Vui lòng nhập Gist ID, hoặc nhấn "Đẩy lên Gist" để tự tạo Secret Gist mới.',
    gistErrAuth: 'Lỗi xác thực (401). GitHub Token không hợp lệ hoặc đã hết hạn.',
    gistErrForbidden: 'Bị từ chối truy cập (403). Hãy kiểm tra Token đã có quyền "gist" hay chưa.',
    gistErrNotFound: 'Không tìm thấy Gist (404). Vui lòng kiểm tra lại Gist ID.',
    gistErrMissingFile: 'Không tìm thấy file "vgu-stem-studio-data.json" trong Gist này.',
    gistErrNetwork: 'Lỗi kết nối mạng. Vui lòng kiểm tra Internet và thử lại.',
    gistErrBadJson: 'File trên Gist không đúng định dạng JSON của VGU STEM Studio.',
  },
};

/**
 * Translate a UI dictionary key with optional `{placeholder}` interpolation.
 */
export function t(key, params = {}) {
  const dict = I18N[currentLang] || I18N.en;
  let str = dict[key] ?? I18N.en[key] ?? key;
  for (const [k, v] of Object.entries(params)) {
    str = str.replaceAll(`{${k}}`, String(v));
  }
  return str;
}

const SUBJECT_FILES = {
  physics: './data/physics.json',
  linalg: './data/linalg.json',
  calculus: './data/calculus.json',
  english_eng: './data/english_eng.json',
};

const ALL_SUBJECT_KEYS = Object.keys(SUBJECT_FILES);

/**
 * Utility: Safely render all KaTeX expressions inside a DOM element.
 * Supports $$...$$, $...$, \[...\], and \(...\).
 */
export function renderMath(element) {
  if (!element) return;
  if (typeof window.renderMathInElement !== 'function') {
    // Retry briefly if KaTeX defer script is still initializing
    setTimeout(() => {
      if (typeof window.renderMathInElement === 'function') {
        renderMath(element);
      }
    }, 150);
    return;
  }

  window.renderMathInElement(element, {
    delimiters: [
      { left: '$$', right: '$$', display: true },
      { left: '$', right: '$', display: false },
      { left: '\\[', right: '\\]', display: true },
      { left: '\\(', right: '\\)', display: false },
    ],
    throwOnError: false,
    strict: 'ignore',
  });
}

export class DataManager {
  constructor() {
    this.defaults = {};
    this.curriculum = {};
    this.customCurriculumAdditions = this.loadCustomAdditions();
    this._needsLocalProgressCleanup = false;
    this.progress = this.loadProgress();
    this.gistConfig = this.loadGistConfig();
  }

  /**
   * Always load fresh static curriculum from repo ./data/*.json,
   * clear any stale legacy curriculum cache on version bump, and
   * overlay only the user's manual customCurriculumAdditions.
   */
  async init() {
    const cacheBuster = Date.now();
    const entries = Object.entries(SUBJECT_FILES);
    const results = await Promise.all(
      entries.map(async ([key, url]) => {
        const freshUrl = `${url}?t=${cacheBuster}`;
        const response = await fetch(freshUrl, { cache: 'no-store' });
        if (!response.ok) {
          throw new Error(`Failed to fetch ${freshUrl} (HTTP ${response.status})`);
        }
        const json = await response.json();
        return [key, json];
      })
    );

    for (const [key, data] of results) {
      this.defaults[key] = structuredClone(data);
    }

    // Clear stale legacy localStorage curriculum cache when CURRICULUM_VERSION is incremented
    try {
      const storedVersion = localStorage.getItem(STORAGE_KEYS.CURRICULUM_VERSION);
      if (storedVersion !== String(CURRICULUM_VERSION)) {
        localStorage.removeItem(STORAGE_KEYS.CURRICULUM);
        localStorage.setItem(STORAGE_KEYS.CURRICULUM_VERSION, String(CURRICULUM_VERSION));
      }
    } catch {
      // ignore storage errors
    }

    // Static curriculum ALWAYS starts fresh from repo data/*.json
    this.curriculum = structuredClone(this.defaults);

    // Overlay any user-imported chapters/questions stored in customCurriculumAdditions
    this.customCurriculumAdditions = this.loadCustomAdditions();
    this.applyCustomAdditions();

    // Ensure all stored wrongAnswers, savedQuestions, and skippedQuestions have accurate subjectId & chapterId now that curriculum is loaded
    const beforeWrong = JSON.stringify(this.progress.wrongAnswers);
    const beforeSaved = JSON.stringify(this.progress.savedQuestions);
    const beforeSkipped = JSON.stringify(this.progress.skippedQuestions);
    this.progress.wrongAnswers = this.normalizeWrongList(this.progress.wrongAnswers);
    this.progress.savedQuestions = this.normalizeSavedList(this.progress.savedQuestions);
    this.progress.skippedQuestions = this.normalizeSkippedList(this.progress.skippedQuestions);
    if (
      this._needsLocalProgressCleanup ||
      JSON.stringify(this.progress.wrongAnswers) !== beforeWrong ||
      JSON.stringify(this.progress.savedQuestions) !== beforeSaved ||
      JSON.stringify(this.progress.skippedQuestions) !== beforeSkipped
    ) {
      this._needsLocalProgressCleanup = false;
      this.saveProgress();
    }

    return this.curriculum;
  }

  loadCustomAdditions() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CUSTOM_ADDITIONS);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (err) {
      console.warn('Could not parse customCurriculumAdditions in localStorage:', err);
      return {};
    }
  }

  saveCustomAdditions() {
    try {
      localStorage.setItem(
        STORAGE_KEYS.CUSTOM_ADDITIONS,
        JSON.stringify(this.customCurriculumAdditions)
      );
      localStorage.setItem(STORAGE_KEYS.CURRICULUM_VERSION, String(CURRICULUM_VERSION));
    } catch (err) {
      console.warn('Could not save customCurriculumAdditions to localStorage:', err);
    }
  }

  /**
   * Merge a single chapter/patch object into a subject inside this.curriculum.
   * Returns { added, updated, questionsAdded, normalizedChapter }.
   */
  mergeChapterIntoSubject(subjectKey, rawChapter) {
    const subject = this.curriculum[subjectKey];
    if (!subject) throw new Error(`Unknown subject "${subjectKey}".`);
    if (!rawChapter.title && !rawChapter.id) {
      throw new Error('Each chapter must have at least a "title" or "id".');
    }

    const chapterId =
      rawChapter.id ||
      `${subjectKey}-custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const normalizedFormulas = Array.isArray(rawChapter.formulas) ? rawChapter.formulas : [];
    const rawQuestions = Array.isArray(rawChapter.questions)
      ? rawChapter.questions
      : Array.isArray(rawChapter.mcqs)
      ? rawChapter.mcqs
      : [];
    const normalizedQuestions = rawQuestions.map((q, idx) => ({
      ...q,
      id: q.id || `${chapterId}-q-${Date.now()}-${idx}`,
      type: q.type || (Array.isArray(q.options) ? 'mcq' : 'numeric'),
      hints: Array.isArray(q.hints) ? q.hints : [],
    }));
    const normalizedVocab = (Array.isArray(rawChapter.vocabulary) ? rawChapter.vocabulary : []).map(
      (v, idx) => ({
        ...v,
        id: v.id || `${chapterId}-v-${Date.now()}-${idx}`,
        conditionKeywords: Array.isArray(v.conditionKeywords) ? v.conditionKeywords : [],
      })
    );
    const normalizedTasks = (
      Array.isArray(rawChapter.processTasks) ? rawChapter.processTasks : []
    ).map((t, idx) => ({
      ...t,
      id: t.id || `${chapterId}-p-${Date.now()}-${idx}`,
      keySpecs: Array.isArray(t.keySpecs) ? t.keySpecs : [],
      steps: Array.isArray(t.steps) ? t.steps : [],
    }));

    const isEen = subjectKey === 'english_eng';
    const existing = subject.chapters.find((c) => c.id === chapterId);
    let added = 0;
    let updated = 0;
    let questionsAdded = 0;

    if (existing) {
      if (rawChapter.title) existing.title = rawChapter.title;
      if (rawChapter.summary) existing.summary = rawChapter.summary;

      if (normalizedFormulas.length) {
        existing.formulas = existing.formulas || [];
        for (const f of normalizedFormulas) {
          if (!existing.formulas.some((ef) => ef.title === f.title)) {
            existing.formulas.push(structuredClone(f));
          }
        }
      }

      if (normalizedVocab.length) {
        existing.vocabulary = existing.vocabulary || [];
        for (const v of normalizedVocab) {
          if (!existing.vocabulary.some((ev) => ev.term === v.term)) {
            existing.vocabulary.push(structuredClone(v));
          }
        }
      }

      if (normalizedTasks.length) {
        existing.processTasks = existing.processTasks || [];
        for (const t of normalizedTasks) {
          if (!existing.processTasks.some((et) => et.title === t.title)) {
            existing.processTasks.push(structuredClone(t));
          }
        }
      }

      const qKey = isEen ? 'mcqs' : 'questions';
      existing[qKey] = existing[qKey] || [];
      for (const q of normalizedQuestions) {
        if (!existing[qKey].some((eq) => eq.id === q.id)) {
          existing[qKey].push(structuredClone(q));
          questionsAdded += 1;
        }
      }
      updated = 1;
    } else {
      const newEntry = {
        id: chapterId,
        title: rawChapter.title || chapterId,
        summary: rawChapter.summary || 'Imported session/chapter notes and practice problems.',
      };
      if (isEen) {
        newEntry.vocabulary = structuredClone(normalizedVocab);
        newEntry.mcqs = structuredClone(normalizedQuestions);
        newEntry.processTasks = structuredClone(normalizedTasks);
      } else {
        newEntry.formulas = structuredClone(normalizedFormulas);
        newEntry.questions = structuredClone(normalizedQuestions);
      }
      subject.chapters.push(newEntry);
      added = 1;
      questionsAdded = normalizedQuestions.length;
    }

    const normalizedChapter = {
      id: chapterId,
      ...(rawChapter.title ? { title: rawChapter.title } : {}),
      ...(rawChapter.summary ? { summary: rawChapter.summary } : {}),
      ...(normalizedFormulas.length ? { formulas: normalizedFormulas } : {}),
      ...(normalizedQuestions.length
        ? { [isEen ? 'mcqs' : 'questions']: normalizedQuestions }
        : {}),
      ...(normalizedVocab.length ? { vocabulary: normalizedVocab } : {}),
      ...(normalizedTasks.length ? { processTasks: normalizedTasks } : {}),
    };

    return { added, updated, questionsAdded, normalizedChapter };
  }

  /**
   * Re-apply all user-imported customCurriculumAdditions on top of fresh repo defaults.
   */
  applyCustomAdditions() {
    for (const key of ALL_SUBJECT_KEYS) {
      const additions = this.customCurriculumAdditions?.[key];
      if (!Array.isArray(additions) || additions.length === 0) continue;
      for (const rawChapter of additions) {
        try {
          this.mergeChapterIntoSubject(key, rawChapter);
        } catch (err) {
          console.warn(`Skipping invalid custom addition in ${key}:`, err);
        }
      }
    }
  }

  /**
   * Record a manually imported chapter/patch into customCurriculumAdditions.
   */
  recordCustomAddition(subjectKey, normalizedChapter) {
    if (!Array.isArray(this.customCurriculumAdditions[subjectKey])) {
      this.customCurriculumAdditions[subjectKey] = [];
    }
    const list = this.customCurriculumAdditions[subjectKey];
    const existing = list.find((c) => c.id === normalizedChapter.id);
    if (!existing) {
      list.push(structuredClone(normalizedChapter));
      return;
    }
    if (normalizedChapter.title) existing.title = normalizedChapter.title;
    if (normalizedChapter.summary) existing.summary = normalizedChapter.summary;

    const appendUnique = (arrKey, idField) => {
      if (!Array.isArray(normalizedChapter[arrKey])) return;
      existing[arrKey] = existing[arrKey] || [];
      for (const item of normalizedChapter[arrKey]) {
        if (!existing[arrKey].some((e) => e[idField] === item[idField])) {
          existing[arrKey].push(structuredClone(item));
        }
      }
    };
    appendUnique('formulas', 'title');
    appendUnique('questions', 'id');
    appendUnique('mcqs', 'id');
    appendUnique('vocabulary', 'term');
    appendUnique('processTasks', 'title');
  }

  /**
   * Infer a valid subjectId ("physics" | "linalg" | "calculus" | "english_eng")
   * from a questionId or chapterId prefix, falling back to scanning loaded curriculum.
   */
  inferSubjectIdFromQuestionId(questionId, chapterId = '') {
    const qid = String(questionId || '').trim().toLowerCase();
    if (qid.startsWith('phy-') || qid.startsWith('physics-')) return 'physics';
    if (qid.startsWith('la-') || qid.startsWith('linalg-')) return 'linalg';
    if (qid.startsWith('calc-') || qid.startsWith('calculus-')) return 'calculus';
    if (qid.startsWith('een-') || qid.startsWith('english_eng-')) return 'english_eng';

    const cid = String(chapterId || '').trim().toLowerCase();
    if (cid.startsWith('phy-') || cid.startsWith('physics-')) return 'physics';
    if (cid.startsWith('la-') || cid.startsWith('linalg-')) return 'linalg';
    if (cid.startsWith('calc-') || cid.startsWith('calculus-')) return 'calculus';
    if (cid.startsWith('een-') || cid.startsWith('english_eng-')) return 'english_eng';

    for (const key of ALL_SUBJECT_KEYS) {
      if (this.curriculum[key] && this.findQuestionById(key, chapterId, questionId)) {
        return key;
      }
    }
    return null;
  }

  /**
   * Look up a questionId in the loaded curriculum to resolve its exact
   * { subjectId, chapterId } pair (used to backfill legacy entries missing chapterId).
   */
  resolveQuestionLocation(subjectId = '', chapterId = '', questionId = '') {
    const qid = String(questionId || '').trim();
    let resolvedSubjectId = ALL_SUBJECT_KEYS.includes(subjectId)
      ? subjectId
      : this.inferSubjectIdFromQuestionId(qid, chapterId) || '';
    let resolvedChapterId = typeof chapterId === 'string' ? chapterId.trim() : '';

    if (!qid) {
      return { subjectId: resolvedSubjectId, chapterId: resolvedChapterId };
    }

    const chapterHasQuestion = (ch) =>
      this.getChapterQuestions(ch).some((q) => q.id === qid) ||
      (ch.summerExercises || []).some((q) => q.id === qid);

    // 1. Check the given subject first
    if (resolvedSubjectId && this.curriculum[resolvedSubjectId]) {
      const subj = this.curriculum[resolvedSubjectId];
      if (resolvedChapterId && resolvedChapterId !== 'mock-exam') {
        const directCh = (subj.chapters || []).find((c) => c.id === resolvedChapterId);
        if (directCh && chapterHasQuestion(directCh)) {
          return { subjectId: resolvedSubjectId, chapterId: directCh.id };
        }
      }
      for (const ch of subj.chapters || []) {
        if (chapterHasQuestion(ch)) {
          return { subjectId: resolvedSubjectId, chapterId: ch.id };
        }
      }
      if (Array.isArray(subj.mockExamPool)) {
        const mockQ = subj.mockExamPool.find((q) => q.id === qid);
        if (mockQ) {
          return {
            subjectId: resolvedSubjectId,
            chapterId: mockQ.chapterId || resolvedChapterId || 'mock-exam',
          };
        }
      }
    }

    // 2. Fallback: scan all loaded subjects in curriculum
    for (const key of ALL_SUBJECT_KEYS) {
      const subj = this.curriculum[key];
      if (!subj) continue;
      for (const ch of subj.chapters || []) {
        if (chapterHasQuestion(ch)) {
          return { subjectId: key, chapterId: ch.id };
        }
      }
      if (Array.isArray(subj.mockExamPool)) {
        const mockQ = subj.mockExamPool.find((q) => q.id === qid);
        if (mockQ) {
          return {
            subjectId: key,
            chapterId: mockQ.chapterId || resolvedChapterId || 'mock-exam',
          };
        }
      }
    }

    return { subjectId: resolvedSubjectId, chapterId: resolvedChapterId };
  }

  /**
   * Normalize wrongAnswers / wrongQuestions entries so every item has
   * { questionId, subjectId, chapterId } with valid subjectId and chapterId.
   */
  normalizeWrongList(rawList) {
    if (!Array.isArray(rawList)) return [];
    const byId = new Map();

    for (const raw of rawList) {
      let questionId = '';
      let chapterId = '';
      let subjectId = '';

      if (typeof raw === 'string') {
        questionId = raw.trim();
      } else if (raw && typeof raw === 'object') {
        questionId = String(raw.questionId || raw.id || '').trim();
        chapterId = typeof raw.chapterId === 'string' ? raw.chapterId.trim() : '';
        subjectId = typeof raw.subjectId === 'string' ? raw.subjectId.trim() : '';
      }

      if (!questionId) continue;

      const locInfo = this.resolveQuestionLocation(subjectId, chapterId, questionId);
      const finalSubjectId = locInfo.subjectId;
      const finalChapterId = locInfo.chapterId;

      const existing = byId.get(questionId);
      if (
        !existing ||
        (!existing.subjectId && finalSubjectId) ||
        (!existing.chapterId && finalChapterId)
      ) {
        byId.set(questionId, {
          questionId,
          subjectId: finalSubjectId || existing?.subjectId || '',
          chapterId: finalChapterId || existing?.chapterId || '',
        });
      }
    }

    return Array.from(byId.values());
  }

  /**
   * Normalize savedQuestions entries so every item has
   * { questionId, subjectId, chapterId, savedAt }.
   */
  normalizeSavedList(rawList) {
    if (!Array.isArray(rawList)) return [];
    const byId = new Map();

    for (const raw of rawList) {
      let questionId = '';
      let chapterId = '';
      let subjectId = '';
      let savedAt = '';

      if (typeof raw === 'string') {
        questionId = raw.trim();
      } else if (raw && typeof raw === 'object') {
        questionId = String(raw.questionId || raw.id || '').trim();
        chapterId = typeof raw.chapterId === 'string' ? raw.chapterId.trim() : '';
        subjectId = typeof raw.subjectId === 'string' ? raw.subjectId.trim() : '';
        savedAt = typeof raw.savedAt === 'string' && raw.savedAt ? raw.savedAt : '';
      }

      if (!questionId) continue;

      const locInfo = this.resolveQuestionLocation(subjectId, chapterId, questionId);
      const finalSubjectId = locInfo.subjectId;
      const finalChapterId = locInfo.chapterId;

      const existing = byId.get(questionId);
      if (
        !existing ||
        (!existing.subjectId && finalSubjectId) ||
        (!existing.chapterId && finalChapterId)
      ) {
        byId.set(questionId, {
          questionId,
          subjectId: finalSubjectId || existing?.subjectId || '',
          chapterId: finalChapterId || existing?.chapterId || '',
          savedAt: savedAt || existing?.savedAt || new Date().toISOString(),
        });
      }
    }

    return Array.from(byId.values());
  }

  /**
   * Normalize skippedQuestions entries so every item has
   * { questionId, subjectId, chapterId, skippedAt }.
   */
  normalizeSkippedList(rawList) {
    if (!Array.isArray(rawList)) return [];
    const byId = new Map();

    for (const raw of rawList) {
      let questionId = '';
      let chapterId = '';
      let subjectId = '';
      let skippedAt = '';

      if (typeof raw === 'string') {
        questionId = raw.trim();
      } else if (raw && typeof raw === 'object') {
        questionId = String(raw.questionId || raw.id || '').trim();
        chapterId = typeof raw.chapterId === 'string' ? raw.chapterId.trim() : '';
        subjectId = typeof raw.subjectId === 'string' ? raw.subjectId.trim() : '';
        skippedAt = typeof raw.skippedAt === 'string' && raw.skippedAt ? raw.skippedAt : '';
      }

      if (!questionId) continue;

      const locInfo = this.resolveQuestionLocation(subjectId, chapterId, questionId);
      const finalSubjectId = locInfo.subjectId;
      const finalChapterId = locInfo.chapterId;

      const existing = byId.get(questionId);
      if (
        !existing ||
        (!existing.subjectId && finalSubjectId) ||
        (!existing.chapterId && finalChapterId)
      ) {
        byId.set(questionId, {
          questionId,
          subjectId: finalSubjectId || existing?.subjectId || '',
          chapterId: finalChapterId || existing?.chapterId || '',
          skippedAt: skippedAt || existing?.skippedAt || new Date().toISOString(),
        });
      }
    }

    return Array.from(byId.values());
  }

  createEmptyProgress() {
    return {
      completedChapters: [],
      wrongAnswers: [], // Array of { questionId, subjectId, chapterId }
      savedQuestions: [], // Array of { questionId, subjectId, chapterId, savedAt }
      skippedQuestions: [], // Array of { questionId, subjectId, chapterId, skippedAt }
      masteredFormulas: [],
      flashcardProgress: {}, // Map of { [vocabId]: 'mastered' | 'review' }
      quizStats: {
        correctQuestions: [],
        completedProcessTasks: [],
      },
    };
  }

  /**
   * Strictly filter raw progress data (from localStorage or GitHub Gist)
   * using SYNC_PROGRESS_KEYS whitelist. Never copies unknown/legacy keys
   * (such as curriculum, subjects, chapters, questions, mockExamPool, etc.).
   */
  extractWhitelistedProgress(rawData) {
    const clean = this.createEmptyProgress();
    if (!rawData || typeof rawData !== 'object' || Array.isArray(rawData)) {
      return { data: clean, hasLegacyOrExtraKeys: false, hasProgressData: false };
    }

    const topKeys = Object.keys(rawData);
    const hasUnknownTopKeys = topKeys.some((k) => !SYNC_PROGRESS_KEYS.includes(k));
    const missingWhitelistKeys = SYNC_PROGRESS_KEYS.some(
      (k) => !Object.prototype.hasOwnProperty.call(rawData, k)
    );

    const legacyProgress =
      rawData.progress && typeof rawData.progress === 'object' && !Array.isArray(rawData.progress)
        ? rawData.progress
        : {};

    const hasProgressData =
      SYNC_PROGRESS_KEYS.some((k) => Object.prototype.hasOwnProperty.call(rawData, k)) ||
      Array.isArray(rawData.reviewedChapters) ||
      Array.isArray(rawData.wrongQuestions) ||
      Array.isArray(rawData.correctQuestions) ||
      (rawData.vocabStatus && typeof rawData.vocabStatus === 'object') ||
      Array.isArray(rawData.completedProcessTasks) ||
      Array.isArray(legacyProgress.reviewedChapters) ||
      Array.isArray(legacyProgress.completedChapters) ||
      Array.isArray(legacyProgress.correctQuestions) ||
      Array.isArray(legacyProgress.wrongQuestions) ||
      Array.isArray(legacyProgress.wrongAnswers) ||
      Array.isArray(legacyProgress.savedQuestions) ||
      Array.isArray(legacyProgress.skippedQuestions) ||
      Array.isArray(legacyProgress.masteredFormulas) ||
      (legacyProgress.vocabStatus && typeof legacyProgress.vocabStatus === 'object') ||
      (legacyProgress.flashcardProgress && typeof legacyProgress.flashcardProgress === 'object') ||
      Array.isArray(legacyProgress.completedProcessTasks) ||
      (legacyProgress.quizStats && typeof legacyProgress.quizStats === 'object');

    const rawCompleted = Array.isArray(rawData.completedChapters)
      ? rawData.completedChapters
      : Array.isArray(rawData.reviewedChapters)
      ? rawData.reviewedChapters
      : Array.isArray(legacyProgress.completedChapters)
      ? legacyProgress.completedChapters
      : Array.isArray(legacyProgress.reviewedChapters)
      ? legacyProgress.reviewedChapters
      : [];

    const rawWrong = Array.isArray(rawData.wrongAnswers)
      ? rawData.wrongAnswers
      : Array.isArray(rawData.wrongQuestions)
      ? rawData.wrongQuestions
      : Array.isArray(legacyProgress.wrongAnswers)
      ? legacyProgress.wrongAnswers
      : Array.isArray(legacyProgress.wrongQuestions)
      ? legacyProgress.wrongQuestions
      : [];

    const rawSaved = Array.isArray(rawData.savedQuestions)
      ? rawData.savedQuestions
      : Array.isArray(legacyProgress.savedQuestions)
      ? legacyProgress.savedQuestions
      : [];

    const rawSkipped = Array.isArray(rawData.skippedQuestions)
      ? rawData.skippedQuestions
      : Array.isArray(legacyProgress.skippedQuestions)
      ? legacyProgress.skippedQuestions
      : [];

    const rawMastered = Array.isArray(rawData.masteredFormulas)
      ? rawData.masteredFormulas
      : Array.isArray(legacyProgress.masteredFormulas)
      ? legacyProgress.masteredFormulas
      : [];

    const rawFlashcards =
      rawData.flashcardProgress &&
      typeof rawData.flashcardProgress === 'object' &&
      !Array.isArray(rawData.flashcardProgress)
        ? rawData.flashcardProgress
        : rawData.vocabStatus &&
          typeof rawData.vocabStatus === 'object' &&
          !Array.isArray(rawData.vocabStatus)
        ? rawData.vocabStatus
        : legacyProgress.flashcardProgress &&
          typeof legacyProgress.flashcardProgress === 'object' &&
          !Array.isArray(legacyProgress.flashcardProgress)
        ? legacyProgress.flashcardProgress
        : legacyProgress.vocabStatus &&
          typeof legacyProgress.vocabStatus === 'object' &&
          !Array.isArray(legacyProgress.vocabStatus)
        ? legacyProgress.vocabStatus
        : {};

    const rawQuizStatsObj =
      rawData.quizStats &&
      typeof rawData.quizStats === 'object' &&
      !Array.isArray(rawData.quizStats)
        ? rawData.quizStats
        : legacyProgress.quizStats &&
          typeof legacyProgress.quizStats === 'object' &&
          !Array.isArray(legacyProgress.quizStats)
        ? legacyProgress.quizStats
        : {};

    const rawCorrect = Array.isArray(rawQuizStatsObj.correctQuestions)
      ? rawQuizStatsObj.correctQuestions
      : Array.isArray(rawData.correctQuestions)
      ? rawData.correctQuestions
      : Array.isArray(legacyProgress.correctQuestions)
      ? legacyProgress.correctQuestions
      : [];

    const rawProcessTasks = Array.isArray(rawQuizStatsObj.completedProcessTasks)
      ? rawQuizStatsObj.completedProcessTasks
      : Array.isArray(rawData.completedProcessTasks)
      ? rawData.completedProcessTasks
      : Array.isArray(legacyProgress.completedProcessTasks)
      ? legacyProgress.completedProcessTasks
      : [];

    const candidates = {
      completedChapters: rawCompleted.filter((id) => typeof id === 'string' && id.trim()),
      wrongAnswers: this.normalizeWrongList(rawWrong),
      savedQuestions: this.normalizeSavedList(rawSaved),
      skippedQuestions: this.normalizeSkippedList(rawSkipped),
      masteredFormulas: rawMastered.filter((id) => typeof id === 'string' && id.trim()),
      flashcardProgress: { ...rawFlashcards },
      quizStats: {
        ...rawQuizStatsObj,
        correctQuestions: rawCorrect.filter((id) => typeof id === 'string' && id.trim()),
        completedProcessTasks: rawProcessTasks.filter((id) => typeof id === 'string' && id.trim()),
      },
    };

    // Assign ONLY each valid key in SYNC_PROGRESS_KEYS individually (never Object.assign rawData)
    for (const key of SYNC_PROGRESS_KEYS) {
      clean[key] = candidates[key];
    }

    const normalizedChanged =
      JSON.stringify(rawData.wrongAnswers) !== JSON.stringify(clean.wrongAnswers) ||
      JSON.stringify(rawData.savedQuestions) !== JSON.stringify(clean.savedQuestions) ||
      JSON.stringify(rawData.skippedQuestions) !== JSON.stringify(clean.skippedQuestions);

    return {
      data: clean,
      hasLegacyOrExtraKeys: hasUnknownTopKeys || missingWhitelistKeys || normalizedChanged,
      hasProgressData,
    };
  }

  /**
   * Assign strictly whitelisted progress keys into this.progress one by one.
   */
  applyWhitelistedProgress(sanitized) {
    const next = this.createEmptyProgress();
    for (const key of SYNC_PROGRESS_KEYS) {
      if (Object.prototype.hasOwnProperty.call(sanitized, key)) {
        next[key] = sanitized[key];
      }
    }
    this.progress = next;
  }

  loadProgress() {
    const fallback = this.createEmptyProgress();
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PROGRESS);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return fallback;

      const { data, hasLegacyOrExtraKeys } = this.extractWhitelistedProgress(parsed);
      if (hasLegacyOrExtraKeys) {
        this._needsLocalProgressCleanup = true;
      }
      return data;
    } catch {
      return fallback;
    }
  }

  saveProgress() {
    try {
      localStorage.setItem(
        STORAGE_KEYS.PROGRESS,
        JSON.stringify(this.buildUnifiedCloudPayload())
      );
    } catch (err) {
      console.warn('Could not save progress to localStorage:', err);
    }
  }

  getSubject(subjectId) {
    return this.curriculum[subjectId] || null;
  }

  getChapter(subjectId, chapterId) {
    const subject = this.getSubject(subjectId);
    if (!subject) return null;
    return subject.chapters.find((ch) => ch.id === chapterId) || subject.chapters[0] || null;
  }

  /**
   * Helper: Retrieve quiz questions from a chapter whether stored under
   * "questions" (STEM subjects) or "mcqs" (English for Engineering).
   */
  getChapterQuestions(chapter) {
    if (!chapter) return [];
    if (Array.isArray(chapter.questions) && chapter.questions.length > 0) {
      return chapter.questions;
    }
    if (Array.isArray(chapter.mcqs) && chapter.mcqs.length > 0) {
      return chapter.mcqs;
    }
    return [];
  }

  /**
   * Helper: Retrieve active practice questions for a chapter.
   * Prioritizes `summerExercises` when present (e.g., Calculus 1 Summer 2026 pool),
   * falling back to `questions` / `mcqs`.
   */
  getChapterPracticeQuestions(chapter) {
    if (!chapter) return [];
    if (Array.isArray(chapter.summerExercises) && chapter.summerExercises.length > 0) {
      return chapter.summerExercises;
    }
    return this.getChapterQuestions(chapter);
  }

  /**
   * Retrieve Random Exercise pool for a subject/chapter (deduplicated by question ID).
   * For Calculus 1, prioritizes `summerExercises` (Summer 2026) with fallback to `questions`.
   */
  getRandomExercisePool(subjectId, chapterId, scope = 'chapter') {
    const subject = this.getSubject(subjectId);
    if (!subject) return [];

    const chapters =
      scope === 'all'
        ? subject.chapters
        : [this.getChapter(subjectId, chapterId)].filter(Boolean);

    const entries = [];
    const seen = new Set();
    for (const ch of chapters) {
      const list =
        subjectId === 'calculus'
          ? this.getChapterPracticeQuestions(ch)
          : this.getChapterQuestions(ch);

      for (const q of list) {
        if (!q || !q.id || seen.has(q.id)) continue;
        seen.add(q.id);
        entries.push({
          subjectId,
          chapterId: ch.id,
          chapterTitle: ch.title,
          chapterObj: ch,
          question: q,
        });
      }
    }
    return entries;
  }

  /**
   * Retrieve the Mock Exam bank for a subject.
   * - Calculus 1: 22-question official ECE 2024 & 2025 pool (`mockExamPool`).
   * - Other 3 subjects: merged `mockExamPool` + all chapter questions (deduplicated).
   */
  getMockExamPool(subjectId) {
    const subject = this.getSubject(subjectId);
    if (!subject) return [];

    const pool = [];
    const seen = new Set();

    const addEntry = (q, chapterId, chapterObj) => {
      if (!q || !q.id || seen.has(q.id)) return;
      seen.add(q.id);
      pool.push({
        subjectId,
        chapterId: chapterId || 'mock-exam',
        chapterObj: chapterObj || null,
        question: q,
      });
    };

    if (Array.isArray(subject.mockExamPool)) {
      for (const q of subject.mockExamPool) {
        addEntry(q, 'mock-exam', null);
      }
    }

    // For non-Calculus subjects (or if mockExamPool is small), also merge chapter questions
    if (subjectId !== 'calculus' || pool.length < 11) {
      for (const ch of subject.chapters || []) {
        for (const q of this.getChapterQuestions(ch)) {
          addEntry(q, ch.id, ch);
        }
      }
    }

    return pool;
  }

  /**
   * Find any question by ID across a subject's chapter questions, summerExercises, and mockExamPool.
   */
  findQuestionById(subjectId, chapterId, questionId) {
    const subject = this.getSubject(subjectId);
    if (!subject) return null;

    // 1. Check specific chapter first
    const ch = subject.chapters?.find((c) => c.id === chapterId);
    if (ch) {
      const found =
        this.getChapterQuestions(ch).find((q) => q.id === questionId) ||
        (ch.summerExercises || []).find((q) => q.id === questionId);
      if (found) return { chapter: ch, question: found };
    }

    // 2. Scan all chapters before mockExamPool so chapter-owned questions resolve to their chapter
    for (const c of subject.chapters || []) {
      const found =
        this.getChapterQuestions(c).find((q) => q.id === questionId) ||
        (c.summerExercises || []).find((q) => q.id === questionId);
      if (found) return { chapter: c, question: found };
    }

    // 3. Fallback: check mockExamPool
    if (Array.isArray(subject.mockExamPool)) {
      const mockQ = subject.mockExamPool.find((q) => q.id === questionId);
      if (mockQ) return { chapter: null, question: mockQ };
    }
    return null;
  }

  /* ==================== VOCABULARY & PROCESS TASK PROGRESS ==================== */

  getVocabStatus(vocabId) {
    return this.progress.flashcardProgress?.[vocabId] || 'unmarked';
  }

  setVocabStatus(vocabId, status) {
    if (!this.progress.flashcardProgress || typeof this.progress.flashcardProgress !== 'object') {
      this.progress.flashcardProgress = {};
    }
    if (status === 'unmarked') {
      delete this.progress.flashcardProgress[vocabId];
    } else {
      this.progress.flashcardProgress[vocabId] = status;
    }
    this.saveProgress();
  }

  markProcessTaskCompleted(taskId) {
    if (!Array.isArray(this.progress.quizStats?.completedProcessTasks)) {
      this.progress.quizStats = {
        ...(this.progress.quizStats || {}),
        correctQuestions: this.progress.quizStats?.correctQuestions || [],
        completedProcessTasks: [],
      };
    }
    if (!this.progress.quizStats.completedProcessTasks.includes(taskId)) {
      this.progress.quizStats.completedProcessTasks.push(taskId);
      this.saveProgress();
    }
  }

  isProcessTaskCompleted(taskId) {
    return (this.progress.quizStats?.completedProcessTasks || []).includes(taskId);
  }

  /* ==================== PROGRESS TRACKING ==================== */

  isChapterReviewed(chapterId) {
    return (this.progress.completedChapters || []).includes(chapterId);
  }

  toggleChapterReviewed(chapterId) {
    if (!Array.isArray(this.progress.completedChapters)) {
      this.progress.completedChapters = [];
    }
    const idx = this.progress.completedChapters.indexOf(chapterId);
    if (idx >= 0) {
      this.progress.completedChapters.splice(idx, 1);
    } else {
      this.progress.completedChapters.push(chapterId);
    }
    this.saveProgress();
    return this.isChapterReviewed(chapterId);
  }

  recordQuestionResult(subjectId, chapterId, questionId, isCorrect) {
    const locInfo = this.resolveQuestionLocation(subjectId, chapterId, questionId);
    const resolvedSubjectId = locInfo.subjectId;
    const resolvedChapterId = locInfo.chapterId;

    if (!Array.isArray(this.progress.quizStats?.correctQuestions)) {
      this.progress.quizStats = {
        ...(this.progress.quizStats || {}),
        correctQuestions: [],
        completedProcessTasks: this.progress.quizStats?.completedProcessTasks || [],
      };
    }
    if (!Array.isArray(this.progress.wrongAnswers)) {
      this.progress.wrongAnswers = [];
    }

    if (isCorrect) {
      if (!this.progress.quizStats.correctQuestions.includes(questionId)) {
        this.progress.quizStats.correctQuestions.push(questionId);
      }
      // Remove from wrong & skipped/unanswered lists once mastered
      this.progress.wrongAnswers = this.progress.wrongAnswers.filter(
        (item) => item.questionId !== questionId
      );
      if (Array.isArray(this.progress.skippedQuestions)) {
        this.progress.skippedQuestions = this.progress.skippedQuestions.filter(
          (item) => item.questionId !== questionId
        );
      }
    } else {
      const existing = this.progress.wrongAnswers.find(
        (item) => item.questionId === questionId
      );
      if (!existing) {
        this.progress.wrongAnswers.push({
          questionId,
          subjectId: resolvedSubjectId,
          chapterId: resolvedChapterId,
        });
      } else {
        if (!ALL_SUBJECT_KEYS.includes(existing.subjectId) && resolvedSubjectId) {
          existing.subjectId = resolvedSubjectId;
        }
        if ((!existing.chapterId || existing.chapterId === 'mock-exam') && resolvedChapterId) {
          existing.chapterId = resolvedChapterId;
        }
      }
    }
    this.saveProgress();
  }

  getWrongQuestionEntries(subjectFilter = null, chapterFilter = null) {
    const valid = [];
    const filterBySubject = subjectFilter !== null && subjectFilter !== undefined;
    const filterByChapter = chapterFilter !== null && chapterFilter !== undefined;

    for (const entry of this.progress.wrongAnswers || []) {
      const locInfo = this.resolveQuestionLocation(
        entry.subjectId,
        entry.chapterId,
        entry.questionId
      );
      const entrySubjectId = locInfo.subjectId;
      const entryChapterId = locInfo.chapterId;
      if (!entrySubjectId) continue;
      if (filterBySubject && entrySubjectId !== subjectFilter) continue;
      if (filterByChapter && entryChapterId !== chapterFilter) continue;

      const resolved = this.findQuestionById(entrySubjectId, entryChapterId, entry.questionId);
      if (resolved) {
        const resolvedChapterId = resolved.chapter ? resolved.chapter.id : entryChapterId;
        if (filterByChapter && resolvedChapterId !== chapterFilter) continue;
        valid.push({
          ...entry,
          subjectId: entrySubjectId,
          chapterId: resolvedChapterId,
          subjectName: this.curriculum[entrySubjectId]?.name || entrySubjectId,
          chapterTitle: resolved.chapter
            ? resolved.chapter.title
            : resolved.question.source || 'Mock Exam',
          question: resolved.question,
        });
      }
    }
    return valid;
  }

  /* ==================== SAVED / BOOKMARKED QUESTIONS ==================== */

  isQuestionSaved(questionId) {
    if (!questionId) return false;
    return (this.progress.savedQuestions || []).some((item) => item.questionId === questionId);
  }

  toggleSavedQuestion(subjectId, chapterId, questionId) {
    if (!questionId) return false;
    if (!Array.isArray(this.progress.savedQuestions)) {
      this.progress.savedQuestions = [];
    }
    const idx = this.progress.savedQuestions.findIndex((item) => item.questionId === questionId);
    let saved = false;
    if (idx >= 0) {
      this.progress.savedQuestions.splice(idx, 1);
      saved = false;
    } else {
      const locInfo = this.resolveQuestionLocation(subjectId, chapterId, questionId);
      this.progress.savedQuestions.push({
        questionId,
        subjectId: locInfo.subjectId,
        chapterId: locInfo.chapterId,
        savedAt: new Date().toISOString(),
      });
      saved = true;
    }
    this.saveProgress();
    return saved;
  }

  getSavedQuestionEntries(subjectFilter = null, chapterFilter = null) {
    const valid = [];
    const filterBySubject = subjectFilter !== null && subjectFilter !== undefined;
    const filterByChapter = chapterFilter !== null && chapterFilter !== undefined;

    for (const entry of this.progress.savedQuestions || []) {
      const locInfo = this.resolveQuestionLocation(
        entry.subjectId,
        entry.chapterId,
        entry.questionId
      );
      const entrySubjectId = locInfo.subjectId;
      const entryChapterId = locInfo.chapterId;
      if (!entrySubjectId) continue;
      if (filterBySubject && entrySubjectId !== subjectFilter) continue;
      if (filterByChapter && entryChapterId !== chapterFilter) continue;

      const resolved = this.findQuestionById(entrySubjectId, entryChapterId, entry.questionId);
      if (resolved) {
        const resolvedChapterId = resolved.chapter ? resolved.chapter.id : entryChapterId;
        if (filterByChapter && resolvedChapterId !== chapterFilter) continue;
        valid.push({
          ...entry,
          subjectId: entrySubjectId,
          chapterId: resolvedChapterId,
          subjectName: this.curriculum[entrySubjectId]?.name || entrySubjectId,
          chapterTitle: resolved.chapter
            ? resolved.chapter.title
            : resolved.question.source || 'Mock Exam',
          question: resolved.question,
        });
      }
    }
    return valid;
  }

  /* ==================== SKIPPED / UNANSWERED QUESTIONS ==================== */

  markQuestionSkipped(subjectId, chapterId, questionId) {
    if (!questionId) return;
    if (!Array.isArray(this.progress.skippedQuestions)) {
      this.progress.skippedQuestions = [];
    }
    const locInfo = this.resolveQuestionLocation(subjectId, chapterId, questionId);
    const existing = this.progress.skippedQuestions.find(
      (item) => item.questionId === questionId
    );
    if (!existing) {
      this.progress.skippedQuestions.push({
        questionId,
        subjectId: locInfo.subjectId,
        chapterId: locInfo.chapterId,
        skippedAt: new Date().toISOString(),
      });
    } else {
      if (!ALL_SUBJECT_KEYS.includes(existing.subjectId) && locInfo.subjectId) {
        existing.subjectId = locInfo.subjectId;
      }
      if ((!existing.chapterId || existing.chapterId === 'mock-exam') && locInfo.chapterId) {
        existing.chapterId = locInfo.chapterId;
      }
      existing.skippedAt = new Date().toISOString();
    }
    this.saveProgress();
  }

  removeQuestionSkipped(questionId) {
    if (!questionId || !Array.isArray(this.progress.skippedQuestions)) return;
    const before = this.progress.skippedQuestions.length;
    this.progress.skippedQuestions = this.progress.skippedQuestions.filter(
      (item) => item.questionId !== questionId
    );
    if (this.progress.skippedQuestions.length !== before) {
      this.saveProgress();
    }
  }

  getSkippedQuestionEntries(subjectFilter = null, chapterFilter = null) {
    const valid = [];
    const filterBySubject = subjectFilter !== null && subjectFilter !== undefined;
    const filterByChapter = chapterFilter !== null && chapterFilter !== undefined;

    for (const entry of this.progress.skippedQuestions || []) {
      const locInfo = this.resolveQuestionLocation(
        entry.subjectId,
        entry.chapterId,
        entry.questionId
      );
      const entrySubjectId = locInfo.subjectId;
      const entryChapterId = locInfo.chapterId;
      if (!entrySubjectId) continue;
      if (filterBySubject && entrySubjectId !== subjectFilter) continue;
      if (filterByChapter && entryChapterId !== chapterFilter) continue;

      const resolved = this.findQuestionById(entrySubjectId, entryChapterId, entry.questionId);
      if (resolved) {
        const resolvedChapterId = resolved.chapter ? resolved.chapter.id : entryChapterId;
        if (filterByChapter && resolvedChapterId !== chapterFilter) continue;
        valid.push({
          ...entry,
          subjectId: entrySubjectId,
          chapterId: resolvedChapterId,
          subjectName: this.curriculum[entrySubjectId]?.name || entrySubjectId,
          chapterTitle: resolved.chapter
            ? resolved.chapter.title
            : resolved.question.source || 'Mock Exam',
          question: resolved.question,
        });
      }
    }
    return valid;
  }

  getSubjectMasteryPercent(subjectId) {
    const subject = this.getSubject(subjectId);
    if (!subject || !subject.chapters.length) return 0;

    const correctQuestions = this.progress.quizStats?.correctQuestions || [];
    const flashcardProgress = this.progress.flashcardProgress || {};
    const completedProcessTasks = this.progress.quizStats?.completedProcessTasks || [];

    let totalItems = 0;
    let completedItems = 0;

    for (const ch of subject.chapters) {
      totalItems += 1; // Chapter / session review
      if (this.isChapterReviewed(ch.id)) completedItems += 1;

      const qs = this.getChapterPracticeQuestions(ch);
      totalItems += qs.length;
      for (const q of qs) {
        if (correctQuestions.includes(q.id)) {
          completedItems += 1;
        }
      }

      // English for Engineering vocabulary & process tasks
      const vocabs = ch.vocabulary || [];
      totalItems += vocabs.length;
      for (const v of vocabs) {
        if (flashcardProgress[v.id] === 'mastered') {
          completedItems += 1;
        }
      }

      const tasks = ch.processTasks || [];
      totalItems += tasks.length;
      for (const t of tasks) {
        if (completedProcessTasks.includes(t.id)) {
          completedItems += 1;
        }
      }
    }

    return totalItems === 0 ? 0 : Math.round((completedItems / totalItems) * 100);
  }

  getChapterQuestionStats(chapter) {
    const qs = this.getChapterPracticeQuestions(chapter);
    const total = qs.length;
    const correctQuestions = this.progress.quizStats?.correctQuestions || [];
    const solved = qs.filter((q) => correctQuestions.includes(q.id)).length;
    return { solved, total };
  }

  /* ==================== NOTEBOOKLM JSON IMPORT / EXPORT ==================== */

  /**
   * Merge pasted JSON (from NotebookLM or backup) into the live curriculum.
   * Supports:
   *  1) Full backup object: { physics: {...}, linalg: {...}, calculus: {...} }
   *  2) Subject object: { id: "physics", chapters: [...] }
   *  3) Single chapter object: { id: "phy-lec-6", title: "...", formulas: [...], questions: [...] }
   *  4) Array of chapter objects: [ {...}, {...} ]
   *  5) Patch object: { chapterId: "phy-lec-1", formulas?: [...], questions?: [...] }
   */
  importAndMergeJson(rawText, targetSubject = 'auto', activeSubjectId = 'physics') {
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (err) {
      throw new Error(`Invalid JSON syntax: ${err.message}`);
    }

    if (!parsed || typeof parsed !== 'object') {
      throw new Error('JSON payload must be an object or an array of chapters.');
    }

    let chaptersAdded = 0;
    let chaptersUpdated = 0;
    let questionsAdded = 0;

    const resolveTargetSubject = (hintId) => {
      if (targetSubject !== 'auto' && this.curriculum[targetSubject]) {
        return targetSubject;
      }
      if (hintId && this.curriculum[hintId]) return hintId;
      return activeSubjectId;
    };

    const mergeChapterIntoSubject = (subjectKey, rawChapter) => {
      const res = this.mergeChapterIntoSubject(subjectKey, rawChapter);
      this.recordCustomAddition(subjectKey, res.normalizedChapter);
      chaptersAdded += res.added;
      chaptersUpdated += res.updated;
      questionsAdded += res.questionsAdded;
    };

    // Case 1: Full backup containing any subject keys
    if (ALL_SUBJECT_KEYS.some((k) => parsed[k])) {
      for (const key of ALL_SUBJECT_KEYS) {
        const list = parsed[key]?.chapters || parsed[key]?.sessions;
        if (Array.isArray(list)) {
          for (const ch of list) {
            mergeChapterIntoSubject(key, ch);
          }
        }
      }
    }
    // Case 2: Array of chapters / sessions
    else if (Array.isArray(parsed)) {
      const subjectKey = resolveTargetSubject(null);
      for (const ch of parsed) {
        mergeChapterIntoSubject(subjectKey, ch);
      }
    }
    // Case 3: Full single subject object { id, chapters|sessions: [...] }
    else if (Array.isArray(parsed.chapters) || Array.isArray(parsed.sessions)) {
      const subjectKey = resolveTargetSubject(parsed.id);
      const list = parsed.chapters || parsed.sessions;
      for (const ch of list) {
        mergeChapterIntoSubject(subjectKey, ch);
      }
    }
    // Case 4: Patch object { chapterId, formulas?, questions?, mcqs?, vocabulary?, processTasks? }
    else if (parsed.chapterId) {
      const subjectKey = resolveTargetSubject(parsed.subjectId);
      mergeChapterIntoSubject(subjectKey, {
        id: parsed.chapterId,
        title: parsed.title,
        summary: parsed.summary,
        formulas: parsed.formulas,
        questions: parsed.questions,
        mcqs: parsed.mcqs,
        vocabulary: parsed.vocabulary,
        processTasks: parsed.processTasks,
      });
    }
    // Case 5: Single chapter/session object
    else if (
      parsed.title ||
      parsed.formulas ||
      parsed.questions ||
      parsed.mcqs ||
      parsed.vocabulary ||
      parsed.processTasks
    ) {
      const subjectKey = resolveTargetSubject(parsed.subjectId);
      mergeChapterIntoSubject(subjectKey, parsed);
    } else {
      throw new Error(
        'Unrecognized JSON structure. Expected a chapter/session object, array, subject object, or { chapterId, questions/mcqs }.'
      );
    }

    this.saveCustomAdditions();
    return { chaptersAdded, chaptersUpdated, questionsAdded };
  }

  exportBackup() {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'VGU STEM Studio',
      customCurriculumAdditions: this.customCurriculumAdditions,
      progress: this.progress,
      ...this.curriculum,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `vgu-stem-studio-backup-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  resetToDefaults() {
    try {
      localStorage.removeItem(STORAGE_KEYS.CURRICULUM);
      localStorage.removeItem(STORAGE_KEYS.CUSTOM_ADDITIONS);
    } catch {
      // ignore storage errors
    }
    this.customCurriculumAdditions = {};
    this.curriculum = structuredClone(this.defaults);
    return this.curriculum;
  }

  /* ==================== GITHUB GIST 2-WAY CLOUD SYNC ==================== */

  loadGistConfig() {
    const fallback = {
      token: '',
      gistId: '',
      autoPull: false,
      lastSynced: '',
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.GIST_CONFIG);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        token: typeof parsed.token === 'string' ? parsed.token.trim() : '',
        gistId: typeof parsed.gistId === 'string' ? parsed.gistId.trim() : '',
        autoPull: Boolean(parsed.autoPull),
        lastSynced: typeof parsed.lastSynced === 'string' ? parsed.lastSynced : '',
      };
    } catch {
      return fallback;
    }
  }

  getGistConfig() {
    return { ...this.gistConfig };
  }

  saveGistConfig({ token, gistId, autoPull }) {
    this.gistConfig = {
      ...this.gistConfig,
      token: typeof token === 'string' ? token.trim() : this.gistConfig.token,
      gistId: typeof gistId === 'string' ? gistId.trim() : this.gistConfig.gistId,
      autoPull: typeof autoPull === 'boolean' ? autoPull : this.gistConfig.autoPull,
    };
    try {
      localStorage.setItem(STORAGE_KEYS.GIST_CONFIG, JSON.stringify(this.gistConfig));
    } catch {
      // ignore storage errors
    }
    return this.getGistConfig();
  }

  clearGistConfig() {
    try {
      localStorage.removeItem(STORAGE_KEYS.GIST_CONFIG);
    } catch {
      // ignore storage errors
    }
    this.gistConfig = { token: '', gistId: '', autoPull: false, lastSynced: '' };
    return this.getGistConfig();
  }

  formatSyncTimestamp(date = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(date.getHours())}:${pad(date.getMinutes())} ${pad(date.getDate())}/${pad(
      date.getMonth() + 1
    )}/${date.getFullYear()}`;
  }

  /**
   * Build cloud sync payload containing STRICTLY the keys in SYNC_PROGRESS_KEYS.
   * Curriculum arrays (subjects, chapters, formulas, questions, summerExercises,
   * mockExamPool) and any non-whitelisted keys are NEVER packaged into the Gist.
   */
  buildUnifiedCloudPayload() {
    const normalizedWrong = this.normalizeWrongList(this.progress.wrongAnswers);
    const normalizedSaved = this.normalizeSavedList(this.progress.savedQuestions);
    const normalizedSkipped = this.normalizeSkippedList(this.progress.skippedQuestions);
    const rawQuizStats =
      this.progress.quizStats &&
      typeof this.progress.quizStats === 'object' &&
      !Array.isArray(this.progress.quizStats)
        ? this.progress.quizStats
        : {};

    const source = {
      completedChapters: [...(this.progress.completedChapters || [])],
      wrongAnswers: normalizedWrong,
      savedQuestions: normalizedSaved,
      skippedQuestions: normalizedSkipped,
      masteredFormulas: [...(this.progress.masteredFormulas || [])],
      flashcardProgress: { ...(this.progress.flashcardProgress || {}) },
      quizStats: {
        ...rawQuizStats,
        correctQuestions: [...(rawQuizStats.correctQuestions || [])],
        completedProcessTasks: [...(rawQuizStats.completedProcessTasks || [])],
      },
    };

    const payload = {};
    for (const key of SYNC_PROGRESS_KEYS) {
      payload[key] = source[key];
    }
    return payload;
  }

  mapGistHttpError(status) {
    if (status === 401) return new Error(t('gistErrAuth'));
    if (status === 403) return new Error(t('gistErrForbidden'));
    if (status === 404) return new Error(t('gistErrNotFound'));
    return new Error(`GitHub API Error (HTTP ${status})`);
  }

  /**
   * Push personal user progress + wrongAnswers + userSettings to GitHub Gist.
   * Creates a new Secret Gist automatically if gistId is blank.
   */
  async pushToGist() {
    const token = this.gistConfig.token.trim();
    if (!token) throw new Error(t('gistErrNoToken'));

    const existingId = this.gistConfig.gistId.trim();
    const isCreate = !existingId;
    const url = isCreate
      ? 'https://api.github.com/gists'
      : `https://api.github.com/gists/${encodeURIComponent(existingId)}`;

    const body = {
      description: 'VGU STEM Studio — Personal Progress Sync',
      files: {
        [GIST_FILENAME]: {
          content: JSON.stringify(this.buildUnifiedCloudPayload(), null, 2),
        },
      },
    };
    if (isCreate) body.public = false;

    let response;
    try {
      response = await fetch(url, {
        method: isCreate ? 'POST' : 'PATCH',
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
    } catch {
      throw new Error(t('gistErrNetwork'));
    }

    if (!response.ok) {
      throw this.mapGistHttpError(response.status);
    }

    const result = await response.json();
    const syncedTime = this.formatSyncTimestamp();
    this.gistConfig.gistId = result.id || existingId;
    this.gistConfig.lastSynced = syncedTime;
    try {
      localStorage.setItem(STORAGE_KEYS.GIST_CONFIG, JSON.stringify(this.gistConfig));
    } catch {
      // ignore storage errors
    }

    return {
      gistId: this.gistConfig.gistId,
      created: isCreate,
      lastSynced: syncedTime,
    };
  }

  /**
   * Pull ONLY personal user progress & settings from GitHub Gist (cache-busted).
   * Static curriculum from repo data/*.json (chapters, formulas, questions,
   * summerExercises, mockExamPool) is NEVER overwritten by Gist data.
   */
  async pullFromGist() {
    const token = this.gistConfig.token.trim();
    const gistId = this.gistConfig.gistId.trim();
    if (!token) throw new Error(t('gistErrNoToken'));
    if (!gistId) throw new Error(t('gistErrNoGistId'));

    const url = `https://api.github.com/gists/${encodeURIComponent(gistId)}`;
    let response;
    try {
      response = await fetch(url, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
        },
      });
    } catch {
      throw new Error(t('gistErrNetwork'));
    }

    if (!response.ok) {
      throw this.mapGistHttpError(response.status);
    }

    const gistData = await response.json();
    const fileObj = gistData?.files?.[GIST_FILENAME];
    if (!fileObj) {
      throw new Error(t('gistErrMissingFile'));
    }

    let rawContent = fileObj.content || '';
    if (fileObj.truncated && fileObj.raw_url) {
      try {
        const sep = fileObj.raw_url.includes('?') ? '&' : '?';
        const rawRes = await fetch(`${fileObj.raw_url}${sep}t=${Date.now()}`, {
          cache: 'no-store',
        });
        if (rawRes.ok) rawContent = await rawRes.text();
      } catch {
        throw new Error(t('gistErrNetwork'));
      }
    }

    let payload;
    try {
      payload = JSON.parse(rawContent);
    } catch {
      throw new Error(t('gistErrBadJson'));
    }

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error(t('gistErrBadJson'));
    }

    const { data: sanitizedProgress, hasLegacyOrExtraKeys, hasProgressData } =
      this.extractWhitelistedProgress(payload);

    if (!hasProgressData) {
      throw new Error(t('gistErrBadJson'));
    }

    // Strictly assign ONLY whitelisted keys from SYNC_PROGRESS_KEYS — never Object.assign(state, gistData)
    this.applyWhitelistedProgress(sanitizedProgress);
    this.saveProgress();

    const syncedTime = this.formatSyncTimestamp();
    this.gistConfig.lastSynced = syncedTime;
    try {
      localStorage.setItem(STORAGE_KEYS.GIST_CONFIG, JSON.stringify(this.gistConfig));
    } catch {
      // ignore storage errors
    }

    // Auto-clean legacy Gist: immediately push back the clean whitelisted structure
    let cleanedLegacyGist = false;
    if (hasLegacyOrExtraKeys) {
      try {
        await this.pushToGist();
        cleanedLegacyGist = true;
      } catch (err) {
        console.warn('Auto-cleanup push after pulling legacy Gist failed:', err);
      }
    }

    return { lastSynced: this.gistConfig.lastSynced, cleanedLegacyGist };
  }

  getSampleChapterJson(subjectId) {
    const samples = {
      physics: {
        id: 'phy-lec-6',
        title: 'Lecture 6: Potential Energy & Conservation of Energy',
        summary: 'Conservative forces, gravitational & elastic potential energy, and mechanical energy conservation.',
        formulas: [
          {
            title: 'Conservation of Mechanical Energy',
            latex: 'K_i + U_i = K_f + U_f \\quad (W_{\\text{nc}} = 0)',
            explanation: 'When only conservative forces (gravity, ideal springs) do work, total mechanical energy $E = K + U$ remains constant.',
            tags: ['Energy', 'Conservation'],
          },
        ],
        questions: [
          {
            id: 'phy-6-q1',
            type: 'numeric',
            prompt: 'A $2\\text{ kg}$ ball is dropped from a height of $h = 5\\text{ m}$ ($g = 9.8\\text{ m/s}^2$). What is its speed just before hitting the ground (in $\\text{m/s}$, round to 2 decimals)?',
            answer: 9.9,
            tolerance: 0.1,
            unit: 'm/s',
            hints: [
              'Apply conservation of energy: $mgh = \\frac{1}{2}mv^2$.',
              'Cancel mass $m$: $v = \\sqrt{2gh}$.',
              'Compute $v = \\sqrt{2 \\times 9.8 \\times 5} = \\sqrt{98} \\approx 9.90\\text{ m/s}$.',
            ],
            explanation: 'From $mgh = \\frac{1}{2}mv^2$, $v = \\sqrt{2gh} = \\sqrt{98} \\approx 9.90\\text{ m/s}$.',
          },
        ],
      },
      linalg: {
        id: 'la-lec-7',
        title: 'Lecture 7: Orthogonality & Gram-Schmidt Process',
        summary: 'Inner products, orthogonal projections, orthonormal bases, and least-squares approximations.',
        formulas: [
          {
            title: 'Orthogonal Projection onto a Vector',
            latex: '\\operatorname{proj}_{\\vec{u}}(\\vec{v}) = \\frac{\\vec{v} \\cdot \\vec{u}}{\\vec{u} \\cdot \\vec{u}} \\vec{u}',
            explanation: 'Decomposes $\\vec{v}$ into a component parallel to $\\vec{u}$ and an orthogonal residual.',
            tags: ['Orthogonality', 'Projection'],
          },
        ],
        questions: [
          {
            id: 'la-7-q1',
            type: 'mcq',
            prompt: 'Two non-zero vectors $\\vec{u}$ and $\\vec{v}$ in $\\mathbb{R}^n$ are orthogonal if and only if:',
            options: ['$\\vec{u} \\cdot \\vec{v} = 0$', '$\\vec{u} \\cdot \\vec{v} = 1$', '$\\vec{u} = \\vec{v}$', '$|\\vec{u}| = |\\vec{v}|$'],
            answer: 0,
            hints: [
              'Recall $\\vec{u}\\cdot\\vec{v} = |\\vec{u}||\\vec{v}|\\cos\\theta$.',
              'Orthogonal means $\\theta = 90^\\circ$, and $\\cos(90^\\circ) = 0$.',
            ],
            explanation: 'Orthogonality is defined by a zero inner product: $\\vec{u} \\cdot \\vec{v} = 0$.',
          },
        ],
      },
      calculus: {
        id: 'calc-ch-6',
        title: 'Chapter 6: Improper Integrals & Sequences',
        summary: 'Type I & II improper integrals, p-test convergence, and monotone sequence convergence.',
        formulas: [
          {
            title: 'p-Integral Convergence Test',
            latex: '\\int_1^{\\infty} \\frac{1}{x^p}\\,dx \\text{ converges} \\iff p > 1',
            explanation: 'A fast benchmark for comparison tests in signal energy and improper integral analysis.',
            tags: ['Improper Integrals', 'Convergence'],
          },
        ],
        questions: [
          {
            id: 'calc-6-q1',
            type: 'numeric',
            prompt: 'Evaluate the convergent improper integral $\\int_1^{\\infty} \\frac{1}{x^2}\\,dx$.',
            answer: 1,
            tolerance: 0.01,
            unit: '',
            hints: [
              'Write as a limit: $\\lim_{t \\to \\infty} \\left[-\\frac{1}{x}\\right]_1^t$.',
              'Evaluate $\\lim_{t \\to \\infty} \\left(-\\frac{1}{t} + 1\\right) = 0 + 1 = 1$.',
            ],
            explanation: '$\\int_1^{\\infty} x^{-2}\\,dx = \\lim_{t\\to\\infty}(1 - 1/t) = 1$.',
          },
        ],
      },
      english_eng: {
        id: 'een-s8',
        title: 'Session 8: PCB Design & Testing Documentation',
        summary: 'Schematic review terminology, signal integrity constraints, and test-procedure writing.',
        vocabulary: [
          {
            id: 'een-v-sample-1',
            term: 'Ground Plane',
            pos: 'noun phrase',
            definition: 'A large continuous copper area on a PCB connected to the circuit reference ground to minimize return-path impedance and EMI.',
            example: 'High-speed clock traces shall be routed directly over an unbroken ground plane to reduce crosstalk.',
            conditionKeywords: ['shall'],
          },
        ],
        mcqs: [
          {
            id: 'een-8-q1',
            section: 'A1',
            type: 'mcq',
            prompt: '[A1 — Engineering Vocabulary] Unwanted electromagnetic coupling between two adjacent PCB signal traces is known as:',
            options: ['Crosstalk', 'Hysteresis', 'Quantization', 'Rectification'],
            answer: 0,
            hints: ['It refers to one signal trace "talking" into a neighboring trace.'],
            explanation: 'Crosstalk is unintended capacitive or inductive coupling between nearby signal lines.',
          },
        ],
        processTasks: [
          {
            id: 'een-p-sample-1',
            title: 'PCB Bring-Up & Power Rail Verification',
            scenario: 'Describe the safe bring-up sequence for a newly assembled 3.3 V microcontroller board using a current-limited 5.0 V bench supply (100 mA limit).',
            keySpecs: ['3.3 V', '5.0 V', '100 mA'],
            steps: [
              'First, the PCB is visually inspected for solder bridges and reversed polarized components.',
              'Next, continuity between power rails and ground is checked with a multimeter to rule out short circuits.',
              'Then, a 5.0 V bench supply with a 100 mA current limit is applied to the board input.',
              'Finally, the regulated 3.3 V rail is verified before flashing the microcontroller firmware.',
            ],
            modelParagraph:
              'First, the assembled PCB is visually inspected for solder bridges and component polarity. Next, a continuity check is performed between the power rails and ground. Then, a 5.0 V bench supply limited to 100 mA is connected to the input. Finally, the regulated 3.3 V rail is verified prior to programming the microcontroller.',
          },
        ],
      },
    };

    return JSON.stringify(samples[subjectId] || samples.physics, null, 2);
  }
}
