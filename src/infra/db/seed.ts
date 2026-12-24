import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Pool } from 'mysql2/promise';
import type { LevelConfig } from '../../core/types';

interface SeedFile {
  levels: LevelConfig[];
}

export interface SeedQuizQuestion {
  code: string;
  category: string;
  difficulty: number;
  prompt: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  sortOrder: number;
}

interface QuizSeedFile {
  questions: SeedQuizQuestion[];
}

export function loadSeedLevels(
  baseDir = process.cwd(),
): LevelConfig[] {
  const seedPath = resolve(baseDir, 'db/seed/levels.json');
  const parsed = JSON.parse(readFileSync(seedPath, 'utf8')) as SeedFile;
  if (!Array.isArray(parsed.levels)) {
    throw new Error('关卡种子文件格式错误：缺少 levels 数组');
  }
  return parsed.levels;
}

/** 幂等导入关卡配置到 levels 表。 */
export async function seedLevels(
  pool: Pool,
  baseDir = process.cwd(),
): Promise<number> {
  const levels = loadSeedLevels(baseDir);
  for (let i = 0; i < levels.length; i += 1) {
    const level = levels[i];
    const sortOrder = i + 1;
    const isDaily = 1;
    await pool.query(
      `INSERT INTO levels (slug, title_key, sort_order, is_daily, config_json)
       VALUES (?, ?, ?, ?, ?) AS new
       ON DUPLICATE KEY UPDATE
         title_key = new.title_key,
         sort_order = new.sort_order,
         is_daily = new.is_daily,
         config_json = new.config_json`,
      [level.slug, level.titleKey, sortOrder, isDaily, JSON.stringify(level)],
    );
  }
  return levels.length;
}

export function loadSeedQuiz(baseDir = process.cwd()): SeedQuizQuestion[] {
  const seedPath = resolve(baseDir, 'db/seed/quiz.json');
  const parsed = JSON.parse(readFileSync(seedPath, 'utf8')) as QuizSeedFile;
  if (!Array.isArray(parsed.questions)) {
    throw new Error('题库种子文件格式错误：缺少 questions 数组');
  }
  for (const question of parsed.questions) {
    if (
      typeof question.code !== 'string' ||
      typeof question.prompt !== 'string' ||
      !Array.isArray(question.options) ||
      question.options.length < 2 ||
      !Number.isInteger(question.answerIndex) ||
      question.answerIndex < 0 ||
      question.answerIndex >= question.options.length
    ) {
      throw new Error(`题库题目格式错误: ${String(question.code)}`);
    }
  }
  return parsed.questions;
}

/** 幂等导入答题题库到 quiz_questions 表。 */
export async function seedQuiz(
  pool: Pool,
  baseDir = process.cwd(),
): Promise<number> {
  const questions = loadSeedQuiz(baseDir);
  for (let i = 0; i < questions.length; i += 1) {
    const question = questions[i];
    const sortOrder = question.sortOrder || i + 1;
    await pool.query(
      `INSERT INTO quiz_questions
         (code, category, difficulty, prompt, options_json, answer_index, explanation, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) AS new
       ON DUPLICATE KEY UPDATE
         category = new.category,
         difficulty = new.difficulty,
         prompt = new.prompt,
         options_json = new.options_json,
         answer_index = new.answer_index,
         explanation = new.explanation,
         sort_order = new.sort_order`,
      [
        question.code,
        question.category,
        question.difficulty,
        question.prompt,
        JSON.stringify(question.options),
        question.answerIndex,
        question.explanation,
        sortOrder,
      ],
    );
  }
  return questions.length;
}
