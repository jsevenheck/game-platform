import * as fs from 'fs';
import * as path from 'path';
import { createComponentLogger } from '../../../../../apps/platform/server/logging/logger';
import { MAX_BLUFF_LENGTH } from '../../../core/src/constants';
import { answerKey, formatAnswer } from '../../../core/src/rules';
import type { Question } from '../../../core/src/types';

const logger = createComponentLogger('bluff-quiz-question-library');
const MAX_QUESTION_LENGTH = 240;
type QuestionLocale = 'en' | 'de';
type FileReader = (filePath: string, encoding: 'utf8') => string;

const readFromDisk: FileReader = (filePath, encoding) => fs.readFileSync(filePath, encoding);
let fileReader = readFromDisk;
const cache = new Map<QuestionLocale, Question[]>();

function questionsFile(locale: QuestionLocale): string {
  return path.resolve(__dirname, `../../data/questions.${locale}.csv`);
}

/** Splits one CSV line; fields may be quoted, `""` is an escaped quote. */
function parseFields(line: string): string[] {
  return [...line.matchAll(/(?:^|,)\s*(?:"((?:[^"]|"")*)"|([^,]*))/gu)].map((match) =>
    (match[1]?.replace(/""/gu, '"') ?? match[2] ?? '').trim()
  );
}

/**
 * Columns: question, answer, aliases (separated by `|`). The id is the line
 * number: both locale files hold the same question on the same line.
 */
function loadQuestions(locale: QuestionLocale): Question[] {
  const file = questionsFile(locale);
  const questions: Question[] = [];
  const lines = fileReader(file, 'utf8')
    .replace(/^\uFEFF/u, '')
    .split(/\r?\n/u);
  for (const [index, line] of lines.entries()) {
    if (index === 0 || !line.trim() || line.startsWith('#')) continue;
    const [text = '', answer = '', aliases = ''] = parseFields(line);
    if (
      !text ||
      text.length > MAX_QUESTION_LENGTH ||
      !answerKey(answer) ||
      answer.length > MAX_BLUFF_LENGTH
    ) {
      logger.warn({ locale, line: index + 1 }, 'invalid question row skipped');
      continue;
    }
    questions.push({
      id: `q-${String(index).padStart(3, '0')}`,
      text,
      answer: formatAnswer(answer, locale),
      aliases: aliases
        .split('|')
        .map((alias) => alias.trim())
        .filter(Boolean),
    });
  }
  return questions;
}

/** Throws when the bundled file is missing; `register` calls this at startup to fail early. */
export function getQuestionLibrary(locale: QuestionLocale = 'en'): readonly Question[] {
  let questions = cache.get(locale);
  if (!questions) {
    questions = loadQuestions(locale);
    if (questions.length === 0) throw new Error(`No valid questions for locale ${locale}`);
    cache.set(locale, questions);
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
  seenQuestionIds: Set<string>
): Question[] {
  const library = getQuestionLibrary(locale);
  const unseen = library.filter((question) => !seenQuestionIds.has(question.id));
  if (unseen.length >= count) return shuffle(unseen).slice(0, count);
  seenQuestionIds.clear();
  const seen = library.filter((question) => !unseen.includes(question));
  return [...shuffle(unseen), ...shuffle(seen)].slice(0, count);
}

/** Test-only: replace the file reader (or restore it) and drop the cache. */
export function __setQuestionFileReaderForTests(reader: FileReader = readFromDisk): void {
  fileReader = reader;
  cache.clear();
}
