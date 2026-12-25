/**
 * js/dataManager.js
 * ---------------------------------------------------------------------------
 * Handles curriculum loading from ./data/*.json, NotebookLM JSON import/merge,
 * backup export, and localStorage persistence for both curriculum and student
 * progress (reviewed chapters, mastered questions, and wrong-answer bank).
 */

const CURRICULUM_VERSION = 26;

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
  CLOUD_CONFIG: 'vgu_stem_studio_cloud_config_v1',
};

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
    tabExam: 'Exam Practice (A1–A5)',
    tabRandom: 'Random Exercises',
    tabMockExam: 'Mock Exam',
    // Virtual Chapters (Summary & Mock Exam)
    summaryChapterTitle: 'Summary & Review',
    summaryChapterDesc: 'All core formulas, glossary terms, and practice exercises combined across every chapter in this subject.',
    summaryChapterBadge: 'All Chapters',
    mockExamChapterTitle: 'Mock Exam',
    mockExamChapterDesc: 'Timed VGU exam simulation with randomized questions and shuffled options.',
    mockCompletedBadge: '✓ Completed',
    mockNotTakenBadge: 'Not taken',
    // Random Exercises
    rndScopeWrong: 'Review Mistakes',
    rndScopeSaved: 'Saved',
    rndScopeUnanswered: 'Unanswered',
    rndPracticeMode: 'Practice',
    practiceModeRandom: 'Random Review',
    practiceModeClassic: 'Classic List',
    rndUnsolvedOnly: 'Unsolved only',
    rndAllSolvedTitle: "You've solved all questions in this set!",
    rndAllSolvedDesc: "Turn off 'Unsolved only' if you want to review completed questions again.",
    rndShowAllBtn: 'Review All Questions',
    classicFilterAll: 'All',
    classicFilterUnsolved: 'Unsolved',
    classicFilterSolved: 'Solved',
    statusSolved: '✓ Solved',
    statusWrong: '✕ Wrong',
    statusUnsolved: '○ Unsolved',
    backToClassicList: '← Back to Question List',
    classicPrevBtn: '← Previous',
    classicNextBtn: 'Next →',
    rndTimerToggle: 'Timer (2m/q)',
    rndTimeUpBanner: "⏱ Time's up!",
    skipBtn: 'Skip',
    toastQuestionSkipped: 'Skipped — saved to Unanswered.',
    toastTimeUp: "Time's up! Added to Unanswered for later review.",
    noUnansweredTitle: 'No unanswered or skipped questions!',
    noUnansweredDesc: 'All skipped or timed-out questions in this subject have been cleared.',
    noUnansweredChapterDesc: 'No unanswered questions in this chapter! Check "Summary & Review" for all chapters or keep practicing.',
    unansweredReviewComplete: 'Unanswered Questions Review Complete',
    closeSidebarLabel: 'Close sidebar',
    openSidebarLabel: 'Open sidebar',
    bookmarkSave: 'Save',
    bookmarkSaved: 'Saved',
    toastQuestionSaved: 'Question saved to bookmarks!',
    toastQuestionUnsaved: 'Removed from saved questions.',
    noSavedTitle: 'No saved questions yet',
    noSavedDesc: 'Click the ☆ Save button on any exercise or Mock Exam review card to bookmark it for later.',
    noSavedChapterDesc: 'No saved questions in this chapter. Check "Summary & Review" for all chapters or bookmark a question.',
    savedChapterFilterLabel: 'Chapter',
    savedAllChapters: 'All Chapters ({n})',
    noSavedInFilterDesc: "No saved questions in this chapter. Switch to 'All Chapters' to view your other bookmarks.",
    noWrongInFilterDesc: "No wrong answers in this chapter. Switch to 'All Chapters' to review your other mistakes.",
    noUnansweredInFilterDesc: "No unanswered questions in this chapter. Switch to 'All Chapters' to view your other skipped questions.",
    showAllChaptersBtn: 'Show All Chapters',
    noWrongChapterDesc: 'No wrong answers in this chapter! Check "Summary & Review" for all chapters or keep practicing.',
    savedReviewComplete: 'Saved Exercises Review Complete',
    rndCountLabel: 'Set Size',
    rndCountAll: 'All',
    rndCountN: '{n} Questions',
    rndShuffleBtn: '↻ Shuffle New Set',
    rndSourceBadge: 'Source: {src}',
    rndEmptyTitle: 'No exercises available in this chapter',
    rndEmptyDesc: 'Try selecting "Summary & Review" for all chapters or importing exercises via JSON.',
    rndCompleteTitle: 'Random Set Complete',
    rndNewSetBtn: 'Shuffle Another Set',
    // Mock Exam
    mockLobbyBadge: 'VGU Official Exam Simulation',
    mockSubjectLabel: 'Subject',
    mockCountLabel: 'Exam Length',
    mockDurationLabel: 'Time Limit',
    mockMinutes: '{m} min',
    mockQuestionsCount: '{n} questions',
    mockTimerToggleLabel: 'Enable Countdown Timer',
    mockTimerToggleHint: 'Auto-submits when time expires. Hints & explanations stay hidden during the exam.',
    mockStartBtn: 'Start Random Mock Exam',
    mockPoolInfo: 'Exam Bank: {pool} verified questions (randomized questions & shuffled options each attempt)',
    mockScope_physics: 'Final Exam Scope: Lecture 3, 4, 5, 6 (Energy Conservation) & Rotational Motion (Excludes Midterm Lec 1–2)',
    mockScope_linalg: 'Final Exam Scope: Det (≤4×4), Lec 3 (P1–P3), Lec 4 (Inner Product, Orthogonality & Gram-Schmidt), Lec 6P1 (Real Eigenvalues, Diagonalization & Orthogonal Diag.)',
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
    markAllDoneBtn: '✓ Mark All Exercises Done',
    allDoneBadgeBtn: '✓ All Exercises Done ({n}/{n})',
    confirmUnmarkAllDone: 'Reset completion status for all {n} exercises in this chapter?',
    toastAllExercisesMarked: 'Marked all {n} exercises in this chapter as completed!',
    toastAllExercisesCleared: 'Cleared exercise completion marks for this chapter.',
    chapterSearchPlaceholder: 'Search chapters & lectures...',
    collapseChapters: 'Collapse',
    expandChapters: 'Show Chapters',
    noChaptersMatch: 'No matching chapters found.',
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
    examPracticeBtn: 'Exam Practice (A1–A5)',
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
    essayLabel: 'Essay / Self-Check',
    essayScratchpadPlaceholder: 'Optional: draft your steps or key notes here...',
    edBadge: 'Energy Bar Chart Studio',
    edSystemLabel: 'System:',
    edInteractiveHint: 'Adjust the 4 energy bars for each stage (Ug can be negative below y = 0). Total updates automatically — then reveal the solution to compare.',
    edResetBtn: '↺ Reset Bars',
    edReferenceDiagram: 'Reference Energy Bar Chart',
    showSolutionBtn: 'Show Detailed Solution',
    selfCheckPrompt: 'How did you do?',
    btnSelfCorrect: '✓ I got it right',
    btnSelfWrong: '✕ Needs review',
    sectionPrefix: 'Section {sec} · ',
    scoreLabel: 'Score: {c}/{a}',
    numericPlaceholder: 'Enter numeric value...',
    showHint: 'Show Step-by-Step Hint ({cur}/{total})',
    allHintsShown: 'All {total} Hints Shown',
    stepLabel: 'STEP {n}',
    checkAnswer: 'Check Answer',
    toastSelectOption: 'Please select an answer option first.',
    toastEnterNumeric: 'Please enter a numeric answer first.',
    toastInvalidNumeric: 'Invalid number format. Enter a number, decimal, or fraction (e.g. 0, -5/8, 1.25).',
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
    eenAllSec: 'All (A1–A5)',
    eenA1: 'A1: Vocab',
    eenA2: 'A2: Reading',
    eenA3: 'A3: Datasheet',
    eenA4: 'A4: Tech Comm',
    eenA5: 'A5: AI Literacy',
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
    // Cloud Sync Modal
    modalTitle: 'Cloud Run Sync',
    modalSubtitle: 'Sync your personal study progress, flashcards, bookmarks, and wrong-answer history via Google Cloud Run.',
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
    // Cloud Run Sync (studio-backend)
    dataSyncBtn: '☁ Cloud Sync',
    modalTabCloud: '☁ Cloud Run Sync',
    modalTabLocal: '⇄ Local JSON Import / Backup',
    cloudDesc: 'Sync your personal study progress, flashcards, bookmarks, and wrong-answer history across devices via Google Cloud Run (studio-backend).',
    cloudUrlLabel: 'Backend URL (Cloud Run)',
    cloudUrlPlaceholder: 'https://studio-backend-xxxx.a.run.app',
    cloudPinLabel: 'Personal PIN (x-app-pin)',
    cloudPinPlaceholder: 'Enter your personal PIN',
    cloudAutoPullLabel: 'Auto-Pull on Startup & Tab Focus',
    cloudAutoPullHint: 'Automatically pull and smart-merge cloud progress when opening the app or returning to the tab.',
    cloudAutoPushLabel: 'Auto-Push Progress',
    cloudAutoPushHint: 'Automatically push study progress in the background (2.5s debounce) after every change.',
    cloudSaveConfigBtn: 'Save Config',
    cloudClearBtn: 'Clear Config',
    cloudPushBtn: '↑ Push to Cloud',
    cloudPullBtn: '↓ Pull from Cloud',
    cloudLastSynced: 'Last synced: {time}',
    cloudNeverSynced: 'Not synced yet',
    cloudSyncingPush: 'Pushing progress to Cloud Run...',
    cloudSyncingPull: 'Pulling progress from Cloud Run...',
    cloudConfigSaved: 'Cloud Run configuration saved locally.',
    cloudCleared: 'Cloud Run configuration cleared from this browser.',
    cloudPushSuccess: 'Successfully pushed personal progress to Cloud Run!',
    cloudPullSuccess: 'Successfully pulled & merged latest progress from Cloud Run!',
    cloudPullNoChanges: 'Already up to date with Cloud Run.',
    cloudAutoPullToast: 'Cloud Sync: New progress synced & merged from Cloud Run.',
    cloudErrNoUrl: 'Please enter the Cloud Run Backend URL first.',
    cloudErrNoPin: 'Please enter your Personal PIN first.',
    cloudErrAuth: 'Authentication failed (401/403). Please check your Personal PIN.',
    cloudErrNotFound: 'Sync endpoint not found (404). Please verify the Backend URL.',
    cloudErrServer: 'Cloud Run server error ({status}). Please try again shortly.',
    cloudErrNetwork: 'Network error or timeout. Please check your connection and Backend URL.',
    cloudErrBadJson: 'Cloud response is not valid VGU STEM Studio progress JSON.',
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
    tabExam: 'Luyện Đề (A1–A5)',
    tabRandom: 'Bài tập Ngẫu nhiên',
    tabMockExam: 'Thi thử',
    // Virtual Chapters (Summary & Mock Exam)
    summaryChapterTitle: 'Chương Tổng kết',
    summaryChapterDesc: 'Tổng hợp toàn bộ công thức, từ vựng và bài tập ôn luyện của tất cả các chương trong môn học.',
    summaryChapterBadge: 'Tổng hợp',
    mockExamChapterTitle: 'Thi thử',
    mockExamChapterDesc: 'Mô phỏng phòng thi chuẩn VGU có tính giờ, bốc ngẫu nhiên câu hỏi và xáo trộn đáp án.',
    mockCompletedBadge: '✓ Đã thi',
    mockNotTakenBadge: 'Chưa thi',
    // Random Exercises
    rndScopeWrong: 'Ôn tập câu làm sai',
    rndScopeSaved: 'Câu đã lưu',
    rndScopeUnanswered: 'Câu chưa làm',
    rndPracticeMode: 'Luyện tập',
    practiceModeRandom: 'Ôn tập ngẫu nhiên',
    practiceModeClassic: 'Ôn tập cổ điển',
    rndUnsolvedOnly: 'Chỉ bốc câu chưa làm',
    rndAllSolvedTitle: 'Bạn đã làm xong toàn bộ câu hỏi trong chương này!',
    rndAllSolvedDesc: "Tắt bộ lọc 'Chỉ bốc câu chưa làm' nếu bạn muốn ôn lại các câu đã hoàn thành.",
    rndShowAllBtn: 'Ôn lại toàn bộ câu hỏi',
    classicFilterAll: 'Tất cả',
    classicFilterUnsolved: 'Chưa làm',
    classicFilterSolved: 'Đã làm',
    statusSolved: '✓ Đã làm',
    statusWrong: '✕ Làm sai',
    statusUnsolved: '○ Chưa làm',
    backToClassicList: '← Quay lại danh sách câu hỏi',
    classicPrevBtn: '← Câu trước',
    classicNextBtn: 'Câu tiếp →',
    rndTimerToggle: 'Bấm giờ (2p/câu)',
    rndTimeUpBanner: '⏱ Hết giờ!',
    skipBtn: 'Bỏ qua',
    toastQuestionSkipped: 'Đã bỏ qua — lưu vào Câu chưa làm.',
    toastTimeUp: 'Hết giờ! Câu hỏi đã được lưu vào Câu chưa làm để ôn lại sau.',
    noUnansweredTitle: 'Không có câu chưa làm nào!',
    noUnansweredDesc: 'Bạn đã giải xong toàn bộ câu bỏ qua hoặc hết giờ trong môn này.',
    noUnansweredChapterDesc: 'Không có câu chưa làm nào trong chương này! Hãy chọn "Chương Tổng kết" để xem toàn môn hoặc tiếp tục luyện tập.',
    unansweredReviewComplete: 'Hoàn thành ôn câu chưa làm',
    closeSidebarLabel: 'Đóng thanh bên',
    openSidebarLabel: 'Mở thanh bên',
    bookmarkSave: 'Lưu câu này',
    bookmarkSaved: 'Đã lưu',
    toastQuestionSaved: 'Đã lưu câu hỏi vào danh sách quan trọng!',
    toastQuestionUnsaved: 'Đã bỏ lưu câu hỏi.',
    noSavedTitle: 'Chưa có câu hỏi nào được lưu',
    noSavedDesc: 'Nhấn nút ☆ Lưu câu này ở góc trên thẻ câu hỏi (hoặc phần xem lại Mock Exam) để ghim lại ôn sau.',
    noSavedChapterDesc: 'Chưa có câu hỏi nào được lưu trong chương này. Hãy chọn "Chương Tổng kết" để xem toàn môn hoặc lưu thêm câu hỏi.',
    savedChapterFilterLabel: 'Lọc theo chương',
    savedAllChapters: 'Tất cả các chương ({n})',
    noSavedInFilterDesc: "Chưa có câu hỏi nào được lưu trong chương này. Hãy chọn 'Tất cả các chương' để xem các câu đã lưu khác.",
    noWrongInFilterDesc: "Không có câu làm sai nào trong chương này. Hãy chọn 'Tất cả các chương' để ôn các câu sai khác.",
    noUnansweredInFilterDesc: "Không có câu chưa làm nào trong chương này. Hãy chọn 'Tất cả các chương' để xem các câu chưa làm khác.",
    showAllChaptersBtn: 'Xem tất cả các chương',
    noWrongChapterDesc: 'Bạn không có câu làm sai nào trong chương này! Hãy chọn "Chương Tổng kết" để xem toàn môn hoặc tiếp tục luyện tập.',
    savedReviewComplete: 'Hoàn thành ôn tập câu đã lưu',
    rndCountLabel: 'Số câu',
    rndCountAll: 'Toàn bộ',
    rndCountN: '{n} câu',
    rndShuffleBtn: '↻ Bốc bộ câu hỏi mới',
    rndSourceBadge: 'Nguồn: {src}',
    rndEmptyTitle: 'Chưa có bài tập trong chương này',
    rndEmptyDesc: 'Hãy chọn "Chương Tổng kết" để luyện toàn môn hoặc nhập thêm bài tập từ JSON.',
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
    mockScope_physics: 'Phạm vi cuối kỳ: Lecture 3, 4, 5, 6 (Bảo toàn Năng lượng) & Chuyển động Quay (Đã bỏ Lec 1–2 đã thi giữa kỳ)',
    mockScope_linalg: 'Phạm vi cuối kỳ: Định thức (≤4×4), Lec 3 (P1–P3), Lec 4 (Tích trong, Trực giao & Gram-Schmidt), Lec 6P1 (Trị riêng thực, Chéo hóa & Chéo hóa trực giao)',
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
    markAllDoneBtn: '✓ Đã làm hết bài tập',
    allDoneBadgeBtn: '✓ Đã xong toàn bộ bài tập ({n}/{n})',
    confirmUnmarkAllDone: 'Bỏ đánh dấu hoàn thành cho toàn bộ {n} bài tập của chương này?',
    toastAllExercisesMarked: 'Đã đánh dấu hoàn thành toàn bộ {n} bài tập và lưu đã ôn chương này!',
    toastAllExercisesCleared: 'Đã bỏ đánh dấu hoàn thành bài tập của chương này.',
    chapterSearchPlaceholder: 'Tìm nhanh chương, bài giảng...',
    collapseChapters: 'Thu gọn',
    expandChapters: 'Mở danh sách chương',
    noChaptersMatch: 'Không tìm thấy chương nào phù hợp.',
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
    examPracticeBtn: 'Luyện đề thi (A1–A5)',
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
    essayLabel: 'Tự luận (Tự chấm)',
    essayScratchpadPlaceholder: 'Nháp nhanh (không bắt buộc): ghi các bước làm hoặc ý chính tại đây...',
    edBadge: 'Luyện vẽ Biểu đồ Năng lượng',
    edSystemLabel: 'Hệ khảo sát:',
    edInteractiveHint: 'Kéo thanh trượt để vẽ 4 cột năng lượng cho từng giai đoạn (Ug có thể âm khi dưới mốc y = 0). Cột Tổng tự tính, sau đó bấm Xem đáp án để đối chiếu.',
    edResetBtn: '↺ Đặt lại cột',
    edReferenceDiagram: 'Biểu đồ Năng lượng chuẩn (Đáp án)',
    showSolutionBtn: 'Xem lời giải chi tiết',
    selfCheckPrompt: 'Bạn tự đánh giá bài làm thế nào?',
    btnSelfCorrect: '✓ Tôi làm đúng',
    btnSelfWrong: '✕ Chưa làm được / Làm sai',
    sectionPrefix: 'Phần {sec} · ',
    scoreLabel: 'Điểm: {c}/{a}',
    numericPlaceholder: 'Nhập giá trị số...',
    showHint: 'Xem gợi ý từng bước ({cur}/{total})',
    allHintsShown: 'Đã hiện đủ {total} bước gợi ý',
    stepLabel: 'BƯỚC {n}',
    checkAnswer: 'Kiểm tra đáp án',
    toastSelectOption: 'Vui lòng chọn một đáp án trước khi kiểm tra.',
    toastEnterNumeric: 'Vui lòng nhập đáp án số trước khi kiểm tra.',
    toastInvalidNumeric: 'Định dạng số không hợp lệ. Hãy nhập số nguyên, số thập phân hoặc phân số (VD: 0, -5/8, 1.25).',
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
    eenAllSec: 'Tất cả (A1–A5)',
    eenA1: 'A1: Từ vựng',
    eenA2: 'A2: Đọc hiểu',
    eenA3: 'A3: Datasheet',
    eenA4: 'A4: Giao tiếp KT',
    eenA5: 'A5: AI & Kiểm chứng',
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
    // Cloud Sync Modal
    modalTitle: 'Đồng bộ Cloud Run',
    modalSubtitle: 'Đồng bộ tiến độ học tập, Flashcard, câu đã lưu và câu làm sai giữa các thiết bị qua Google Cloud Run.',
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
    // Cloud Run Sync (studio-backend)
    dataSyncBtn: '☁ Đồng bộ Cloud',
    modalTabCloud: '☁ Cloud Run Sync',
    modalTabLocal: '⇄ Nhập / Xuất JSON cục bộ',
    cloudDesc: 'Đồng bộ 2 chiều tiến độ học tập, trạng thái Flashcard, câu đã lưu và câu làm sai giữa các thiết bị qua Google Cloud Run (studio-backend).',
    cloudUrlLabel: 'URL Backend (Cloud Run)',
    cloudUrlPlaceholder: 'https://studio-backend-xxxx.a.run.app',
    cloudPinLabel: 'Mã PIN cá nhân (x-app-pin)',
    cloudPinPlaceholder: 'Nhập mã PIN cá nhân của bạn',
    cloudAutoPullLabel: 'Tự động kéo về (Auto-Pull)',
    cloudAutoPullHint: 'Tự động kéo và gộp thông minh tiến độ từ Cloud khi mở web hoặc quay lại tab.',
    cloudAutoPushLabel: 'Tự động đẩy lên (Auto-Push)',
    cloudAutoPushHint: 'Tự động đẩy tiến độ ngầm lên Cloud sau 2.5 giây mỗi khi có thay đổi.',
    cloudSaveConfigBtn: 'Lưu cấu hình',
    cloudClearBtn: 'Xóa cấu hình',
    cloudPushBtn: '↑ Đẩy lên Cloud',
    cloudPullBtn: '↓ Kéo từ Cloud về',
    cloudLastSynced: 'Đồng bộ lần cuối: {time}',
    cloudNeverSynced: 'Chưa đồng bộ lần nào',
    cloudSyncingPush: 'Đang đẩy tiến độ lên Cloud Run...',
    cloudSyncingPull: 'Đang kéo tiến độ từ Cloud Run...',
    cloudConfigSaved: 'Đã lưu cấu hình Cloud Run trên trình duyệt.',
    cloudCleared: 'Đã xóa cấu hình Cloud Run khỏi trình duyệt này.',
    cloudPushSuccess: 'Đã đẩy tiến độ học tập lên Cloud Run thành công!',
    cloudPullSuccess: 'Đã kéo & gộp tiến độ mới nhất từ Cloud Run!',
    cloudPullNoChanges: 'Tiến độ trên máy đã khớp với Cloud Run.',
    cloudAutoPullToast: 'Cloud Sync: Đã tự động kéo & gộp tiến độ mới từ Cloud Run.',
    cloudErrNoUrl: 'Vui lòng nhập URL Backend (Cloud Run) trước.',
    cloudErrNoPin: 'Vui lòng nhập Mã PIN cá nhân trước.',
    cloudErrAuth: 'Sai mã PIN hoặc không có quyền truy cập (401/403).',
    cloudErrNotFound: 'Không tìm thấy endpoint đồng bộ (404). Vui lòng kiểm tra URL Backend.',
    cloudErrServer: 'Lỗi máy chủ Cloud Run ({status}). Vui lòng thử lại sau.',
    cloudErrNetwork: 'Lỗi kết nối mạng hoặc hết thời gian chờ. Vui lòng kiểm tra Internet và URL Backend.',
    cloudErrBadJson: 'Dữ liệu trả về từ Cloud không đúng định dạng tiến độ VGU STEM Studio.',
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

  // Prevent orphan punctuation wrapping immediately after inline KaTeX nodes
  element.querySelectorAll('.katex').forEach((katexEl) => {
    if (katexEl.closest('.katex-display, .katex-nowrap')) return;
    const next = katexEl.nextSibling;
    if (!next || next.nodeType !== Node.TEXT_NODE || !next.nodeValue) return;
    const match = next.nodeValue.match(/^([:.,;?!)]+)/);
    if (!match) return;

    const punct = match[1];
    const remainder = next.nodeValue.slice(punct.length);

    const wrapper = document.createElement('span');
    wrapper.className = 'katex-nowrap';
    katexEl.parentNode.insertBefore(wrapper, katexEl);
    wrapper.appendChild(katexEl);
    wrapper.appendChild(document.createTextNode(punct));

    if (remainder) {
      next.nodeValue = remainder;
    } else {
      next.remove();
    }
  });
}

