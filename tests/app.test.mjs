import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Lightweight browser storage / DOM shims before importing app modules
function makeStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
    _map: map,
  };
}

globalThis.localStorage = makeStorage();
globalThis.sessionStorage = makeStorage();
globalThis.document = {
  documentElement: { lang: 'en' },
};
globalThis.window = {
  renderMathInElement: undefined,
};
globalThis.Node = { TEXT_NODE: 3 };

const dmModule = await import('../js/dataManager.js');
const { DataManager, renderMath, t } = dmModule;
const quizModule = await import('../js/quiz.js');
const { fisherYatesShuffle } = quizModule;

function makeFixtureCurriculum() {
  return {
    physics: {
      id: 'physics',
      code: 'ECE-PHY101',
      name: 'Physics 1',
      chapters: [
        {
          id: 'phy-lec-1',
          title: 'Lecture 1',
          questions: [
            { id: 'phy-1-q1', type: 'mcq', options: ['a', 'b'], answer: 0 },
            { id: 'phy-1-q2', type: 'numeric', answer: 5 },
          ],
        },
      ],
      mockExamPool: [],
    },
  };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.renderMathInElement = undefined;
});

describe('Item 1: Cloud PIN stored in sessionStorage', () => {
  test('saveCloudConfig keeps pin out of localStorage and stores it in sessionStorage', () => {
    const dm = new DataManager();
    dm.saveCloudConfig({
      backendUrl: 'https://studio-backend-abc.a.run.app/',
      pin: 'secret-1234',
      autoPull: true,
      autoPush: true,
    });

    const rawLocal = localStorage.getItem('vgu_stem_studio_cloud_config_v1');
    const parsedLocal = JSON.parse(rawLocal);
    assert.equal(parsedLocal.pin, undefined);
    assert.equal(parsedLocal.backendUrl, 'https://studio-backend-abc.a.run.app');
    assert.equal(sessionStorage.getItem('vgu_stem_studio_cloud_pin_session_v1'), 'secret-1234');
    assert.equal(dm.getCloudConfig().pin, 'secret-1234');
  });

  test('loadCloudConfig migrates legacy pin from localStorage to sessionStorage and strips it', () => {
    localStorage.setItem(
      'vgu_stem_studio_cloud_config_v1',
      JSON.stringify({
        backendUrl: 'https://studio-backend-abc.a.run.app',
        pin: 'legacy-9999',
        autoPull: true,
        autoPush: false,
        lastSynced: '',
      })
    );
    const dm = new DataManager();
    assert.equal(dm.getCloudConfig().pin, 'legacy-9999');
    assert.equal(sessionStorage.getItem('vgu_stem_studio_cloud_pin_session_v1'), 'legacy-9999');
    const afterLocal = JSON.parse(localStorage.getItem('vgu_stem_studio_cloud_config_v1'));
    assert.equal(afterLocal.pin, undefined);
  });

  test('clearCloudConfig clears both localStorage config and sessionStorage pin', () => {
    const dm = new DataManager();
    dm.saveCloudConfig({
      backendUrl: 'https://studio-backend-abc.a.run.app',
      pin: 'secret-1234',
    });
    dm.clearCloudConfig();
    assert.equal(localStorage.getItem('vgu_stem_studio_cloud_config_v1'), null);
    assert.equal(sessionStorage.getItem('vgu_stem_studio_cloud_pin_session_v1'), null);
  });
});

