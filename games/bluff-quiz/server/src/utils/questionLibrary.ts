import * as fs from 'fs';
import * as path from 'path';
import { createComponentLogger } from '../../../../../apps/platform/server/logging/logger';
import { MAX_BLUFF_LENGTH } from '../../../core/src/constants';
import { answerKey, formatAnswer, formatNumber, parseWholeNumber } from '../../../core/src/rules';
import type { GameMode, Question } from '../../../core/src/types';

const logger = createComponentLogger('bluff-quiz-question-library');
const MAX_QUESTION_LENGTH = 240;
type QuestionLocale = 'en' | 'de';
type FileReader = (filePath: string, encoding: 'utf8') => string;

const readFromDisk: FileReader = (filePath, encoding) => fs.readFileSync(filePath, encoding);
let fileReader = readFromDisk;
const cache = new Map<string, Question[]>();

function questionsFile(locale: QuestionLocale, mode: GameMode): string {
  const name = mode === 'numbers' ? 'numbers' : 'questions';
  return path.resolve(__dirname, `../../data/${name}.${locale}.csv`);
}

/** Splits one CSV line; fields may be quoted, `""` is an escaped quote. */
function parseFields(line: string): string[] {
  return [...line.matchAll(/(?:^|,)\s*(?:"((?:[^"]|"")*)"|([^,]*))/gu)].map((match) =>
    (match[1]?.replace(/""/gu, '"') ?? match[2] ?? '').trim()
  );
}

/**
 * Columns: question, answer, aliases (separated by `|`). The id is the line
 * number: both locale files hold the same question on the same line. The number
 * mode has its own files, whose answers are whole numbers without separators.
 */
function loadQuestions(locale: QuestionLocale, mode: GameMode): Question[] {
  const file = questionsFile(locale, mode);
  const questions: Question[] = [];
  const lines = fileReader(file, 'utf8')
    .replace(/^\uFEFF/u, '')
    .split(/\r?\n/u);
  for (const [index, line] of lines.entries()) {
    if (index === 0 || !line.trim() || line.startsWith('#')) continue;
    const [text = '', answer = '', aliases = ''] = parseFields(line);
    const number = mode === 'numbers' ? parseWholeNumber(answer) : 0;
    if (
      !text ||
      text.length > MAX_QUESTION_LENGTH ||
      number === null ||
      !answerKey(answer) ||
      answer.length > MAX_BLUFF_LENGTH
    ) {
      logger.warn({ locale, mode, line: index + 1 }, 'invalid question row skipped');
      continue;
    }
    questions.push({
      id: `${mode === 'numbers' ? 'n' : 'q'}-${String(index).padStart(3, '0')}`,
      text,
      answer: mode === 'numbers' ? formatNumber(number, locale) : formatAnswer(answer, locale),
      aliases: aliases
        .split('|')
        .map((alias) => alias.trim())
        .filter(Boolean),
    });
  }
  return questions;
}

/** Throws when the bundled file is missing; `register` calls this at startup to fail early. */
export function getQuestionLibrary(
  locale: QuestionLocale = 'en',
  mode: GameMode = 'words'
): readonly Question[] {
  const key = `${mode}.${locale}`;
  let questions = cache.get(key);
  if (!questions) {
    questions = loadQuestions(locale, mode);
    if (questions.length === 0)
      throw new Error(`No valid questions for locale ${locale} (${mode})`);
    cache.set(key, questions);
  }
  return questions;
}

export function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

/**
 * Random questions the party has not played yet. Once those run out, all
 * questions become available again.
 */
export function pickQuestions(
  count: number,
  locale: QuestionLocale,
  seenQuestionIds: Set<string>,
  mode: GameMode = 'words'
): Question[] {
  const library = getQuestionLibrary(locale, mode);
  const unseen = library.filter((question) => !seenQuestionIds.has(question.id));
  if (unseen.length >= count) return shuffle(unseen).slice(0, count);
  // Only this mode starts over; the other one keeps its history.
  for (const question of library) seenQuestionIds.delete(question.id);
  const seen = library.filter((question) => !unseen.includes(question));
  return [...shuffle(unseen), ...shuffle(seen)].slice(0, count);
}

/** Test-only: replace the file reader (or restore it) and drop the cache. */
export function __setQuestionFileReaderForTests(reader: FileReader = readFromDisk): void {
  fileReader = reader;
  cache.clear();
}
