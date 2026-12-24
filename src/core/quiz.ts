export const QUIZ_CATEGORIES = ['computer', 'database', 'code', 'game'] as const;
export type QuizCategory = (typeof QUIZ_CATEGORIES)[number];
export type QuizCategoryFilter = QuizCategory | 'mixed';

export interface QuizQuestion {
  id: number;
  code: string;
  category: string;
  difficulty: number;
  prompt: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface QuizRoundConfig {
  questionTimeMs?: number;
  baseScore?: number;
  timeBonusMax?: number;
  streakBonus?: number;
}

export type QuizRoundStatus = 'answering' | 'revealed' | 'finished';

export interface QuizAnswerResult {
  correct: boolean;
  timedOut: boolean;
  gained: number;
  correctIndex: number;
  selectedIndex: number | null;
}

export interface QuizSummary {
  total: number;
  correct: number;
  score: number;
  maxStreak: number;
  accuracy: number;
}

export interface QuizHistoryEntry {
  correct: boolean;
  timedOut: boolean;
  selectedIndex: number | null;
}

export function shuffleWithRng<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.max(0, Math.floor(rng() * (i + 1))));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function shuffleOptions(question: QuizQuestion, rng: () => number): QuizQuestion {
  const order = shuffleWithRng(
    question.options.map((_, index) => index),
    rng,
  );
  const correctValue = question.options[question.answerIndex];
  const options = order.map((index) => question.options[index]);
  const answerIndex = correctValue === undefined ? question.answerIndex : options.indexOf(correctValue);
  return {
    ...question,
    options,
    answerIndex: answerIndex >= 0 ? answerIndex : question.answerIndex,
  };
}

/** 按关卡序号确定性地挑选一道出口知识锁题目，便于同一关稳定复用。 */
export function pickGateQuestion<T extends QuizQuestion>(
  questions: readonly T[],
  seed: number,
): T | null {
  if (questions.length === 0) return null;
  const safeSeed = Math.abs(Math.floor(seed));
  return questions[(safeSeed * 7) % questions.length] ?? null;
}

/** 按分类抽题、打乱题序与选项；rng 可注入以便测试复现。 */
export function prepareQuizQuestions(
  questions: readonly QuizQuestion[],
  category: QuizCategoryFilter,
  count: number,
  rng: () => number = Math.random,
): QuizQuestion[] {
  const wanted = Math.max(0, Math.floor(count));
  if (wanted === 0) return [];
  const pool =
    category === 'mixed'
      ? [...questions]
      : questions.filter((question) => question.category === category);
  return shuffleWithRng(pool, rng)
    .slice(0, wanted)
    .map((question) => shuffleOptions(question, rng));
}

/** 一轮答题的纯逻辑状态机：计时、判分、连击与结果汇总。 */
export class QuizRound {
  readonly questions: QuizQuestion[];
  readonly questionTimeMs: number;
  readonly baseScore: number;
  readonly timeBonusMax: number;
  readonly streakBonus: number;

  index = 0;
  status: QuizRoundStatus = 'answering';
  selectedIndex: number | null = null;
  timedOut = false;
  score = 0;
  streak = 0;
  maxStreak = 0;
  correctCount = 0;
  lastGained = 0;
  readonly history: QuizHistoryEntry[] = [];

  private remainingMs: number;

  constructor(questions: readonly QuizQuestion[], config: QuizRoundConfig = {}) {
    if (questions.length === 0) {
      throw new Error('至少需要一道题才能开始答题');
    }
    this.questions = questions.map((question) => ({
      ...question,
      options: [...question.options],
    }));
    this.questionTimeMs = Math.max(1000, config.questionTimeMs ?? 20_000);
    this.baseScore = Math.max(0, config.baseScore ?? 100);
    this.timeBonusMax = Math.max(0, config.timeBonusMax ?? 50);
    this.streakBonus = Math.max(0, config.streakBonus ?? 20);
    this.remainingMs = this.questionTimeMs;
  }

  get total(): number {
    return this.questions.length;
  }

  get currentQuestion(): QuizQuestion {
    return this.questions[this.index];
  }

  get timeRemainingMs(): number {
    if (this.status === 'finished') return 0;
    return Math.max(0, this.remainingMs);
  }

  get isFinished(): boolean {
    return this.status === 'finished';
  }

  /** 推进倒计时；倒计时归零时自动判为超时并揭晓答案。 */
  tick(deltaMs: number): boolean {
    if (this.status !== 'answering' || deltaMs <= 0) return false;
    this.remainingMs = Math.max(0, this.remainingMs - deltaMs);
    if (this.remainingMs <= 0) {
      this.timeout();
      return true;
    }
    return false;
  }

  timeout(): void {
    if (this.status !== 'answering') return;
    this.selectedIndex = null;
    this.timedOut = true;
    this.status = 'revealed';
    this.streak = 0;
    this.lastGained = 0;
    this.history.push({ correct: false, timedOut: true, selectedIndex: null });
  }

  answer(optionIndex: number): QuizAnswerResult | null {
    if (this.status !== 'answering') return null;
    const question = this.currentQuestion;
    if (
      !Number.isInteger(optionIndex) ||
      optionIndex < 0 ||
      optionIndex >= question.options.length
    ) {
      return null;
    }
    const correct = optionIndex === question.answerIndex;
    this.selectedIndex = optionIndex;
    this.timedOut = false;
    this.status = 'revealed';
    this.history.push({ correct, timedOut: false, selectedIndex: optionIndex });
    if (!correct) {
      this.streak = 0;
      this.lastGained = 0;
      return {
        correct: false,
        timedOut: false,
        gained: 0,
        correctIndex: question.answerIndex,
        selectedIndex: optionIndex,
      };
    }
    this.streak += 1;
    this.maxStreak = Math.max(this.maxStreak, this.streak);
    this.correctCount += 1;
    const streakGain = Math.min(this.streak - 1, 5) * this.streakBonus;
    const timeRatio = Math.max(0, Math.min(1, this.remainingMs / this.questionTimeMs));
    const timeGain = Math.round(timeRatio * this.timeBonusMax);
    const gained = this.baseScore + streakGain + timeGain;
    this.score += gained;
    this.lastGained = gained;
    return {
      correct: true,
      timedOut: false,
      gained,
      correctIndex: question.answerIndex,
      selectedIndex: optionIndex,
    };
  }

  /** 进入下一题；已是最后一题时进入 finished 并返回 false。 */
  next(): boolean {
    if (this.status !== 'revealed') return false;
    if (this.index >= this.questions.length - 1) {
      this.status = 'finished';
      return false;
    }
    this.index += 1;
    this.status = 'answering';
    this.selectedIndex = null;
    this.timedOut = false;
    this.remainingMs = this.questionTimeMs;
    return true;
  }

  summary(): QuizSummary {
    return {
      total: this.total,
      correct: this.correctCount,
      score: this.score,
      maxStreak: this.maxStreak,
      accuracy: this.total > 0 ? this.correctCount / this.total : 0,
    };
  }
}
