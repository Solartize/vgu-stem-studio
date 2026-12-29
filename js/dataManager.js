/**
 * js/dataManager.js
 * ---------------------------------------------------------------------------
 * Handles curriculum loading from ./data/*.json, NotebookLM JSON import/merge,
 * backup export, and localStorage persistence for both curriculum and student
 * progress (reviewed chapters, mastered questions, and wrong-answer bank).
 */

const CURRICULUM_VERSION = 29;

export const SYNC_PROGRESS_KEYS = [
  'completedChapters',
  'wrongAnswers',
  'savedQuestions',
  'skippedQuestions',
  'masteredFormulas',
  'flashcardProgress',
  'savedVocab',
  'quizStats',
];

const STORAGE_KEYS = {
  CURRICULUM: 'vgu_stem_studio_curriculum_v1', // legacy key (cleared automatically on version bump)
  CURRICULUM_VERSION: 'vgu_stem_studio_curriculum_version',
  PROGRESS: 'vgu_stem_studio_progress_v1',
  LANG: 'vgu_stem_studio_lang_v1',
  CLOUD_CONFIG: 'vgu_stem_studio_cloud_config_v1',
  CLOUD_PIN: 'vgu_stem_studio_cloud_pin_session_v1',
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
    subjectsLabel: 'Winter Semester 2026',
    subjectMastery: 'Subject Mastery',
    chaptersLabel: 'Chapters & Lectures',
    reviewMistakes: 'Review Mistakes',
    savedExercises: 'Saved Exercises',
    subj_physics: 'Physics 1',
    subj_linalg: 'Linear Algebra',
    subj_calculus: 'Calculus 1',
    subj_english_eng: 'English for Engineering',
    tabFormulas: 'Formula Vault',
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
    toastProcessVerified: 'Process sequence verified & saved!',
    reviewedBadge: '✓ Reviewed',
    openBadge: 'Open',
    quizCount: '{solved}/{total} quiz',
    coreFormulasCount: '{n} core formulas & theorems',
    noFormulasTitle: 'No formulas in this chapter yet',
    noFormulasDesc: 'Use "Import / Backup JSON" to add formulas from NotebookLM.',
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
    statusBookmarked: '★ Bookmarked',
    bookmarkVocabTitle: 'Bookmark vocabulary',
    unbookmarkVocabTitle: 'Remove bookmark',
    reportIssueBtn: 'Report',
    reportIssueTitle: '🚩 Quick Report Issue',
    reportContextLabel: 'Current context',
    reportMessageLabel: 'Issue details',
    reportMessagePlaceholder: 'Wrong definition, formula typo, display bug...',
    reportSendBtn: 'Send',
    reportSendingBtn: 'Sending...',
    reportErrEmpty: 'Please describe the issue before sending.',
    reportSuccessToast: 'Issue reported to Discord!',
    reportFailedPrefix: 'Could not send report: ',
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
    cancelBtn: 'Cancel',
    // Cloud Run Sync (studio-backend)
    dataSyncBtn: '☁ Cloud Sync',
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
    cloudErrTimeout: 'Cloud sync timed out (15s). Please try again.',
    cloudErrBadJson: 'Cloud response is not valid VGU STEM Studio progress JSON.',
    // Formula / Glossary Quick-Ref Drawer & Keyboard Shortcuts
    drawerBtnFormulas: 'Formulas',
    drawerBtnGlossary: 'Glossary',
    drawerTitleFormulas: '∑ Formula Quick-Ref',
    drawerTitleGlossary: 'Aa Glossary Quick-Ref',
    drawerSearchFormulas: 'Search formula, symbol, or tag...',
    drawerSearchGlossary: 'Search term, definition, or keyword...',
    drawerScopeChapter: 'Current Chapter',
    drawerScopeAll: 'All Chapters',
    drawerEmpty: 'No matching items found.',
    drawerBlockedMock: 'Formula Quick-Ref is locked during an active Mock Exam.',
    shortcutsTitle: 'Keyboard Shortcuts',
    scGroupPractice: 'Random Exercises & Review',
    scGroupMock: 'Mock Exam Room',
    scGroupFlashcards: 'EEN Flashcards',
    scGroupGlobal: 'Global',
    scSelectOption: 'Select option A–D',
    scCheckOrNext: 'Check answer / Next question',
    scRevealHint: 'Reveal next hint step',
    scBookmark: 'Save / unsave question',
    scSkip: 'Skip question',
    scClassicNav: 'Previous / Next (Classic mode)',
    scMockNav: 'Previous / Next question',
    scMockFlag: 'Flag / unflag for review',
    scFlipCard: 'Flip flashcard',
    scCardNav: 'Previous / Next card',
    scCardStatus: 'Mark Mastered / Needs Review',
    scToggleDrawer: 'Toggle Formula / Glossary Drawer',
    scToggleHelp: 'Show / hide shortcuts',
    scCloseOverlay: 'Close modal, drawer, or popover',
    // Phase A: Mock Exam Resume, History & Chapter Weakness Map
    mockResumeTitle: 'Unfinished Mock Exam Found',
    mockResumeMeta: 'Question {cur}/{total} · {answered} answered · {time} left',
    mockResumeMetaUntimed: 'Question {cur}/{total} · {answered} answered · Untimed',
    mockResumeBtn: '▶ Resume Exam',
    mockDiscardBtn: 'Discard Draft',
    mockDraftDiscarded: 'Unfinished Mock Exam draft discarded.',
    mockHistoryTitle: 'Mock Exam History',
    mockHistoryEmpty: 'No attempts yet. Take a Mock Exam to track your score trend.',
    mockHistoryBest: 'Best: {score}/10',
    mockHistoryCount: '{n} attempt(s)',
    mockWeaknessTitle: 'Chapter Weakness Radar',
    mockWeaknessEmpty: 'Practice a few chapters or take a Mock Exam to see your weakest areas.',
    mockWeaknessAllGood: 'No active wrong answers in any chapter — great shape!',
    mockWeaknessWrong: '{n} wrong',
    mockWeaknessSkipped: '{n} skipped',
    mockWeaknessSolved: '{s}/{t} solved',
    mockWeaknessAction: 'Practice →',
  },
  vi: {
    brandSubtitle: 'Cổng Học Tập Kỹ Thuật ECE',
    subjectsLabel: 'Winter Semester 2026',
    subjectMastery: 'Tiến độ môn học',
    chaptersLabel: 'Chương & Bài giảng',
    reviewMistakes: 'Ôn câu làm sai',
    savedExercises: 'Câu hỏi đã lưu',
    subj_physics: 'Vật lý 1 (Physics 1)',
    subj_linalg: 'Đại số Tuyến tính (Linear Algebra)',
    subj_calculus: 'Giải tích 1 (Calculus 1)',
    subj_english_eng: 'English for Engineering',
    tabFormulas: 'Kho Công Thức',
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
    toastProcessVerified: 'Đã xác nhận đúng trình tự & lưu tiến độ!',
    reviewedBadge: '✓ Đã ôn',
    openBadge: 'Chưa ôn',
    quizCount: '{solved}/{total} câu',
    coreFormulasCount: '{n} công thức & định lý trọng tâm',
    noFormulasTitle: 'Chưa có công thức trong chương này',
    noFormulasDesc: 'Dùng nút "Nhập / Sao lưu JSON" để thêm công thức từ NotebookLM.',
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
    statusBookmarked: '★ Đã đánh dấu',
    bookmarkVocabTitle: 'Đánh dấu từ vựng',
    unbookmarkVocabTitle: 'Bỏ đánh dấu',
    reportIssueBtn: 'Báo lỗi',
    reportIssueTitle: '🚩 Báo lỗi nhanh',
    reportContextLabel: 'Ngữ cảnh hiện tại',
    reportMessageLabel: 'Nội dung lỗi cần sửa',
    reportMessagePlaceholder: 'Sai nghĩa, lỗi công thức, lỗi hiển thị...',
    reportSendBtn: 'Gửi',
    reportSendingBtn: 'Đang gửi...',
    reportErrEmpty: 'Vui lòng nhập nội dung lỗi trước khi gửi.',
    reportSuccessToast: 'Đã gửi báo lỗi lên Discord!',
    reportFailedPrefix: 'Gửi báo lỗi thất bại: ',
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
    cancelBtn: 'Đóng',
    // Cloud Run Sync (studio-backend)
    dataSyncBtn: '☁ Đồng bộ Cloud',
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
    cloudErrTimeout: 'Hết thời gian chờ đồng bộ Cloud (15 giây). Vui lòng thử lại.',
    cloudErrBadJson: 'Dữ liệu trả về từ Cloud không đúng định dạng tiến độ VGU STEM Studio.',
    // Formula / Glossary Quick-Ref Drawer & Keyboard Shortcuts
    drawerBtnFormulas: 'Công thức',
    drawerBtnGlossary: 'Từ vựng',
    drawerTitleFormulas: '∑ Tra nhanh Công thức',
    drawerTitleGlossary: 'Aa Tra nhanh Từ vựng',
    drawerSearchFormulas: 'Tìm công thức, ký hiệu, hoặc tag...',
    drawerSearchGlossary: 'Tìm thuật ngữ, định nghĩa, từ khóa...',
    drawerScopeChapter: 'Chương hiện tại',
    drawerScopeAll: 'Cả môn học',
    drawerEmpty: 'Không tìm thấy mục nào phù hợp.',
    drawerBlockedMock: 'Tra nhanh công thức bị khóa trong lúc đang làm bài Thi thử.',
    shortcutsTitle: 'Phím tắt bàn phím',
    scGroupPractice: 'Bài tập Ngẫu nhiên & Ôn tập',
    scGroupMock: 'Phòng thi thử (Mock Exam)',
    scGroupFlashcards: 'Flashcards (EEN)',
    scGroupGlobal: 'Toàn hệ thống',
    scSelectOption: 'Chọn đáp án A–D',
    scCheckOrNext: 'Kiểm tra đáp án / Câu tiếp',
    scRevealHint: 'Mở thêm 1 bước gợi ý',
    scBookmark: 'Lưu / bỏ lưu câu hỏi',
    scSkip: 'Bỏ qua câu hiện tại',
    scClassicNav: 'Câu trước / sau (Chế độ cổ điển)',
    scMockNav: 'Câu trước / câu sau',
    scMockFlag: 'Gắn / bỏ cờ xem lại',
    scFlipCard: 'Lật thẻ từ vựng',
    scCardNav: 'Thẻ trước / thẻ sau',
    scCardStatus: 'Đánh dấu Đã thuộc / Cần ôn',
    scToggleDrawer: 'Bật / tắt ngăn kéo Công thức',
    scToggleHelp: 'Hiện / ẩn bảng phím tắt',
    scCloseOverlay: 'Đóng hộp thoại / ngăn kéo',
    // Phase A: Mock Exam Resume, History & Chapter Weakness Map
    mockResumeTitle: 'Có bài Thi thử đang làm dở',
    mockResumeMeta: 'Câu {cur}/{total} · Đã trả lời {answered} · Còn {time}',
    mockResumeMetaUntimed: 'Câu {cur}/{total} · Đã trả lời {answered} · Không giới hạn giờ',
    mockResumeBtn: '▶ Tiếp tục làm bài',
    mockDiscardBtn: 'Xóa bản nháp',
    mockDraftDiscarded: 'Đã xóa bản nháp bài thi thử.',
    mockHistoryTitle: 'Lịch sử thi thử',
    mockHistoryEmpty: 'Chưa có lượt thi nào. Hãy thi thử 1 đề để theo dõi tiến độ điểm.',
    mockHistoryBest: 'Cao nhất: {score}/10',
    mockHistoryCount: '{n} lượt thi',
    mockWeaknessTitle: 'Điểm yếu theo chương',
    mockWeaknessEmpty: 'Hãy làm thêm bài tập hoặc thi thử để hệ thống soi chương yếu nhất.',
    mockWeaknessAllGood: 'Hiện không còn câu sai nào ở các chương — phong độ rất tốt!',
    mockWeaknessWrong: 'Sai {n}',
    mockWeaknessSkipped: 'Bỏ qua {n}',
    mockWeaknessSolved: 'Đúng {s}/{t}',
    mockWeaknessAction: 'Ôn ngay →',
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

const ALLOWED_INLINE_TAGS = new Set(['strong', 'em', 'b', 'i', 'sub', 'sup', 'code']);

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function isEditableTarget(target) {
  if (!target || typeof target !== 'object') return false;
  const tag = typeof target.tagName === 'string' ? target.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  if (typeof target.closest === 'function' && target.closest('[contenteditable="true"]')) {
    return true;
  }
  return false;
}

export function filterQuickRefItems(items, query, lang = currentLang) {
  const list = Array.isArray(items) ? items : [];
  const q = String(query ?? '').trim().toLowerCase();
  if (!q) return list;

  return list.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    const parts = [
      item.title,
      item.title_vi,
      loc(item, 'title', lang),
      item.explanation,
      item.explanation_vi,
      loc(item, 'explanation', lang),
      item.latex,
      ...(Array.isArray(item.tags) ? item.tags : []),
      item.term,
      item.pos,
      item.definition,
      item.definition_vi,
      loc(item, 'definition', lang),
      item.example,
      ...(Array.isArray(item.conditionKeywords) ? item.conditionKeywords : []),
    ];
    return parts.filter(Boolean).join(' ').toLowerCase().includes(q);
  });
}

