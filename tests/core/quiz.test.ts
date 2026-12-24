import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  QuizRound,
  pickGateQuestion,
  prepareQuizQuestions,
  shuffleWithRng,
  type QuizQuestion,
} from '../../src/core/quiz';

interface SeedQuizQuestion {
  code: string;
  category: string;
  difficulty: number;
  prompt: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  sortOrder: number;
}

const fixture: QuizQuestion[] = [
  {
    id: 1,
    code: 'db-1',
    category: 'database',
    difficulty: 1,
    prompt: '数据库题',
    options: ['A', 'B', 'C', 'D'],
    answerIndex: 2,
    explanation: '解析 1',
  },
  {
    id: 2,
    code: 'db-2',
    category: 'database',
    difficulty: 2,
    prompt: '数据库题 2',
    options: ['甲', '乙', '丙', '丁'],
    answerIndex: 0,
    explanation: '解析 2',
  },
  {
    id: 3,
    code: 'code-1',
    category: 'code',
    difficulty: 1,
    prompt: '编程题',
    options: ['1', '2', '3', '4'],
    answerIndex: 3,
    explanation: '解析 3',
  },
  {
    id: 4,
    code: 'game-1',
    category: 'game',
    difficulty: 1,
    prompt: '游戏题',
    options: ['是', '否', '不确定', '跳过'],
    answerIndex: 1,
    explanation: '解析 4',
  },
];

function sequenceRng(): () => number {
  const values = [0.12, 0.87, 0.42, 0.66, 0.25, 0.91, 0.33, 0.58];
  let index = 0;
  return () => {
    const value = values[index % values.length];
    index += 1;
    return value;
  };
}