describe('Item 3 & 10: Shared escapeHtml and sanitizeHtml', () => {
  test('escapeHtml escapes &, <, >, and "', () => {
    assert.equal(typeof dmModule.escapeHtml, 'function');
    assert.equal(
      dmModule.escapeHtml('<a href="x">&test</a>'),
      '&lt;a href=&quot;x&quot;&gt;&amp;test&lt;/a&gt;'
    );
  });

  test('sanitizeHtml escapes dangerous tags/attrs while keeping allowed formatting tags', () => {
    assert.equal(typeof dmModule.sanitizeHtml, 'function');
    const dirty =
      '<strong>OK</strong> <em>italic</em> <br/> <sub>g</sub><sup>2</sup> <code>x</code> ' +
      '<script>alert(1)</script> <img src=x onerror=alert(1)> <strong onclick="evil()">bad</strong>';
    const clean = dmModule.sanitizeHtml(dirty);
    assert.match(clean, /<strong>OK<\/strong>/);
    assert.match(clean, /<em>italic<\/em>/);
    assert.match(clean, /<br\s*\/?>/);
    assert.match(clean, /<sub>g<\/sub><sup>2<\/sup>/);
    assert.match(clean, /<code>x<\/code>/);
    assert.doesNotMatch(clean, /<script/i);
    assert.doesNotMatch(clean, /<img/i);
    assert.doesNotMatch(clean, /<[^>]*\bonclick=/i);
    assert.match(clean, /&lt;strong onclick=&quot;evil\(\)&quot;&gt;/);
    assert.match(clean, /&lt;script&gt;/);
  });
});

describe('Item 4: Deletion tombstones in mergeProgress', () => {
  test('unbookmarking records a removal timestamp and mergeProgress does not resurrect it', () => {
    const dm = new DataManager();
    dm.curriculum = makeFixtureCurriculum();

    const oldSavedAt = '2026-01-01T00:00:00.000Z';
    dm.progress.savedQuestions = [
      { questionId: 'phy-1-q1', subjectId: 'physics', chapterId: 'phy-lec-1', savedAt: oldSavedAt },
    ];
    // Toggle off -> removes and records tombstone
    const saved = dm.toggleSavedQuestion('physics', 'phy-lec-1', 'phy-1-q1');
    assert.equal(saved, false);
    assert.ok(dm.progress.quizStats?.removals?.savedQuestions?.['phy-1-q1']);

    const remote = {
      completedChapters: [],
      wrongAnswers: [],
      savedQuestions: [
        { questionId: 'phy-1-q1', subjectId: 'physics', chapterId: 'phy-lec-1', savedAt: oldSavedAt },
      ],
      skippedQuestions: [],
      masteredFormulas: [],
      flashcardProgress: {},
      quizStats: { correctQuestions: [], completedProcessTasks: [], completedMockExams: [] },
    };

    const { merged } = dm.mergeProgress(dm.progress, remote);
    assert.deepEqual(merged.savedQuestions, []);

    // Re-adding clears the removal tombstone
    const reSaved = dm.toggleSavedQuestion('physics', 'phy-lec-1', 'phy-1-q1');
    assert.equal(reSaved, true);
    assert.equal(dm.progress.quizStats?.removals?.savedQuestions?.['phy-1-q1'], undefined);
  });

  test('unmarking chapter review records a removal tombstone respected by mergeProgress', () => {
    const dm = new DataManager();
    dm.curriculum = makeFixtureCurriculum();
    dm.toggleChapterReviewed('phy-lec-1');
    assert.equal(dm.isChapterReviewed('phy-lec-1'), true);
    dm.toggleChapterReviewed('phy-lec-1');
    assert.equal(dm.isChapterReviewed('phy-lec-1'), false);
    assert.ok(dm.progress.quizStats?.removals?.completedChapters?.['phy-lec-1']);

    const remote = {
      completedChapters: ['phy-lec-1'],
      wrongAnswers: [],
      savedQuestions: [],
      skippedQuestions: [],
      masteredFormulas: [],
      flashcardProgress: {},
      quizStats: { correctQuestions: [], completedProcessTasks: [], completedMockExams: [] },
    };
    const { merged } = dm.mergeProgress(dm.progress, remote);
    assert.deepEqual(merged.completedChapters, []);
  });

  test('newer remote savedAt wins over older local savedAt and removal tombstone', () => {
    const dm = new DataManager();
    dm.curriculum = makeFixtureCurriculum();
    const local = {
      completedChapters: [],
      wrongAnswers: [],
      savedQuestions: [
        { questionId: 'phy-1-q1', subjectId: 'physics', chapterId: 'phy-lec-1', savedAt: '2026-01-01T00:00:00.000Z' },
      ],
      skippedQuestions: [],
      masteredFormulas: [],
      flashcardProgress: {},
      quizStats: {
        correctQuestions: [],
        completedProcessTasks: [],
        completedMockExams: [],
        removals: { savedQuestions: { 'phy-1-q1': '2026-06-01T00:00:00.000Z' } },
      },
    };
    const remote = {
      completedChapters: [],
      wrongAnswers: [],
      savedQuestions: [
        { questionId: 'phy-1-q1', subjectId: 'physics', chapterId: 'phy-lec-1', savedAt: '2026-09-01T00:00:00.000Z' },
      ],
      skippedQuestions: [],
      masteredFormulas: [],
      flashcardProgress: {},
      quizStats: { correctQuestions: [], completedProcessTasks: [], completedMockExams: [] },
    };
    const { merged } = dm.mergeProgress(local, remote);
    assert.equal(merged.savedQuestions.length, 1);
    assert.equal(merged.savedQuestions[0].savedAt, '2026-09-01T00:00:00.000Z');
  });

  test('re-marking a chapter locally after a remote removal tombstone survives mergeProgress', () => {
    const dm = new DataManager();
    dm.curriculum = makeFixtureCurriculum();
    dm.toggleChapterReviewed('phy-lec-1');
    const remote = {
      completedChapters: [],
      wrongAnswers: [],
      savedQuestions: [],
      skippedQuestions: [],
      masteredFormulas: [],
      flashcardProgress: {},
      quizStats: {
        correctQuestions: [],
        completedProcessTasks: [],
        completedMockExams: [],
        removals: { completedChapters: { 'phy-lec-1': '2026-01-01T00:00:00.000Z' } },
      },
    };
    const { merged } = dm.mergeProgress(dm.progress, remote);
    assert.deepEqual(merged.completedChapters, ['phy-lec-1']);
  });
});