export function sanitizeHtml(str) {
  return escapeHtml(str)
    .replace(/&lt;(\/?)([a-zA-Z]+)&gt;/g, (match, slash, tag) => {
      const lower = tag.toLowerCase();
      if (ALLOWED_INLINE_TAGS.has(lower)) return `<${slash}${lower}>`;
      if (!slash && lower === 'br') return '<br>';
      return match;
    })
    .replace(/&lt;br\s*\/&gt;/gi, '<br/>');
}

/**
 * Utility: Safely render all KaTeX expressions inside a DOM element.
 * Supports $$...$$, $...$, \[...\], and \(...\).
 */
export function renderMath(element, attempt = 0) {
  if (!element) return;
  if (typeof window.renderMathInElement !== 'function') {
    if (attempt < 5) {
      setTimeout(() => {
        renderMath(element, attempt + 1);
      }, 150);
    }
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
    this._needsLocalProgressCleanup = false;
    this.progress = this.loadProgress();
    this.cloudConfig = this.loadCloudConfig();
    this._autoPushTimer = null;
    this._syncLock = null;
    this._lastSyncSuccessAt = 0;
    this._onCloudSyncUpdate = null;
  }

  /**
   * Load static curriculum from repo ./data/*.json using CURRICULUM_VERSION
   * for cache-busting, and clear any stale legacy curriculum cache on version bump.
   */
  async init() {
    const entries = Object.entries(SUBJECT_FILES);
    const results = await Promise.all(
      entries.map(async ([key, url]) => {
        const freshUrl = `${url}?v=${CURRICULUM_VERSION}`;
        const response = await fetch(freshUrl);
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

  _normalizeQuestionList(rawList, timestampKey = null) {
    if (!Array.isArray(rawList)) return [];
    const byId = new Map();

    for (const raw of rawList) {
      let questionId = '';
      let chapterId = '';
      let subjectId = '';
      let ts = '';

      if (typeof raw === 'string') {
        questionId = raw.trim();
      } else if (raw && typeof raw === 'object') {
        questionId = String(raw.questionId || raw.id || '').trim();
        chapterId = typeof raw.chapterId === 'string' ? raw.chapterId.trim() : '';
        subjectId = typeof raw.subjectId === 'string' ? raw.subjectId.trim() : '';
        if (timestampKey && typeof raw[timestampKey] === 'string' && raw[timestampKey]) {
          ts = raw[timestampKey];
        }
      }

      if (!questionId) continue;

      const locInfo = this.resolveQuestionLocation(subjectId, chapterId, questionId);
      const existing = byId.get(questionId);
      const hasNewerTs =
        Boolean(timestampKey && ts) && (!existing?.[timestampKey] || ts > existing[timestampKey]);
      if (
        !existing ||
        (!existing.subjectId && locInfo.subjectId) ||
        (!existing.chapterId && locInfo.chapterId) ||
        hasNewerTs
      ) {
        const entry = {
          questionId,
          subjectId: locInfo.subjectId || existing?.subjectId || '',
          chapterId: locInfo.chapterId || existing?.chapterId || '',
        };
        if (timestampKey) {
          entry[timestampKey] = hasNewerTs
            ? ts
            : existing?.[timestampKey] || ts || new Date().toISOString();
        }
        byId.set(questionId, entry);
      }
    }

    return Array.from(byId.values());
  }

  normalizeWrongList(rawList) {
    return this._normalizeQuestionList(rawList, null);
  }

  normalizeSavedList(rawList) {
    return this._normalizeQuestionList(rawList, 'savedAt');
  }

  normalizeSkippedList(rawList) {
    return this._normalizeQuestionList(rawList, 'skippedAt');
  }

  createEmptyProgress() {
    return {
      completedChapters: [],
      wrongAnswers: [], // Array of { questionId, subjectId, chapterId }
      savedQuestions: [], // Array of { questionId, subjectId, chapterId, savedAt }
      skippedQuestions: [], // Array of { questionId, subjectId, chapterId, skippedAt }
      masteredFormulas: [],
      flashcardProgress: {}, // Map of { [vocabId]: 'mastered' | 'review' }
      savedVocab: [], // Array of bookmarked EEN vocab IDs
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
      Array.isArray(legacyProgress.savedVocab) ||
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

    const rawSavedVocab = Array.isArray(rawData.savedVocab)
      ? rawData.savedVocab
      : Array.isArray(legacyProgress.savedVocab)
      ? legacyProgress.savedVocab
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

    const rawMockExamHistory = Array.isArray(rawQuizStatsObj.mockExamHistory)
      ? rawQuizStatsObj.mockExamHistory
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
      savedVocab: [...new Set(rawSavedVocab.filter((id) => typeof id === 'string' && id.trim()))],
      quizStats: {
        ...rawQuizStatsObj,
        correctQuestions: rawCorrect.filter((id) => typeof id === 'string' && id.trim()),
        completedProcessTasks: rawProcessTasks.filter((id) => typeof id === 'string' && id.trim()),
        completedMockExams: rawCompletedMockExams.filter(
          (id) => typeof id === 'string' && ALL_SUBJECT_KEYS.includes(id.trim())
        ),
        mockExamHistory: this.normalizeMockExamHistory(rawMockExamHistory),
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

  isVocabSaved(vocabId) {
    return Array.isArray(this.progress.savedVocab) && this.progress.savedVocab.includes(vocabId);
  }

  toggleSavedVocab(vocabId) {
    if (!vocabId || typeof vocabId !== 'string') return false;
    if (!Array.isArray(this.progress.savedVocab)) {
      this.progress.savedVocab = [];
    }
    const idx = this.progress.savedVocab.indexOf(vocabId);
    let saved;
    if (idx >= 0) {
      this.progress.savedVocab.splice(idx, 1);
      saved = false;
    } else {
      this.progress.savedVocab.push(vocabId);
      saved = true;
    }
    this.saveProgress();
    return saved;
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

  markMockExamCompleted(subjectId, { skipSave = false } = {}) {
    if (!ALL_SUBJECT_KEYS.includes(subjectId)) return;
    if (!this.progress.quizStats || typeof this.progress.quizStats !== 'object') {
      this.progress.quizStats = {
        correctQuestions: [],
        completedProcessTasks: [],
        completedMockExams: [],
        mockExamHistory: [],
      };
    }
    if (!Array.isArray(this.progress.quizStats.completedMockExams)) {
      this.progress.quizStats.completedMockExams = [];
    }
    if (!this.progress.quizStats.completedMockExams.includes(subjectId)) {
      this.progress.quizStats.completedMockExams.push(subjectId);
      if (!skipSave) this.saveProgress();
    }
  }

  normalizeMockExamHistory(rawList) {
    if (!Array.isArray(rawList)) return [];
    const byId = new Map();
    for (const raw of rawList) {
      if (!raw || typeof raw !== 'object') continue;
      const subjectId = typeof raw.subjectId === 'string' ? raw.subjectId.trim() : '';
      if (!ALL_SUBJECT_KEYS.includes(subjectId)) continue;
      const score10 = Number(raw.score10);
      const score100 = Number(raw.score100);
      const correct = Number(raw.correct);
      const total = Number(raw.total);
      const elapsedSeconds = Math.max(0, Number(raw.elapsedSeconds) || 0);
      if (!Number.isFinite(score10) || !Number.isFinite(total) || total <= 0) continue;

      const takenAt =
        typeof raw.takenAt === 'string' && raw.takenAt
          ? raw.takenAt
          : new Date().toISOString();
      const id =
        typeof raw.id === 'string' && raw.id.trim()
          ? raw.id.trim()
          : `${subjectId}_${takenAt}_${Math.round(score100 || score10 * 10)}`;

      if (!byId.has(id)) {
        byId.set(id, {
          id,
          subjectId,
          score10: Math.round(score10 * 10) / 10,
          score100: Number.isFinite(score100)
            ? Math.round(score100 * 10) / 10
            : Math.round(score10 * 100) / 10,
          correct: Math.max(0, Math.round(Number.isFinite(correct) ? correct : 0)),
          total: Math.round(total),
          elapsedSeconds: Math.round(elapsedSeconds),
          takenAt,
        });
      }
    }
    return Array.from(byId.values())
      .sort((a, b) => (b.takenAt || '').localeCompare(a.takenAt || ''))
      .slice(0, 50);
  }

  recordMockExamAttempt(
    { subjectId, score10, score100, correct, total, elapsedSeconds },
    { skipSave = false } = {}
  ) {
    if (!ALL_SUBJECT_KEYS.includes(subjectId)) return null;
    if (!this.progress.quizStats || typeof this.progress.quizStats !== 'object') {
      this.progress.quizStats = {
        correctQuestions: [],
        completedProcessTasks: [],
        completedMockExams: [],
        mockExamHistory: [],
      };
    }
    const existing = this.normalizeMockExamHistory(this.progress.quizStats.mockExamHistory);
    const entry = {
      id: `mock-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      subjectId,
      score10: Math.round((Number(score10) || 0) * 10) / 10,
      score100: Math.round((Number(score100) || 0) * 10) / 10,
      correct: Math.max(0, Math.round(Number(correct) || 0)),
      total: Math.max(1, Math.round(Number(total) || 1)),
      elapsedSeconds: Math.max(0, Math.round(Number(elapsedSeconds) || 0)),
      takenAt: new Date().toISOString(),
    };
    this.progress.quizStats.mockExamHistory = this.normalizeMockExamHistory([entry, ...existing]);
    this.markMockExamCompleted(subjectId, { skipSave: true });
    if (!skipSave) this.saveProgress();
    return entry;
  }

  getMockExamHistory(subjectId = null, limit = 5) {
    const all = this.normalizeMockExamHistory(this.progress.quizStats?.mockExamHistory);
    const filtered = subjectId ? all.filter((item) => item.subjectId === subjectId) : all;
    return limit > 0 ? filtered.slice(0, limit) : filtered;
  }

  getChapterWeaknessStats(subjectId) {
    const subject = this.getSubject(subjectId);
    if (!subject || !Array.isArray(subject.chapters)) return [];

    const correctSet = new Set(this.progress.quizStats?.correctQuestions || []);
    const wrongByChapter = new Map();
    for (const item of this.progress.wrongAnswers || []) {
      if (item.subjectId !== subjectId || !item.chapterId) continue;
      wrongByChapter.set(item.chapterId, (wrongByChapter.get(item.chapterId) || 0) + 1);
    }
    const skippedByChapter = new Map();
    for (const item of this.progress.skippedQuestions || []) {
      if (item.subjectId !== subjectId || !item.chapterId) continue;
      skippedByChapter.set(item.chapterId, (skippedByChapter.get(item.chapterId) || 0) + 1);
    }

    const stats = subject.chapters.map((ch) => {
      const qs = this.getChapterPracticeQuestions(ch);
      const total = qs.length;
      const solved = qs.filter((q) => q && q.id && correctSet.has(q.id)).length;
      const wrong = wrongByChapter.get(ch.id) || 0;
      const skipped = skippedByChapter.get(ch.id) || 0;
      const attempted = solved + wrong;
      const accuracy = attempted > 0 ? Math.round((solved / attempted) * 100) : null;
      return {
        chapterId: ch.id,
        chapterObj: ch,
        solved,
        wrong,
        skipped,
        total,
        attempted,
        accuracy,
      };
    });

    return stats.sort((a, b) => {
      if (b.wrong !== a.wrong) return b.wrong - a.wrong;
      if (b.skipped !== a.skipped) return b.skipped - a.skipped;
      const accA = a.accuracy === null ? 101 : a.accuracy;
      const accB = b.accuracy === null ? 101 : b.accuracy;
      if (accA !== accB) return accA - accB;
      const ratioA = a.total > 0 ? a.solved / a.total : 1;
      const ratioB = b.total > 0 ? b.solved / b.total : 1;
      return ratioA - ratioB;
    });
  }

  /* ==================== PROGRESS TRACKING ==================== */

  isChapterReviewed(chapterId) {
    if (this.isVirtualChapter(chapterId)) return false;
    return (this.progress.completedChapters || []).includes(chapterId);
  }

  _recordRemoval(bucket, id) {
    if (!id) return;
    if (!this.progress.quizStats || typeof this.progress.quizStats !== 'object') {
      this.progress.quizStats = {
        correctQuestions: [],
        completedProcessTasks: [],
        completedMockExams: [],
      };
    }
    if (!this.progress.quizStats.removals || typeof this.progress.quizStats.removals !== 'object') {
      this.progress.quizStats.removals = {};
    }
    if (!this.progress.quizStats.removals[bucket] || typeof this.progress.quizStats.removals[bucket] !== 'object') {
      this.progress.quizStats.removals[bucket] = {};
    }
    this.progress.quizStats.removals[bucket][id] = new Date().toISOString();
  }

  _clearRemoval(bucket, id) {
    if (!id || !this.progress.quizStats?.removals?.[bucket]) return;
    delete this.progress.quizStats.removals[bucket][id];
  }

  _recordCompletedAt(chapterId) {
    if (!chapterId) return;
    if (!this.progress.quizStats || typeof this.progress.quizStats !== 'object') {
      this.progress.quizStats = {
        correctQuestions: [],
        completedProcessTasks: [],
        completedMockExams: [],
      };
    }
    if (!this.progress.quizStats.completedAt || typeof this.progress.quizStats.completedAt !== 'object') {
      this.progress.quizStats.completedAt = {};
    }
    this.progress.quizStats.completedAt[chapterId] = new Date().toISOString();
  }

  toggleChapterReviewed(chapterId) {
    if (this.isVirtualChapter(chapterId)) return false;
    if (!Array.isArray(this.progress.completedChapters)) {
      this.progress.completedChapters = [];
    }
    const idx = this.progress.completedChapters.indexOf(chapterId);
    if (idx >= 0) {
      this.progress.completedChapters.splice(idx, 1);
      this._recordRemoval('completedChapters', chapterId);
    } else {
      this.progress.completedChapters.push(chapterId);
      this._clearRemoval('completedChapters', chapterId);
      this._recordCompletedAt(chapterId);
    }
    this.saveProgress();
    return this.isChapterReviewed(chapterId);
  }

  recordQuestionResult(subjectId, chapterId, questionId, isCorrect, { skipSave = false } = {}) {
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
    if (!skipSave) {
      this.saveProgress();
    }
  }

  _getQuestionEntries(rawList, subjectFilter = null, chapterFilter = null) {
    const valid = [];
    const filterBySubject = subjectFilter !== null && subjectFilter !== undefined;
    const filterByChapter = chapterFilter !== null && chapterFilter !== undefined;

    for (const entry of rawList || []) {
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

  getWrongQuestionEntries(subjectFilter = null, chapterFilter = null) {
    return this._getQuestionEntries(this.progress.wrongAnswers, subjectFilter, chapterFilter);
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
      this._recordRemoval('savedQuestions', questionId);
      saved = false;
    } else {
      const locInfo = this.resolveQuestionLocation(subjectId, chapterId, questionId);
      this.progress.savedQuestions.push({
        questionId,
        subjectId: locInfo.subjectId,
        chapterId: locInfo.chapterId,
        savedAt: new Date().toISOString(),
      });
      this._clearRemoval('savedQuestions', questionId);
      saved = true;
    }
    this.saveProgress();
    return saved;
  }

  getSavedQuestionEntries(subjectFilter = null, chapterFilter = null) {
    return this._getQuestionEntries(this.progress.savedQuestions, subjectFilter, chapterFilter);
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

  getSkippedQuestionEntries(subjectFilter = null, chapterFilter = null) {
    return this._getQuestionEntries(this.progress.skippedQuestions, subjectFilter, chapterFilter);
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
    this._clearRemoval('completedChapters', chapter.id);
    this._recordCompletedAt(chapter.id);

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

    if (Array.isArray(this.progress.completedChapters)) {
      this.progress.completedChapters = this.progress.completedChapters.filter(
        (id) => id !== chapter.id
      );
    }
    this._recordRemoval('completedChapters', chapter.id);

    this.saveProgress();
    return qIdSet.size;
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
    const trimmed = rawUrl.trim().replace(/\/+$/, '');
    if (!trimmed) return '';
    try {
      const parsed = new URL(trimmed);
      const isHttps = parsed.protocol === 'https:';
      const isLocalHttp =
        parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
      if (!isHttps && !isLocalHttp) return '';
      return trimmed;
    } catch {
      return '';
    }
  }

  _persistCloudConfig() {
    const publicConfig = {
      backendUrl: this.cloudConfig.backendUrl,
      autoPull: this.cloudConfig.autoPull,
      autoPush: this.cloudConfig.autoPush,
      lastSynced: this.cloudConfig.lastSynced,
    };
    try {
      localStorage.setItem(STORAGE_KEYS.CLOUD_CONFIG, JSON.stringify(publicConfig));
    } catch {
      // ignore storage errors
    }
    try {
      if (this.cloudConfig.pin) {
        sessionStorage.setItem(STORAGE_KEYS.CLOUD_PIN, this.cloudConfig.pin);
      } else {
        sessionStorage.removeItem(STORAGE_KEYS.CLOUD_PIN);
      }
    } catch {
      // ignore storage errors
    }
  }

  loadCloudConfig() {
    const fallback = {
      backendUrl: '',
      pin: '',
      autoPull: true,
      autoPush: true,
      lastSynced: '',
    };
    let sessionPin = '';
    try {
      sessionPin = (sessionStorage.getItem(STORAGE_KEYS.CLOUD_PIN) || '').trim();
    } catch {
      // ignore storage errors
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CLOUD_CONFIG);
      if (!raw) return { ...fallback, pin: sessionPin };
      const parsed = JSON.parse(raw);
      const legacyPin = typeof parsed.pin === 'string' ? parsed.pin.trim() : '';
      const cfg = {
        backendUrl: this.normalizeBackendUrl(parsed.backendUrl),
        pin: sessionPin || legacyPin,
        autoPull: typeof parsed.autoPull === 'boolean' ? parsed.autoPull : true,
        autoPush: typeof parsed.autoPush === 'boolean' ? parsed.autoPush : true,
        lastSynced: typeof parsed.lastSynced === 'string' ? parsed.lastSynced : '',
      };
      if (legacyPin) {
        this.cloudConfig = cfg;
        this._persistCloudConfig();
      }
      return cfg;
    } catch {
      return { ...fallback, pin: sessionPin };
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
    this._persistCloudConfig();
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
    try {
      sessionStorage.removeItem(STORAGE_KEYS.CLOUD_PIN);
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
   * Build cloud sync payload containing STRICTLY the keys in SYNC_PROGRESS_KEYS.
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
      savedVocab: [...(this.progress.savedVocab || [])],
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

    const mergeTimestampMap = (a = {}, b = {}) => {
      const mergedMap = {};
      const srcA = a && typeof a === 'object' ? a : {};
      const srcB = b && typeof b === 'object' ? b : {};
      for (const [k, v] of [...Object.entries(srcA), ...Object.entries(srcB)]) {
        if (typeof v !== 'string' || !v) continue;
        if (!mergedMap[k] || v > mergedMap[k]) mergedMap[k] = v;
      }
      return mergedMap;
    };

    const mergeRemovals = (a = {}, b = {}) => {
      const out = {};
      for (const bucket of ['completedChapters', 'savedQuestions']) {
        const mergedBucket = mergeTimestampMap(a?.[bucket], b?.[bucket]);
        if (Object.keys(mergedBucket).length > 0) out[bucket] = mergedBucket;
      }
      return out;
    };

    const removals = mergeRemovals(cleanLocal.quizStats?.removals, cleanRemote.quizStats?.removals);
    const completedAt = mergeTimestampMap(
      cleanLocal.quizStats?.completedAt,
      cleanRemote.quizStats?.completedAt
    );
    const removedChapters = removals.completedChapters || {};
    const removedSaved = removals.savedQuestions || {};

    const completedChapters = unionStrings(
      cleanLocal.completedChapters,
      cleanRemote.completedChapters
    ).filter(
      (id) => !removedChapters[id] || (completedAt[id] && completedAt[id] > removedChapters[id])
    );
    const masteredFormulas = unionStrings(
      cleanLocal.masteredFormulas,
      cleanRemote.masteredFormulas
    );
    const savedVocab = unionStrings(
      cleanLocal.savedVocab,
      cleanRemote.savedVocab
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

    const correctSet = new Set(correctQuestions);
    const wrongAnswers = this.normalizeWrongList([
      ...(cleanLocal.wrongAnswers || []),
      ...(cleanRemote.wrongAnswers || []),
    ]).filter((item) => !correctSet.has(item.questionId));
    const savedQuestions = this.normalizeSavedList([
      ...(cleanLocal.savedQuestions || []),
      ...(cleanRemote.savedQuestions || []),
    ]).filter((item) => {
      const removedAt = removedSaved[item.questionId];
      return !removedAt || (item.savedAt && item.savedAt > removedAt);
    });

    const skippedQuestions = this.normalizeSkippedList([
      ...(cleanLocal.skippedQuestions || []),
      ...(cleanRemote.skippedQuestions || []),
    ]).filter((item) => !correctSet.has(item.questionId));

    const mockExamHistory = this.normalizeMockExamHistory([
      ...(cleanLocal.quizStats?.mockExamHistory || []),
      ...(cleanRemote.quizStats?.mockExamHistory || []),
    ]);

    const merged = {
      completedChapters,
      wrongAnswers,
      savedQuestions,
      skippedQuestions,
      masteredFormulas,
      flashcardProgress,
      savedVocab,
      quizStats: {
        ...(cleanRemote.quizStats || {}),
        ...(cleanLocal.quizStats || {}),
        correctQuestions,
        completedProcessTasks,
        completedMockExams,
        mockExamHistory,
        ...(Object.keys(removals).length > 0 ? { removals } : {}),
        ...(Object.keys(completedAt).length > 0 ? { completedAt } : {}),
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
      sameIdSet(cleanLocal.savedVocab, merged.savedVocab) &&
      sameIdSet(cleanLocal.quizStats?.correctQuestions, merged.quizStats.correctQuestions) &&
      sameIdSet(
        cleanLocal.quizStats?.completedProcessTasks,
        merged.quizStats.completedProcessTasks
      ) &&
      sameIdSet(cleanLocal.quizStats?.completedMockExams, merged.quizStats.completedMockExams) &&
      sameIdSet(
        (cleanLocal.quizStats?.mockExamHistory || []).map((x) => x.id),
        merged.quizStats.mockExamHistory.map((x) => x.id)
      ) &&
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

  async _runWithSyncLock(task) {
    const prev = this._syncLock || Promise.resolve();
    let release;
    const next = new Promise((resolve) => {
      release = resolve;
    });
    this._syncLock = prev.then(() => next, () => next);
    await prev.catch(() => {});
    try {
      return await task();
    } finally {
      release();
    }
  }

  /**
   * Push STRICTLY the 7 whitelisted progress keys to Google Cloud Run (studio-backend).
   * POST <backendUrl>/api/sync/stem
   */
  async pushToCloud() {
    return this._runWithSyncLock(async () => {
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
    } catch (err) {
      if (err?.name === 'AbortError') throw new Error(t('cloudErrTimeout'));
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
    this._persistCloudConfig();
    this._onCloudSyncUpdate?.();

    return { lastSynced: syncedTime };
    });
  }

  /**
   * Send a quick issue report to studio-backend (Discord webhook bridge).
   * POST <backendUrl>/api/report-issue
   */
  async reportIssue({ context = '', message = '', pageUrl = '' } = {}) {
    const baseUrl = this.normalizeBackendUrl(this.cloudConfig.backendUrl);
    const pin = (this.cloudConfig.pin || '').trim();
    const cleanMessage = String(message || '').trim();
    if (!baseUrl) throw new Error(t('cloudErrNoUrl'));
    if (!pin) throw new Error(t('cloudErrNoPin'));
    if (!cleanMessage) throw new Error(t('reportErrEmpty'));

    const url = `${baseUrl}/api/report-issue`;
    const payload = {
      app: 'VGU STEM Studio',
      context: String(context || '').trim(),
      message: cleanMessage,
      pageUrl: String(pageUrl || (typeof window !== 'undefined' ? window.location.href : '')),
    };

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
    } catch (err) {
      if (err?.name === 'AbortError') throw new Error(t('cloudErrTimeout'));
      throw new Error(t('cloudErrNetwork'));
    } finally {
      clearTimeout(timeoutId);
    }

    if (!response.ok) {
      throw this.mapCloudHttpError(response.status);
    }

    return { ok: true };
  }

  /**
   * Pull ONLY personal user progress from Google Cloud Run (studio-backend).
   * GET <backendUrl>/api/sync/stem
   * Static curriculum from ./data/*.json is NEVER overwritten.
   */
  async pullFromCloud({ merge = true } = {}) {
    return this._runWithSyncLock(async () => {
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
    } catch (err) {
      if (err?.name === 'AbortError') throw new Error(t('cloudErrTimeout'));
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
    this._persistCloudConfig();
    this._onCloudSyncUpdate?.();

    return { lastSynced: syncedTime, hasChanges };
    });
  }
}
