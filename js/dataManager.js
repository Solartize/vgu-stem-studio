/**
 * js/dataManager.js
 * ---------------------------------------------------------------------------
 * Handles curriculum loading from ./data/*.json, NotebookLM JSON import/merge,
 * backup export, and localStorage persistence for both curriculum and student
 * progress (reviewed chapters, mastered questions, and wrong-answer bank).
 */

const STORAGE_KEYS = {
  CURRICULUM: 'vgu_stem_studio_curriculum_v1',
  PROGRESS: 'vgu_stem_studio_progress_v1',
};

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
    this.progress = this.loadProgress();
  }

  /**
   * Load default JSON files and overlay any saved custom curriculum from localStorage.
   */
  async init() {
    const entries = Object.entries(SUBJECT_FILES);
    const results = await Promise.all(
      entries.map(async ([key, url]) => {
        const response = await fetch(url, { cache: 'no-cache' });
        if (!response.ok) {
          throw new Error(`Failed to fetch ${url} (HTTP ${response.status})`);
        }
        const json = await response.json();
        return [key, json];
      })
    );

    for (const [key, data] of results) {
      this.defaults[key] = structuredClone(data);
    }

    const saved = this.loadSavedCurriculum();
    if (saved) {
      // Ensure every subject key exists even if a partial save occurred
      this.curriculum = {};
      for (const key of ALL_SUBJECT_KEYS) {
        this.curriculum[key] = saved[key] || structuredClone(this.defaults[key]);
      }
    } else {
      this.curriculum = structuredClone(this.defaults);
    }

    return this.curriculum;
  }

  loadSavedCurriculum() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CURRICULUM);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      console.warn('Could not parse saved curriculum in localStorage:', err);
      return null;
    }
  }

  saveCurriculum() {
    localStorage.setItem(STORAGE_KEYS.CURRICULUM, JSON.stringify(this.curriculum));
  }

  loadProgress() {
    const fallback = {
      reviewedChapters: [],
      correctQuestions: [],
      wrongQuestions: [], // Array of { subjectId, chapterId, questionId }
      vocabStatus: {}, // Map of { [vocabId]: 'mastered' | 'review' }
      completedProcessTasks: [],
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PROGRESS);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        reviewedChapters: Array.isArray(parsed.reviewedChapters) ? parsed.reviewedChapters : [],
        correctQuestions: Array.isArray(parsed.correctQuestions) ? parsed.correctQuestions : [],
        wrongQuestions: Array.isArray(parsed.wrongQuestions) ? parsed.wrongQuestions : [],
        vocabStatus: parsed.vocabStatus && typeof parsed.vocabStatus === 'object' ? parsed.vocabStatus : {},
        completedProcessTasks: Array.isArray(parsed.completedProcessTasks)
          ? parsed.completedProcessTasks
          : [],
      };
    } catch {
      return fallback;
    }
  }

  saveProgress() {
    localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(this.progress));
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

  /* ==================== VOCABULARY & PROCESS TASK PROGRESS ==================== */

  getVocabStatus(vocabId) {
    return this.progress.vocabStatus[vocabId] || 'unmarked';
  }

  setVocabStatus(vocabId, status) {
    if (status === 'unmarked') {
      delete this.progress.vocabStatus[vocabId];
    } else {
      this.progress.vocabStatus[vocabId] = status;
    }
    this.saveProgress();
  }

  markProcessTaskCompleted(taskId) {
    if (!this.progress.completedProcessTasks.includes(taskId)) {
      this.progress.completedProcessTasks.push(taskId);
      this.saveProgress();
    }
  }

  isProcessTaskCompleted(taskId) {
    return this.progress.completedProcessTasks.includes(taskId);
  }

  /* ==================== PROGRESS TRACKING ==================== */

  isChapterReviewed(chapterId) {
    return this.progress.reviewedChapters.includes(chapterId);
  }

  toggleChapterReviewed(chapterId) {
    const idx = this.progress.reviewedChapters.indexOf(chapterId);
    if (idx >= 0) {
      this.progress.reviewedChapters.splice(idx, 1);
    } else {
      this.progress.reviewedChapters.push(chapterId);
    }
    this.saveProgress();
    return this.isChapterReviewed(chapterId);
  }

  recordQuestionResult(subjectId, chapterId, questionId, isCorrect) {
    if (isCorrect) {
      if (!this.progress.correctQuestions.includes(questionId)) {
        this.progress.correctQuestions.push(questionId);
      }
      // Remove from wrong list once mastered
      this.progress.wrongQuestions = this.progress.wrongQuestions.filter(
        (item) => item.questionId !== questionId
      );
    } else {
      const exists = this.progress.wrongQuestions.some(
        (item) => item.questionId === questionId
      );
      if (!exists) {
        this.progress.wrongQuestions.push({ subjectId, chapterId, questionId });
      }
    }
    this.saveProgress();
  }

  getWrongQuestionEntries(subjectFilter = null) {
    const valid = [];
    for (const entry of this.progress.wrongQuestions) {
      if (subjectFilter && entry.subjectId !== subjectFilter) continue;
      const chapter = this.getChapter(entry.subjectId, entry.chapterId);
      if (!chapter) continue;
      const question = this.getChapterQuestions(chapter).find((q) => q.id === entry.questionId);
      if (question) {
        valid.push({
          ...entry,
          subjectName: this.curriculum[entry.subjectId]?.name || entry.subjectId,
          chapterTitle: chapter.title,
          question,
        });
      }
    }
    return valid;
  }

  getSubjectMasteryPercent(subjectId) {
    const subject = this.getSubject(subjectId);
    if (!subject || !subject.chapters.length) return 0;

    let totalItems = 0;
    let completedItems = 0;

    for (const ch of subject.chapters) {
      totalItems += 1; // Chapter / session review
      if (this.isChapterReviewed(ch.id)) completedItems += 1;

      const qs = this.getChapterQuestions(ch);
      totalItems += qs.length;
      for (const q of qs) {
        if (this.progress.correctQuestions.includes(q.id)) {
          completedItems += 1;
        }
      }

      // English for Engineering vocabulary & process tasks
      const vocabs = ch.vocabulary || [];
      totalItems += vocabs.length;
      for (const v of vocabs) {
        if (this.progress.vocabStatus[v.id] === 'mastered') {
          completedItems += 1;
        }
      }

      const tasks = ch.processTasks || [];
      totalItems += tasks.length;
      for (const t of tasks) {
        if (this.progress.completedProcessTasks.includes(t.id)) {
          completedItems += 1;
        }
      }
    }

    return totalItems === 0 ? 0 : Math.round((completedItems / totalItems) * 100);
  }

  getChapterQuestionStats(chapter) {
    const qs = this.getChapterQuestions(chapter);
    const total = qs.length;
    const solved = qs.filter((q) =>
      this.progress.correctQuestions.includes(q.id)
    ).length;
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
      if (existing) {
        if (rawChapter.title) existing.title = rawChapter.title;
        if (rawChapter.summary) existing.summary = rawChapter.summary;

        // Append unique formulas by title
        if (normalizedFormulas.length) {
          existing.formulas = existing.formulas || [];
          for (const f of normalizedFormulas) {
            if (!existing.formulas.some((ef) => ef.title === f.title)) {
              existing.formulas.push(f);
            }
          }
        }

        // Append unique vocabulary by term
        if (normalizedVocab.length) {
          existing.vocabulary = existing.vocabulary || [];
          for (const v of normalizedVocab) {
            if (!existing.vocabulary.some((ev) => ev.term === v.term)) {
              existing.vocabulary.push(v);
            }
          }
        }

        // Append unique process tasks by title
        if (normalizedTasks.length) {
          existing.processTasks = existing.processTasks || [];
          for (const t of normalizedTasks) {
            if (!existing.processTasks.some((et) => et.title === t.title)) {
              existing.processTasks.push(t);
            }
          }
        }

        // Append unique questions/mcqs by id
        const qKey = isEen ? 'mcqs' : 'questions';
        existing[qKey] = existing[qKey] || [];
        for (const q of normalizedQuestions) {
          if (!existing[qKey].some((eq) => eq.id === q.id)) {
            existing[qKey].push(q);
            questionsAdded += 1;
          }
        }
        chaptersUpdated += 1;
      } else {
        const newEntry = {
          id: chapterId,
          title: rawChapter.title || chapterId,
          summary: rawChapter.summary || 'Imported session/chapter notes and practice problems.',
        };
        if (isEen) {
          newEntry.vocabulary = normalizedVocab;
          newEntry.mcqs = normalizedQuestions;
          newEntry.processTasks = normalizedTasks;
        } else {
          newEntry.formulas = normalizedFormulas;
          newEntry.questions = normalizedQuestions;
        }
        subject.chapters.push(newEntry);
        chaptersAdded += 1;
        questionsAdded += normalizedQuestions.length;
      }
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

    this.saveCurriculum();
    return { chaptersAdded, chaptersUpdated, questionsAdded };
  }

  exportBackup() {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'VGU STEM Studio',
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
    localStorage.removeItem(STORAGE_KEYS.CURRICULUM);
    this.curriculum = structuredClone(this.defaults);
    return this.curriculum;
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