export class DataManager {
  constructor() {
    this.defaults = {};
    this.curriculum = {};
    this.customCurriculumAdditions = this.loadCustomAdditions();
    this._needsLocalProgressCleanup = false;
    this.progress = this.loadProgress();
    this.cloudConfig = this.loadCloudConfig();
    this._autoPushTimer = null;
    this._lastSyncSuccessAt = 0;
    this._onCloudSyncUpdate = null;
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
      this.saveProgress({ skipAutoPush: true });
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
      type:
        q.type === 'essay' || q.type === 'mcq' || q.type === 'numeric'
          ? q.type
          : Array.isArray(q.options)
          ? 'mcq'
          : 'numeric',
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
        completedMockExams: [],
      },
    };
  }

  /**
   * Strictly filter raw progress data (from localStorage or Cloud Run)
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

    const rawCompletedMockExams = Array.isArray(rawQuizStatsObj.completedMockExams)
      ? rawQuizStatsObj.completedMockExams
      : [];

    const candidates = {
      completedChapters: rawCompleted.filter(
        (id) => typeof id === 'string' && id.trim() && !this.isVirtualChapter(id)
      ),
      wrongAnswers: this.normalizeWrongList(rawWrong),
      savedQuestions: this.normalizeSavedList(rawSaved),
      skippedQuestions: this.normalizeSkippedList(rawSkipped),
      masteredFormulas: rawMastered.filter((id) => typeof id === 'string' && id.trim()),
      flashcardProgress: { ...rawFlashcards },
      quizStats: {
        ...rawQuizStatsObj,
        correctQuestions: rawCorrect.filter((id) => typeof id === 'string' && id.trim()),
        completedProcessTasks: rawProcessTasks.filter((id) => typeof id === 'string' && id.trim()),
        completedMockExams: rawCompletedMockExams.filter(
          (id) => typeof id === 'string' && ALL_SUBJECT_KEYS.includes(id.trim())
        ),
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

  saveProgress({ skipAutoPush = false } = {}) {
    try {
      localStorage.setItem(
        STORAGE_KEYS.PROGRESS,
        JSON.stringify(this.buildUnifiedCloudPayload())
      );
    } catch (err) {
      console.warn('Could not save progress to localStorage:', err);
    }
    if (!skipAutoPush) {
      this.scheduleAutoPush();
    }
  }

  getSubject(subjectId) {
    return this.curriculum[subjectId] || null;
  }

  getSummaryChapterId(subjectId) {
    return `${subjectId}-summary`;
  }

  isSummaryChapter(chapterId) {
    return typeof chapterId === 'string' && chapterId.endsWith('-summary');
  }

  getMockExamChapterId(subjectId) {
    return `${subjectId}-mock-exam`;
  }

  isMockExamChapter(chapterId) {
    return typeof chapterId === 'string' && chapterId.endsWith('-mock-exam');
  }

  isVirtualChapter(chapterId) {
    return this.isSummaryChapter(chapterId) || this.isMockExamChapter(chapterId);
  }

  getChapter(subjectId, chapterId) {
    const subject = this.getSubject(subjectId);
    if (!subject) return null;
    return subject.chapters.find((ch) => ch.id === chapterId) || subject.chapters[0] || null;
  }

  /**
   * Aggregate all formulas across all real chapters of a subject,
   * tagging each formula with its source chapter for reference.
   */
  getAllSubjectFormulas(subjectId) {
    const subject = this.getSubject(subjectId);
    if (!subject) return [];
    const list = [];
    for (const ch of subject.chapters || []) {
      for (const f of ch.formulas || []) {
        list.push({
          ...f,
          _sourceChapterId: ch.id,
          _sourceChapterObj: ch,
        });
      }
    }
    return list;
  }

  /**
   * Aggregate solved / total practice question stats across all real chapters of a subject.
   */
  getSubjectQuestionStats(subjectId) {
    const subject = this.getSubject(subjectId);
    if (!subject) return { solved: 0, total: 0 };
    const correctQuestions = this.progress.quizStats?.correctQuestions || [];
    let solved = 0;
    let total = 0;
    const seen = new Set();
    for (const ch of subject.chapters || []) {
      const qs = this.getChapterPracticeQuestions(ch);
      for (const q of qs) {
        if (!q || !q.id || seen.has(q.id)) continue;
        seen.add(q.id);
        total += 1;
        if (correctQuestions.includes(q.id)) solved += 1;
      }
    }
    return { solved, total };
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

    const useAllChapters = scope === 'all' || this.isSummaryChapter(chapterId);
    const chapters = useAllChapters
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
   * - Other 3 subjects: merged `mockExamPool` + eligible chapter questions (deduplicated).
   * - Hard-excludes Midterm chapters (Lec 1–2) for Physics 1 and Linear Algebra Final Exam scope.
   */
  getMockExamPool(subjectId) {
    const subject = this.getSubject(subjectId);
    if (!subject) return [];

    const MOCK_EXAM_EXCLUDED_CHAPTERS = {
      physics: ['phy-lec-1', 'phy-lec-2'],
      linalg: ['la-lec-1'],
    };

    const excludedChapterIds = new Set(MOCK_EXAM_EXCLUDED_CHAPTERS[subjectId] || []);
    const excludedQuestionIds = new Set();

    if (excludedChapterIds.size > 0) {
      for (const ch of subject.chapters || []) {
        if (excludedChapterIds.has(ch.id)) {
          for (const q of this.getChapterQuestions(ch)) {
            if (q?.id) excludedQuestionIds.add(q.id);
          }
        }
      }
    }

    const isEligibleLinalgLec2Det = (q) => {
      const text = `${q?.prompt || ''} ${q?.source || ''}`.toLowerCase();
      if (/5\s*(?:\\times|×|x)\s*5/i.test(text)) return false;
      if (/cramer|\badj\b|adjoint|area of the triangle|collinear/i.test(text)) return false;
      return true;
    };

    const isExcludedFromMock = (q, chapterId) => {
      if (excludedChapterIds.size === 0) return false;
      if (chapterId && excludedChapterIds.has(chapterId)) return true;
      if (q?.chapterId && excludedChapterIds.has(q.chapterId)) return true;
      if (q?.id && excludedQuestionIds.has(q.id)) return true;

      const qid = String(q?.id || '').toLowerCase();
      const src = String(q?.source || '');

      if (subjectId === 'physics') {
        if (
          qid.startsWith('phy-1-') ||
          qid.startsWith('phy-lec-1') ||
          qid.startsWith('phy-2-') ||
          qid.startsWith('phy-2p') ||
          qid.startsWith('phy-lec-2') ||
          /\blecture\s*[12](?:p\d+)?\b/i.test(src)
        ) {
          return true;
        }
      } else if (subjectId === 'linalg') {
        if (
          qid.startsWith('la-1-') ||
          qid.startsWith('la-1p') ||
          qid.startsWith('la-lec-1') ||
          /\blecture\s*1(?:p\d+)?\b/i.test(src)
        ) {
          return true;
        }
        const isLec2 =
          chapterId === 'la-lec-2' ||
          q?.chapterId === 'la-lec-2' ||
          qid.startsWith('la-2-') ||
          qid.startsWith('la-lec-2') ||
          /\blecture\s*2(?:p\d+)?\b/i.test(src);
        if (isLec2 && !isEligibleLinalgLec2Det(q)) {
          return true;
        }
        const fullText = `${q?.prompt || ''} ${q?.source || ''}`.toLowerCase();
        if (
          /qr[-\s]?decomposition|least squares|fourier series|differential equation|rlc circuit|complex eigenvalue/i.test(
            fullText
          )
        ) {
          return true;
        }
      }

      return false;
    };

    const pool = [];
    const seen = new Set();

    const addEntry = (q, chapterId, chapterObj) => {
      if (!q || !q.id || q.type === 'essay' || seen.has(q.id)) return;
      if (isExcludedFromMock(q, chapterId)) return;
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
        addEntry(q, q.chapterId || 'mock-exam', null);
      }
    }

    // For non-Calculus subjects (or if mockExamPool is small), also merge chapter questions
    if (subjectId !== 'calculus' || pool.length < 11) {
      for (const ch of subject.chapters || []) {
        if (excludedChapterIds.has(ch.id)) continue;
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
        completedMockExams: this.progress.quizStats?.completedMockExams || [],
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

  isMockExamCompleted(subjectId) {
    return (this.progress.quizStats?.completedMockExams || []).includes(subjectId);
  }

  markMockExamCompleted(subjectId) {
    if (!ALL_SUBJECT_KEYS.includes(subjectId)) return;
    if (!this.progress.quizStats || typeof this.progress.quizStats !== 'object') {
      this.progress.quizStats = {
        correctQuestions: [],
        completedProcessTasks: [],
        completedMockExams: [],
      };
    }
    if (!Array.isArray(this.progress.quizStats.completedMockExams)) {
      this.progress.quizStats.completedMockExams = [];
    }
    if (!this.progress.quizStats.completedMockExams.includes(subjectId)) {
      this.progress.quizStats.completedMockExams.push(subjectId);
      this.saveProgress();
    }
  }

  /* ==================== PROGRESS TRACKING ==================== */

  isChapterReviewed(chapterId) {
    if (this.isVirtualChapter(chapterId)) return false;
    return (this.progress.completedChapters || []).includes(chapterId);
  }

  toggleChapterReviewed(chapterId) {
    if (this.isVirtualChapter(chapterId)) return false;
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
        completedMockExams: this.progress.quizStats?.completedMockExams || [],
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

    // Mock Exam counts toward subject mastery (subject cannot reach 100% until Mock Exam is completed)
    totalItems += 1;
    if (this.isMockExamCompleted(subjectId)) {
      completedItems += 1;
    }

    if (totalItems === 0) return 0;
    if (completedItems >= totalItems) return 100;
    return Math.min(99, Math.round((completedItems / totalItems) * 100));
  }

  getChapterQuestionStats(chapter) {
    const qs = this.getChapterPracticeQuestions(chapter);
    const total = qs.length;
    const correctQuestions = this.progress.quizStats?.correctQuestions || [];
    const solved = qs.filter((q) => correctQuestions.includes(q.id)).length;
    return { solved, total };
  }

  areAllChapterQuestionsSolved(chapter) {
    const qs = this.getChapterPracticeQuestions(chapter);
    if (qs.length === 0) return false;
    const correctSet = new Set(this.progress.quizStats?.correctQuestions || []);
    return qs.every((q) => q && q.id && correctSet.has(q.id));
  }

  markAllChapterQuestionsDone(subjectId, chapterId) {
    if (!subjectId || !chapterId || this.isVirtualChapter(chapterId)) return 0;
    const chapter = this.getChapter(subjectId, chapterId);
    if (!chapter) return 0;

    const qs = this.getChapterPracticeQuestions(chapter);
    const qIds = qs.map((q) => q?.id).filter(Boolean);
    if (qIds.length === 0) return 0;

    if (!this.progress.quizStats || typeof this.progress.quizStats !== 'object') {
      this.progress.quizStats = {
        correctQuestions: [],
        completedProcessTasks: [],
        completedMockExams: [],
      };
    }
    if (!Array.isArray(this.progress.quizStats.correctQuestions)) {
      this.progress.quizStats.correctQuestions = [];
    }

    const existingCorrect = new Set(this.progress.quizStats.correctQuestions);
    for (const id of qIds) {
      if (!existingCorrect.has(id)) {
        existingCorrect.add(id);
        this.progress.quizStats.correctQuestions.push(id);
      }
    }

    const qIdSet = new Set(qIds);
    if (Array.isArray(this.progress.wrongAnswers)) {
      this.progress.wrongAnswers = this.progress.wrongAnswers.filter(
        (item) => !qIdSet.has(item.questionId)
      );
    }
    if (Array.isArray(this.progress.skippedQuestions)) {
      this.progress.skippedQuestions = this.progress.skippedQuestions.filter(
        (item) => !qIdSet.has(item.questionId)
      );
    }

    if (!Array.isArray(this.progress.completedChapters)) {
      this.progress.completedChapters = [];
    }
    if (!this.progress.completedChapters.includes(chapter.id)) {
      this.progress.completedChapters.push(chapter.id);
    }

    this.saveProgress();
    return qIds.length;
  }

  unmarkAllChapterQuestionsDone(subjectId, chapterId) {
    if (!subjectId || !chapterId || this.isVirtualChapter(chapterId)) return 0;
    const chapter = this.getChapter(subjectId, chapterId);
    if (!chapter) return 0;

    const qs = this.getChapterPracticeQuestions(chapter);
    const qIdSet = new Set(qs.map((q) => q?.id).filter(Boolean));
    if (qIdSet.size === 0) return 0;

    if (Array.isArray(this.progress.quizStats?.correctQuestions)) {
      this.progress.quizStats.correctQuestions =
        this.progress.quizStats.correctQuestions.filter((id) => !qIdSet.has(id));
    }

    this.saveProgress();
    return qIdSet.size;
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

  /* ==================== GOOGLE CLOUD RUN 2-WAY SYNC ==================== */

  setOnCloudSyncUpdate(callback) {
    this._onCloudSyncUpdate = typeof callback === 'function' ? callback : null;
  }

  getLastSyncSuccessAt() {
    return this._lastSyncSuccessAt;
  }

  normalizeBackendUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return '';
    return rawUrl.trim().replace(/\/+$/, '');
  }

  loadCloudConfig() {
    const fallback = {
      backendUrl: '',
      pin: '',
      autoPull: true,
      autoPush: true,
      lastSynced: '',
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CLOUD_CONFIG);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        backendUrl: this.normalizeBackendUrl(parsed.backendUrl),
        pin: typeof parsed.pin === 'string' ? parsed.pin.trim() : '',
        autoPull: typeof parsed.autoPull === 'boolean' ? parsed.autoPull : true,
        autoPush: typeof parsed.autoPush === 'boolean' ? parsed.autoPush : true,
        lastSynced: typeof parsed.lastSynced === 'string' ? parsed.lastSynced : '',
      };
    } catch {
      return fallback;
    }
  }

  getCloudConfig() {
    return { ...this.cloudConfig };
  }

  isCloudConfigured() {
    return Boolean(this.cloudConfig.backendUrl && this.cloudConfig.pin);
  }

  saveCloudConfig({ backendUrl, pin, autoPull, autoPush } = {}) {
    this.cloudConfig = {
      ...this.cloudConfig,
      backendUrl:
        typeof backendUrl === 'string'
          ? this.normalizeBackendUrl(backendUrl)
          : this.cloudConfig.backendUrl,
      pin: typeof pin === 'string' ? pin.trim() : this.cloudConfig.pin,
      autoPull: typeof autoPull === 'boolean' ? autoPull : this.cloudConfig.autoPull,
      autoPush: typeof autoPush === 'boolean' ? autoPush : this.cloudConfig.autoPush,
    };
    if (!this.cloudConfig.autoPush && this._autoPushTimer) {
      clearTimeout(this._autoPushTimer);
      this._autoPushTimer = null;
    }
    try {
      localStorage.setItem(STORAGE_KEYS.CLOUD_CONFIG, JSON.stringify(this.cloudConfig));
    } catch {
      // ignore storage errors
    }
    return this.getCloudConfig();
  }

  clearCloudConfig() {
    if (this._autoPushTimer) {
      clearTimeout(this._autoPushTimer);
      this._autoPushTimer = null;
    }
    this._lastSyncSuccessAt = 0;
    try {
      localStorage.removeItem(STORAGE_KEYS.CLOUD_CONFIG);
    } catch {
      // ignore storage errors
    }
    this.cloudConfig = {
      backendUrl: '',
      pin: '',
      autoPull: true,
      autoPush: true,
      lastSynced: '',
    };
    return this.getCloudConfig();
  }

  formatSyncTimestamp(date = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())} ${pad(
      date.getDate()
    )}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
  }

  /**
   * Build cloud sync payload containing STRICTLY the 7 keys in SYNC_PROGRESS_KEYS.
   * Static curriculum arrays from ./data/*.json (subjects, chapters, formulas,
   * questions, summerExercises, mockExamPool) are NEVER packaged for Cloud Run.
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
        completedMockExams: [...(rawQuizStats.completedMockExams || [])],
      },
    };

    const payload = {};
    for (const key of SYNC_PROGRESS_KEYS) {
      payload[key] = source[key];
    }
    return payload;
  }

  /**
   * Smart Merge: combine local & remote progress without losing data from either device.
   * - completedChapters, masteredFormulas, quizStats.correctQuestions,
   *   quizStats.completedProcessTasks: union of unique IDs.
   * - flashcardProgress: object merge; 'mastered' wins over 'review' on conflict.
   * - wrongAnswers, savedQuestions, skippedQuestions: merge by questionId via normalize*List;
   *   skippedQuestions drops any questionId present in merged quizStats.correctQuestions.
   * Returns { merged, hasChanges }.
   */
  mergeProgress(local, remote) {
    const cleanLocal = this.extractWhitelistedProgress(local).data;
    const cleanRemote = this.extractWhitelistedProgress(remote).data;

    const unionStrings = (a = [], b = []) => {
      const seen = new Set();
      const out = [];
      for (const item of [...a, ...b]) {
        if (typeof item === 'string' && item.trim() && !seen.has(item)) {
          seen.add(item);
          out.push(item);
        }
      }
      return out;
    };

    const completedChapters = unionStrings(
      cleanLocal.completedChapters,
      cleanRemote.completedChapters
    );
    const masteredFormulas = unionStrings(
      cleanLocal.masteredFormulas,
      cleanRemote.masteredFormulas
    );
    const correctQuestions = unionStrings(
      cleanLocal.quizStats?.correctQuestions,
      cleanRemote.quizStats?.correctQuestions
    );
    const completedProcessTasks = unionStrings(
      cleanLocal.quizStats?.completedProcessTasks,
      cleanRemote.quizStats?.completedProcessTasks
    );
    const completedMockExams = unionStrings(
      cleanLocal.quizStats?.completedMockExams,
      cleanRemote.quizStats?.completedMockExams
    );

    const flashcardProgress = { ...(cleanLocal.flashcardProgress || {}) };
    for (const [vocabId, remoteStatus] of Object.entries(cleanRemote.flashcardProgress || {})) {
      if (remoteStatus !== 'mastered' && remoteStatus !== 'review') continue;
      const localStatus = flashcardProgress[vocabId];
      if (localStatus === 'mastered' || remoteStatus === 'mastered') {
        flashcardProgress[vocabId] = 'mastered';
      } else {
        flashcardProgress[vocabId] = 'review';
      }
    }

    const wrongAnswers = this.normalizeWrongList([
      ...(cleanLocal.wrongAnswers || []),
      ...(cleanRemote.wrongAnswers || []),
    ]);
    const savedQuestions = this.normalizeSavedList([
      ...(cleanLocal.savedQuestions || []),
      ...(cleanRemote.savedQuestions || []),
    ]);

    const correctSet = new Set(correctQuestions);
    const skippedQuestions = this.normalizeSkippedList([
      ...(cleanLocal.skippedQuestions || []),
      ...(cleanRemote.skippedQuestions || []),
    ]).filter((item) => !correctSet.has(item.questionId));

    const merged = {
      completedChapters,
      wrongAnswers,
      savedQuestions,
      skippedQuestions,
      masteredFormulas,
      flashcardProgress,
      quizStats: {
        ...(cleanRemote.quizStats || {}),
        ...(cleanLocal.quizStats || {}),
        correctQuestions,
        completedProcessTasks,
        completedMockExams,
      },
    };

    // Determine whether merged differs from cleanLocal
    const sameIdSet = (arrA = [], arrB = []) => {
      if (arrA.length !== arrB.length) return false;
      const setA = new Set(arrA);
      return arrB.every((id) => setA.has(id));
    };
    const sameQuestionIdSet = (listA = [], listB = []) =>
      sameIdSet(
        listA.map((x) => x.questionId),
        listB.map((x) => x.questionId)
      );
    const sameFlashcards = (objA = {}, objB = {}) => {
      const keysA = Object.keys(objA);
      const keysB = Object.keys(objB);
      if (keysA.length !== keysB.length) return false;
      return keysB.every((k) => objA[k] === objB[k]);
    };

    const hasChanges = !(
      sameIdSet(cleanLocal.completedChapters, merged.completedChapters) &&
      sameIdSet(cleanLocal.masteredFormulas, merged.masteredFormulas) &&
      sameIdSet(cleanLocal.quizStats?.correctQuestions, merged.quizStats.correctQuestions) &&
      sameIdSet(
        cleanLocal.quizStats?.completedProcessTasks,
        merged.quizStats.completedProcessTasks
      ) &&
      sameIdSet(cleanLocal.quizStats?.completedMockExams, merged.quizStats.completedMockExams) &&
      sameFlashcards(cleanLocal.flashcardProgress, merged.flashcardProgress) &&
      sameQuestionIdSet(cleanLocal.wrongAnswers, merged.wrongAnswers) &&
      sameQuestionIdSet(cleanLocal.savedQuestions, merged.savedQuestions) &&
      sameQuestionIdSet(cleanLocal.skippedQuestions, merged.skippedQuestions)
    );

    return { merged, hasChanges };
  }

  scheduleAutoPush() {
    if (!this.cloudConfig.autoPush || !this.isCloudConfigured()) return;
    if (this._autoPushTimer) {
      clearTimeout(this._autoPushTimer);
    }
    this._autoPushTimer = setTimeout(async () => {
      this._autoPushTimer = null;
      if (!this.cloudConfig.autoPush || !this.isCloudConfigured()) return;
      try {
        await this.pushToCloud();
      } catch (err) {
        console.warn('Background Auto-Push failed:', err);
      }
    }, 2500);
  }

  mapCloudHttpError(status) {
    if (status === 401 || status === 403) return new Error(t('cloudErrAuth'));
    if (status === 404) return new Error(t('cloudErrNotFound'));
    if (status >= 500) return new Error(t('cloudErrServer', { status }));
    return new Error(`Cloud Sync Error (HTTP ${status})`);
  }

  /**
   * Push STRICTLY the 7 whitelisted progress keys to Google Cloud Run (studio-backend).
   * POST <backendUrl>/api/sync/stem
   */
  async pushToCloud() {
    const baseUrl = this.normalizeBackendUrl(this.cloudConfig.backendUrl);
    const pin = this.cloudConfig.pin.trim();
    if (!baseUrl) throw new Error(t('cloudErrNoUrl'));
    if (!pin) throw new Error(t('cloudErrNoPin'));

    if (this._autoPushTimer) {
      clearTimeout(this._autoPushTimer);
      this._autoPushTimer = null;
    }

    const url = `${baseUrl}/api/sync/stem`;
    const payload = this.buildUnifiedCloudPayload();

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-app-pin': pin,
        },
        body: JSON.stringify(payload),
      });
    } catch {
      throw new Error(t('cloudErrNetwork'));
    } finally {
      clearTimeout(timeoutId);
    }

    if (!response.ok) {
      throw this.mapCloudHttpError(response.status);
    }

    const syncedTime = this.formatSyncTimestamp();
    this.cloudConfig.lastSynced = syncedTime;
    this._lastSyncSuccessAt = Date.now();
    try {
      localStorage.setItem(STORAGE_KEYS.CLOUD_CONFIG, JSON.stringify(this.cloudConfig));
    } catch {
      // ignore storage errors
    }
    this._onCloudSyncUpdate?.();

    return { lastSynced: syncedTime };
  }

  /**
   * Pull ONLY personal user progress from Google Cloud Run (studio-backend).
   * GET <backendUrl>/api/sync/stem
   * Static curriculum from ./data/*.json is NEVER overwritten.
   */
  async pullFromCloud({ merge = true } = {}) {
    const baseUrl = this.normalizeBackendUrl(this.cloudConfig.backendUrl);
    const pin = this.cloudConfig.pin.trim();
    if (!baseUrl) throw new Error(t('cloudErrNoUrl'));
    if (!pin) throw new Error(t('cloudErrNoPin'));

    const url = `${baseUrl}/api/sync/stem`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    let response;
    try {
      response = await fetch(url, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-app-pin': pin,
        },
      });
    } catch {
      throw new Error(t('cloudErrNetwork'));
    } finally {
      clearTimeout(timeoutId);
    }

    if (!response.ok) {
      throw this.mapCloudHttpError(response.status);
    }

    let rawJson;
    try {
      rawJson = await response.json();
    } catch {
      throw new Error(t('cloudErrBadJson'));
    }

    if (rawJson !== null && (typeof rawJson !== 'object' || Array.isArray(rawJson))) {
      throw new Error(t('cloudErrBadJson'));
    }

    // Unwrap common { data: {...} } envelope if present without top-level progress keys
    let candidate = rawJson || {};
    if (
      candidate.data &&
      typeof candidate.data === 'object' &&
      !Array.isArray(candidate.data) &&
      !SYNC_PROGRESS_KEYS.some((k) => Object.prototype.hasOwnProperty.call(candidate, k))
    ) {
      candidate = candidate.data;
    }

    const { data: sanitizedRemote, hasProgressData } = this.extractWhitelistedProgress(candidate);

    let hasChanges = false;
    if (merge) {
      if (hasProgressData) {
        const mergeRes = this.mergeProgress(this.progress, sanitizedRemote);
        hasChanges = mergeRes.hasChanges;
        if (hasChanges) {
          this.applyWhitelistedProgress(mergeRes.merged);
          this.saveProgress({ skipAutoPush: true });
        }
      }
    } else {
      if (!hasProgressData) {
        throw new Error(t('cloudErrBadJson'));
      }
      const before = JSON.stringify(this.buildUnifiedCloudPayload());
      this.applyWhitelistedProgress(sanitizedRemote);
      const after = JSON.stringify(this.buildUnifiedCloudPayload());
      hasChanges = before !== after;
      this.saveProgress({ skipAutoPush: true });
    }

    const syncedTime = this.formatSyncTimestamp();
    this.cloudConfig.lastSynced = syncedTime;
    this._lastSyncSuccessAt = Date.now();
    try {
      localStorage.setItem(STORAGE_KEYS.CLOUD_CONFIG, JSON.stringify(this.cloudConfig));
    } catch {
      // ignore storage errors
    }
    this._onCloudSyncUpdate?.();

    return { lastSynced: syncedTime, hasChanges };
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