describe('答题模式领域逻辑', () => {
  it('shuffleWithRng 返回新数组且不丢失元素', () => {
    const source = [1, 2, 3, 4, 5];
    const shuffled = shuffleWithRng(source, sequenceRng());
    expect(shuffled).not.toBe(source);
    expect([...shuffled].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
  });

  it('关卡知识锁按序号稳定选出一道题，连续尝试可换题', () => {
    const fixtureWithIds = fixture.map((question) => ({ ...question, id: question.id }));
    const first = pickGateQuestion(fixtureWithIds, 1);
    const again = pickGateQuestion(fixtureWithIds, 1);
    expect(first).not.toBeNull();
    expect(again?.code).toBe(first?.code);
    expect(fixtureWithIds).toContainEqual(first);
    // 1 -> index 7 % 4 = 3 (game-1)
    expect(first?.code).toBe(fixtureWithIds[3].code);
    const retrySeed = pickGateQuestion(fixtureWithIds, 1 + 5);
    expect(retrySeed?.code).not.toBe(first?.code);
    expect(pickGateQuestion([], 1)).toBeNull();
  });

  it('按分类抽题并限制数量，同时打乱选项且保持正确答案文本一致', () => {
    const picked = prepareQuizQuestions(fixture, 'database', 2, sequenceRng());
    expect(picked).toHaveLength(2);
    expect(picked.every((question) => question.category === 'database')).toBe(
      true,
    );
    for (const question of picked) {
      const original = fixture.find((item) => item.code === question.code);
      expect(original).toBeDefined();
      expect([...question.options].sort()).toEqual(
        [...(original?.options ?? [])].sort(),
      );
      expect(question.options[question.answerIndex]).toBe(
        original?.options[original?.answerIndex ?? 0],
      );
    }
  });

  it('混合模式不限分类，数量超过题库时返回全部题目', () => {
    const all = prepareQuizQuestions(fixture, 'mixed', 99, sequenceRng());
    expect(all).toHaveLength(fixture.length);
    expect(new Set(all.map((question) => question.code)).size).toBe(
      fixture.length,
    );
    expect(prepareQuizQuestions(fixture, 'mixed', 0)).toEqual([]);
  });

  it('答对累计连击与时间奖励，答错重置连击', () => {
    const round = new QuizRound(fixture.slice(0, 2), {
      questionTimeMs: 20_000,
      baseScore: 100,
      timeBonusMax: 50,
      streakBonus: 20,
    });
    const first = round.answer(fixture[0].answerIndex);
    expect(first).toMatchObject({
      correct: true,
      timedOut: false,
      gained: 150,
      selectedIndex: fixture[0].answerIndex,
      correctIndex: fixture[0].answerIndex,
    });
    expect(round.score).toBe(150);
    expect(round.maxStreak).toBe(1);
    expect(round.status).toBe('revealed');
    expect(round.history).toEqual([
      { correct: true, timedOut: false, selectedIndex: fixture[0].answerIndex },
    ]);
    // 同一题不能重复提交
    expect(round.answer(fixture[0].answerIndex)).toBeNull();

    expect(round.next()).toBe(true);
    round.tick(5_000);
    expect(round.timeRemainingMs).toBe(15_000);
    const second = round.answer(fixture[1].answerIndex);
    // 剩余 75% 时间：时奖 38，连击 +20，基础 100
    expect(second?.gained).toBe(100 + 20 + 38);
    expect(round.score).toBe(150 + 158);
    expect(round.maxStreak).toBe(2);
    expect(round.next()).toBe(false);
    expect(round.status).toBe('finished');
    expect(round.summary()).toEqual({
      total: 2,
      correct: 2,
      score: 308,
      maxStreak: 2,
      accuracy: 1,
    });

    const wrongRound = new QuizRound(fixture, { questionTimeMs: 10_000 });
    const wrongIndex = fixture[0].answerIndex === 0 ? 1 : 0;
    const wrong = wrongRound.answer(wrongIndex);
    expect(wrong).toMatchObject({ correct: false, gained: 0, timedOut: false });
    expect(wrongRound.streak).toBe(0);
    expect(wrongRound.correctCount).toBe(0);
  });

  it('超时自动揭晓答案、清零连击并允许进入下一题', () => {
    const round = new QuizRound(fixture, { questionTimeMs: 5_000 });
    expect(round.answer(fixture[0].answerIndex)?.correct).toBe(true);
    round.next();
    expect(round.tick(1_000)).toBe(false);
    expect(round.tick(10_000)).toBe(true);
    expect(round.status).toBe('revealed');
    expect(round.timedOut).toBe(true);
    expect(round.selectedIndex).toBeNull();
    expect(round.streak).toBe(0);
    expect(round.history[round.history.length - 1]).toEqual({
      correct: false,
      timedOut: true,
      selectedIndex: null,
    });
    expect(round.answer(fixture[1].answerIndex)).toBeNull();
    expect(round.next()).toBe(true);
    expect(round.currentQuestion.code).toBe(fixture[2].code);
    expect(round.timeRemainingMs).toBe(5_000);
  });

  it('拒绝非法选项、空题库与非答题状态调用', () => {
    expect(() => new QuizRound([])).toThrow();
    const round = new QuizRound(fixture);
    expect(round.answer(-1)).toBeNull();
    expect(round.answer(4)).toBeNull();
    expect(round.answer(1.5)).toBeNull();
    expect(round.next()).toBe(false);
    round.timeout();
    expect(round.timedOut).toBe(true);
    expect(round.next()).toBe(true);
    expect(round.status).toBe('answering');
    // answering 状态调用 next 无效
    expect(round.next()).toBe(false);
  });

  it('内置题库种子完整且每个分类至少 6 题', () => {
    const seedPath = resolve(process.cwd(), 'db/seed/quiz.json');
    const parsed = JSON.parse(readFileSync(seedPath, 'utf8')) as {
      questions: SeedQuizQuestion[];
    };
    expect(parsed.questions.length).toBeGreaterThanOrEqual(24);
    const codes = new Set<string>();
    const prompts = new Set<string>();
    const categories = new Map<string, number>();
    for (const question of parsed.questions) {
      expect(codes.has(question.code)).toBe(false);
      expect(prompts.has(question.prompt)).toBe(false);
      codes.add(question.code);
      prompts.add(question.prompt);
      categories.set(
        question.category,
        (categories.get(question.category) ?? 0) + 1,
      );
      expect(question.options.length).toBe(4);
      expect(new Set(question.options).size).toBe(4);
      expect(
        question.answerIndex >= 0 &&
          question.answerIndex < question.options.length,
      ).toBe(true);
      expect(question.explanation.trim().length).toBeGreaterThan(0);
      expect(question.difficulty).toBeGreaterThanOrEqual(1);
      expect(question.difficulty).toBeLessThanOrEqual(3);
    }
    for (const category of ['computer', 'database', 'code', 'game']) {
      expect(categories.get(category) ?? 0).toBeGreaterThanOrEqual(6);
    }
  });

  it('12 个关卡都能确定性地分配到一个出口知识锁题目并覆盖多个分类', () => {
    const quizSeed = JSON.parse(
      readFileSync(resolve(process.cwd(), 'db/seed/quiz.json'), 'utf8'),
    ) as { questions: SeedQuizQuestion[] };
    const levelSeed = JSON.parse(
      readFileSync(resolve(process.cwd(), 'db/seed/levels.json'), 'utf8'),
    ) as { levels: Array<{ slug: string }> };
    const questions: QuizQuestion[] = quizSeed.questions.map(
      (question, index) => ({
        id: index + 1,
        code: question.code,
        category: question.category,
        difficulty: question.difficulty,
        prompt: question.prompt,
        options: question.options,
        answerIndex: question.answerIndex,
        explanation: question.explanation,
      }),
    );
    expect(levelSeed.levels).toHaveLength(12);
    const picked = levelSeed.levels.map((_, index) => {
      const question = pickGateQuestion(questions, index + 1);
      expect(question).not.toBeNull();
      return question as QuizQuestion;
    });
    expect(new Set(picked.map((question) => question.code)).size).toBe(12);
    expect(
      new Set(picked.map((question) => question.category)).size,
    ).toBeGreaterThanOrEqual(4);
  });
});