describe('Item 5: Versioned curriculum JSON fetch', () => {
  test('init() fetches JSON with ?v=<num> and without cache: no-store', async () => {
    const calls = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, opts) => {
      calls.push({ url, opts });
      return {
        ok: true,
        json: async () => ({ id: 'stub', code: 'X', name: 'X', chapters: [], mockExamPool: [] }),
      };
    };
    try {
      const dm = new DataManager();
      await dm.init();
      assert.equal(calls.length, 4);
      for (const call of calls) {
        assert.match(call.url, /\?v=\d+$/);
        assert.doesNotMatch(call.url, /\?t=\d+/);
        assert.notEqual(call.opts?.cache, 'no-store');
      }
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

describe('Item 6: Dead code removed from DataManager', () => {
  test('unused legacy methods no longer exist', () => {
    assert.equal(DataManager.prototype.loadCustomAdditions, undefined);
    assert.equal(DataManager.prototype.mergeChapterIntoSubject, undefined);
    assert.equal(DataManager.prototype.applyCustomAdditions, undefined);
    assert.equal(DataManager.prototype.removeQuestionSkipped, undefined);
  });
});

describe('Item 7: Batch saveProgress support in recordQuestionResult', () => {
  test('recordQuestionResult with skipSave:true updates progress without writing localStorage', () => {
    const dm = new DataManager();
    dm.curriculum = makeFixtureCurriculum();
    let writes = 0;
    const origSet = localStorage.setItem;
    localStorage.setItem = (...args) => {
      writes += 1;
      return origSet.apply(localStorage, args);
    };
    try {
      dm.recordQuestionResult('physics', 'phy-lec-1', 'phy-1-q1', true, { skipSave: true });
      assert.equal(writes, 0);
      assert.ok(dm.progress.quizStats.correctQuestions.includes('phy-1-q1'));
    } finally {
      localStorage.setItem = origSet;
    }
  });
});

describe('Item 10: Deduplicated normalize* and get*QuestionEntries', () => {
  test('normalize and get entries work for wrong, saved, and skipped lists', () => {
    const dm = new DataManager();
    dm.curriculum = makeFixtureCurriculum();

    dm.progress.wrongAnswers = dm.normalizeWrongList([{ questionId: 'phy-1-q1' }, 'phy-1-q1']);
    dm.progress.savedQuestions = dm.normalizeSavedList(['phy-1-q2']);
    dm.progress.skippedQuestions = dm.normalizeSkippedList(['phy-1-q1']);

    assert.equal(dm.getWrongQuestionEntries('physics').length, 1);
    assert.equal(dm.getSavedQuestionEntries('physics').length, 1);
    assert.equal(dm.getSkippedQuestionEntries('physics').length, 1);
    assert.ok(dm.progress.savedQuestions[0].savedAt);
    assert.ok(dm.progress.skippedQuestions[0].skippedAt);
  });
});

describe('Item 12: renderMath retries multiple times while KaTeX loads', () => {
  test('renderMath retries past 150ms when renderMathInElement becomes ready later', async () => {
    let called = false;
    const fakeEl = { querySelectorAll: () => [] };
    renderMath(fakeEl);

    // Become available after ~250ms (2nd retry tick at 300ms)
    setTimeout(() => {
      window.renderMathInElement = (el) => {
        if (el === fakeEl) called = true;
      };
    }, 250);

    await new Promise((r) => setTimeout(r, 500));
    assert.equal(called, true);
  });
});

describe('Item 14: AbortError timeout vs network error', () => {
  test('pushToCloud and pullFromCloud distinguish AbortError from generic network errors', async () => {
    const dm = new DataManager();
    dm.saveCloudConfig({ backendUrl: 'https://studio-backend.a.run.app', pin: '1234' });
    const origFetch = globalThis.fetch;
    try {
      globalThis.fetch = async () => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        throw err;
      };
      await assert.rejects(() => dm.pushToCloud(), (err) => {
        assert.notEqual(err.message, t('cloudErrNetwork'));
        assert.equal(err.message, t('cloudErrTimeout'));
        assert.notEqual(t('cloudErrTimeout'), 'cloudErrTimeout');
        return true;
      });
      await assert.rejects(() => dm.pullFromCloud(), (err) => {
        assert.equal(err.message, t('cloudErrTimeout'));
        return true;
      });

      globalThis.fetch = async () => {
        throw new TypeError('Failed to fetch');
      };
      await assert.rejects(() => dm.pushToCloud(), { message: t('cloudErrNetwork') });
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

describe('Item 9: Core regression tests', () => {
  test('normalizeBackendUrl allows https and localhost http, rejects plain http & javascript:', () => {
    const dm = new DataManager();
    assert.equal(dm.normalizeBackendUrl('https://studio-backend-123.a.run.app/'), 'https://studio-backend-123.a.run.app');
    assert.equal(dm.normalizeBackendUrl('http://studio-backend-123.a.run.app'), '');
    assert.equal(dm.normalizeBackendUrl('http://localhost:8080/'), 'http://localhost:8080');
    assert.equal(dm.normalizeBackendUrl('http://127.0.0.1:3000/'), 'http://127.0.0.1:3000');
    assert.equal(dm.normalizeBackendUrl('javascript:alert(1)'), '');
  });

  test('mergeProgress drops wrongAnswers and skippedQuestions already in correctQuestions', () => {
    const dm = new DataManager();
    dm.curriculum = makeFixtureCurriculum();
    const local = {
      completedChapters: [],
      wrongAnswers: [],
      savedQuestions: [],
      skippedQuestions: [],
      masteredFormulas: [],
      flashcardProgress: {},
      quizStats: { correctQuestions: ['phy-1-q1'], completedProcessTasks: [], completedMockExams: [] },
    };
    const remote = {
      completedChapters: [],
      wrongAnswers: [{ questionId: 'phy-1-q1' }, { questionId: 'phy-1-q2' }],
      savedQuestions: [],
      skippedQuestions: [{ questionId: 'phy-1-q1' }],
      masteredFormulas: [],
      flashcardProgress: {},
      quizStats: { correctQuestions: [], completedProcessTasks: [], completedMockExams: [] },
    };
    const { merged } = dm.mergeProgress(local, remote);
    assert.deepEqual(merged.wrongAnswers.map((x) => x.questionId), ['phy-1-q2']);
    assert.deepEqual(merged.skippedQuestions.map((x) => x.questionId), []);
  });

  test('unmarkAllChapterQuestionsDone removes chapter from completedChapters', () => {
    const dm = new DataManager();
    dm.curriculum = makeFixtureCurriculum();
    dm.markAllChapterQuestionsDone('physics', 'phy-lec-1');
    assert.ok(dm.progress.completedChapters.includes('phy-lec-1'));
    dm.unmarkAllChapterQuestionsDone('physics', 'phy-lec-1');
    assert.ok(!dm.progress.completedChapters.includes('phy-lec-1'));
    assert.ok(!dm.progress.quizStats.correctQuestions.includes('phy-1-q1'));
  });

  test('_runWithSyncLock serializes concurrent tasks', async () => {
    const dm = new DataManager();
    const order = [];
    const p1 = dm._runWithSyncLock(async () => {
      order.push('start1');
      await new Promise((r) => setTimeout(r, 20));
      order.push('end1');
    });
    const p2 = dm._runWithSyncLock(async () => {
      order.push('start2');
      order.push('end2');
    });
    await Promise.all([p1, p2]);
    assert.deepEqual(order, ['start1', 'end1', 'start2', 'end2']);
  });

  test('parseNumericResponse handles decimals, commas, fractions, and rejects invalid input', () => {
    assert.equal(typeof quizModule.parseNumericResponse, 'function');
    assert.equal(quizModule.parseNumericResponse('3,5'), 3.5);
    assert.equal(quizModule.parseNumericResponse('3/4'), 0.75);
    assert.equal(quizModule.parseNumericResponse('-2e2'), -200);
    assert.ok(Number.isNaN(quizModule.parseNumericResponse('1/0')));
    assert.ok(Number.isNaN(quizModule.parseNumericResponse('abc')));
  });

  test('fisherYatesShuffle preserves all items without mutating input', () => {
    const input = [1, 2, 3, 4, 5];
    const out = fisherYatesShuffle(input);
    assert.deepEqual(input, [1, 2, 3, 4, 5]);
    assert.deepEqual([...out].sort((a, b) => a - b), [1, 2, 3, 4, 5]);
  });
});

describe('Phase B: Keyboard shortcuts & Formula Quick-Ref Drawer helpers', () => {
  test('isEditableTarget detects form controls and contenteditable elements', () => {
    assert.equal(dmModule.isEditableTarget({ tagName: 'INPUT' }), true);
    assert.equal(dmModule.isEditableTarget({ tagName: 'textarea' }), true);
    assert.equal(dmModule.isEditableTarget({ tagName: 'SELECT' }), true);
    assert.equal(dmModule.isEditableTarget({ tagName: 'DIV', isContentEditable: true }), true);
    assert.equal(dmModule.isEditableTarget({ tagName: 'BUTTON' }), false);
    assert.equal(dmModule.isEditableTarget(null), false);
  });

  test('filterQuickRefItems searches STEM formulas and EEN vocabulary across fields', () => {
    const formulas = [
      {
        title: 'Work-Energy Theorem',
        title_vi: 'Định lý Công - Động năng',
        latex: 'W_{net} = \\Delta K',
        explanation: 'Net work equals change in kinetic energy',
        tags: ['mechanics', 'energy'],
      },
      {
        title: 'Eigenvalue Equation',
        latex: 'A\\mathbf{v} = \\lambda\\mathbf{v}',
        explanation: 'Characteristic equation',
        tags: ['linalg'],
      },
    ];
    assert.equal(dmModule.filterQuickRefItems(formulas, '').length, 2);
    assert.equal(dmModule.filterQuickRefItems(formulas, 'động năng', 'vi').length, 1);
    assert.equal(dmModule.filterQuickRefItems(formulas, '\\lambda').length, 1);
    assert.equal(dmModule.filterQuickRefItems(formulas, 'mechanics').length, 1);

    const vocab = [
      {
        term: 'provided that',
        pos: 'conjunction',
        definition: 'on the condition that',
        conditionKeywords: ['if', 'only if'],
      },
    ];
    assert.equal(dmModule.filterQuickRefItems(vocab, 'only if').length, 1);
    assert.equal(dmModule.filterQuickRefItems(vocab, 'nonexistent').length, 0);
  });

  test('MockExamEngine shortcut helpers select option, flag, navigate, and invoke onExamStarted', () => {
    const dm = new DataManager();
    dm.curriculum = makeFixtureCurriculum();
    let examStartedCalled = false;
    const engine = new quizModule.MockExamEngine({
      rootEl: null,
      dataManager: dm,
      onExamStarted: () => {
        examStartedCalled = true;
      },
    });
    engine.renderActiveExam = () => {};
    engine.questions = [
      { subjectId: 'physics', chapterId: 'phy-lec-1', question: { id: 'q1', type: 'mcq', options: ['A', 'B', 'C'], answer: 1 } },
      { subjectId: 'physics', chapterId: 'phy-lec-1', question: { id: 'q2', type: 'mcq', options: ['X', 'Y'], answer: 0 } },
    ];
    engine.phase = 'active';
    engine.currentIndex = 0;

    assert.equal(engine.isExamActive(), true);
    assert.equal(engine.selectMcqOption(2), true);
    assert.equal(engine.answers[0], 2);
    assert.equal(engine.selectMcqOption(5), false);
    assert.equal(engine.toggleFlagCurrent(), true);
    assert.equal(engine.flagged.has(0), true);
    assert.equal(engine.navigateExam(1), true);
    assert.equal(engine.currentIndex, 1);
    assert.equal(engine.navigateExam(1), false);
    assert.equal(examStartedCalled, false);
  });

  test('RandomPracticeEngine.isQuestionActive respects classic list view vs active question', () => {
    const dm = new DataManager();
    dm.curriculum = makeFixtureCurriculum();
    const engine = new quizModule.RandomPracticeEngine({
      controlsEl: null,
      eenBarEl: null,
      stageEl: null,
      progressMetaEl: null,
      dataManager: dm,
    });
    engine.queue = [{ subjectId: 'physics', chapterId: 'phy-lec-1', question: { id: 'q1', type: 'mcq', options: ['A', 'B'], answer: 0 } }];
    engine.currentIndex = 0;
    engine.mode = 'practice';
    engine.practiceStyle = 'classic';
    engine.classicView = 'list';
    assert.equal(engine.isQuestionActive(), false);

    engine.classicView = 'question';
    assert.equal(engine.isQuestionActive(), true);
  });
});

describe('Phase A: Mock Exam History, Chapter Weakness Radar, Auto-Save & Surgical DOM', () => {
  test('recordMockExamAttempt stores history and mergeProgress deduplicates by id', () => {
    const dm = new DataManager();
    dm.curriculum = makeFixtureCurriculum();

    const a1 = dm.recordMockExamAttempt({
      subjectId: 'physics',
      score10: 7.5,
      score100: 75,
      correct: 15,
      total: 20,
      elapsedSeconds: 1800,
    });
    assert.ok(a1 && a1.id);
    assert.equal(dm.isMockExamCompleted('physics'), true);
    assert.equal(dm.getMockExamHistory('physics').length, 1);

    const remote = {
      completedChapters: [],
      wrongAnswers: [],
      savedQuestions: [],
      skippedQuestions: [],
      masteredFormulas: [],
      flashcardProgress: {},
      quizStats: {
        correctQuestions: [],
        completedProcessTasks: [],
        completedMockExams: ['physics'],
        mockExamHistory: [
          a1,
          {
            id: 'mock-remote-2',
            subjectId: 'physics',
            score10: 8.5,
            score100: 85,
            correct: 17,
            total: 20,
            elapsedSeconds: 1500,
            takenAt: new Date(Date.now() + 60_000).toISOString(),
          },
        ],
      },
    };
    const { merged, hasChanges } = dm.mergeProgress(dm.progress, remote);
    assert.equal(hasChanges, true);
    assert.equal(merged.quizStats.mockExamHistory.length, 2);
    assert.equal(merged.quizStats.mockExamHistory[0].id, 'mock-remote-2');
  });

  test('getChapterWeaknessStats ranks chapters with most wrong answers first', () => {
    const dm = new DataManager();
    dm.curriculum = {
      physics: {
        id: 'physics',
        code: 'ECE-PHY101',
        name: 'Physics 1',
        chapters: [
          {
            id: 'phy-lec-1',
            title: 'Lecture 1',
            questions: [
              { id: 'phy-1-q1', type: 'mcq', options: ['a', 'b'], answer: 0 },
              { id: 'phy-1-q2', type: 'mcq', options: ['a', 'b'], answer: 0 },
            ],
          },
          {
            id: 'phy-lec-2',
            title: 'Lecture 2',
            questions: [
              { id: 'phy-2-q1', type: 'mcq', options: ['a', 'b'], answer: 0 },
              { id: 'phy-2-q2', type: 'mcq', options: ['a', 'b'], answer: 0 },
            ],
          },
        ],
        mockExamPool: [],
      },
    };
    dm.progress.quizStats.correctQuestions = ['phy-1-q1', 'phy-1-q2'];
    dm.progress.wrongAnswers = [
      { questionId: 'phy-2-q1', subjectId: 'physics', chapterId: 'phy-lec-2' },
      { questionId: 'phy-2-q2', subjectId: 'physics', chapterId: 'phy-lec-2' },
    ];

    const stats = dm.getChapterWeaknessStats('physics');
    assert.equal(stats[0].chapterId, 'phy-lec-2');
    assert.equal(stats[0].wrong, 2);
    assert.equal(stats[1].chapterId, 'phy-lec-1');
    assert.equal(stats[1].wrong, 0);
  });

  test('MockExamEngine auto-saves draft to sessionStorage, resumes cleanly, and uses surgical DOM updates', () => {
    const dm = new DataManager();
    dm.curriculum = makeFixtureCurriculum();
    let fullRenders = 0;
    const engine = new quizModule.MockExamEngine({
      rootEl: null,
      dataManager: dm,
    });
    engine.renderActiveExam = () => {
      fullRenders += 1;
    };
    engine.questions = [
      { subjectId: 'physics', chapterId: 'phy-lec-1', question: { id: 'q1', type: 'mcq', options: ['A', 'B', 'C'], answer: 1 } },
      { subjectId: 'physics', chapterId: 'phy-lec-1', question: { id: 'q2', type: 'mcq', options: ['X', 'Y'], answer: 0 } },
    ];
    engine.subjectId = 'physics';
    engine.phase = 'active';
    engine.currentIndex = 0;
    engine.secondsLeft = 3210;

    // Selecting option & toggling flag should NOT trigger full renderActiveExam
    assert.equal(engine.selectMcqOption(1), true);
    assert.equal(engine.toggleFlagCurrent(), true);
    assert.equal(fullRenders, 0);

    // Draft should be persisted in sessionStorage
    const draft = engine.loadExamDraft('physics');
    assert.ok(draft);
    assert.equal(draft.answers[0], 1);
    assert.deepEqual(draft.flagged, [0]);
    assert.equal(draft.secondsLeft, 3210);

    // Resuming into a fresh engine restores state
    const engine2 = new quizModule.MockExamEngine({
      rootEl: null,
      dataManager: dm,
    });
    engine2.render = () => {};
    engine2.startExamTimerLoop = () => {};
    assert.equal(engine2.resumeExamFromDraft(draft), true);
    assert.equal(engine2.phase, 'active');
    assert.equal(engine2.answers[0], 1);
    assert.equal(engine2.flagged.has(0), true);
    assert.equal(engine2.secondsLeft, 3210);

    engine2.clearExamDraft();
    assert.equal(engine2.loadExamDraft('physics'), null);
  });

  test('savedVocab toggles, stays backward-compatible, and union-merges in Cloud Sync', () => {
    const dm = new DataManager();
    dm.curriculum = makeFixtureCurriculum();

    assert.equal(dm.isVocabSaved('een-v-1'), false);
    assert.equal(dm.toggleSavedVocab('een-v-1'), true);
    assert.equal(dm.isVocabSaved('een-v-1'), true);
    assert.deepEqual(dm.buildUnifiedCloudPayload().savedVocab, ['een-v-1']);

    // Backward-compatible with legacy remote payload lacking savedVocab
    const legacyRemote = {
      completedChapters: ['phy-lec-1'],
      wrongAnswers: [],
      savedQuestions: [],
      skippedQuestions: [],
      masteredFormulas: [],
      flashcardProgress: {},
      quizStats: { correctQuestions: [], completedProcessTasks: [], completedMockExams: [] },
    };
    const { merged: mergedLegacy } = dm.mergeProgress(dm.progress, legacyRemote);
    assert.deepEqual(mergedLegacy.savedVocab, ['een-v-1']);

    // Union merge across devices
    const remoteWithVocab = { ...legacyRemote, savedVocab: ['een-v-1', 'een-v-61'] };
    const { merged, hasChanges } = dm.mergeProgress(dm.progress, remoteWithVocab);
    assert.equal(hasChanges, true);
    assert.deepEqual(merged.savedVocab, ['een-v-1', 'een-v-61']);

    assert.equal(dm.toggleSavedVocab('een-v-1'), false);
    assert.equal(dm.isVocabSaved('een-v-1'), false);
  });

  test('reportIssue posts expected payload with x-app-pin and handles errors', async () => {
    const dm = new DataManager();
    dm.saveCloudConfig({ backendUrl: 'https://studio-backend.a.run.app/', pin: '9988' });

    const calls = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      calls.push({ url, init });
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    };

    try {
      const res = await dm.reportIssue({
        context: 'English for Engineering · Session 6',
        message: 'Sai đơn vị điện áp',
        pageUrl: 'https://example.com/#een',
      });
      assert.equal(res.ok, true);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].url, 'https://studio-backend.a.run.app/api/report-issue');
      assert.equal(calls[0].init.method, 'POST');
      assert.equal(calls[0].init.headers['x-app-pin'], '9988');
      assert.deepEqual(JSON.parse(calls[0].init.body), {
        app: 'VGU STEM Studio',
        context: 'English for Engineering · Session 6',
        message: 'Sai đơn vị điện áp',
        pageUrl: 'https://example.com/#een',
      });

      await assert.rejects(
        () => dm.reportIssue({ context: 'Test', message: '   ' }),
        /describe the issue|nhập nội dung/i
      );
    } finally {
      globalThis.fetch = origFetch;
      dm.clearCloudConfig();
    }
  });
});
