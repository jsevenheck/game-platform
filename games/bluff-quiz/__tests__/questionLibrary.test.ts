import { MAX_BLUFF_LENGTH, MAX_TOTAL_ROUNDS } from '../core/src/constants';
import { answerKey, parseWholeNumber } from '../core/src/rules';
import {
  __setQuestionFileReaderForTests,
  getQuestionLibrary,
  pickQuestions,
} from '../server/src/utils/questionLibrary';

afterEach(() => __setQuestionFileReaderForTests());

describe('bundled questions', () => {
  it('holds the same questions in both languages', () => {
    const en = getQuestionLibrary('en');
    const de = getQuestionLibrary('de');
    expect(en.length).toBeGreaterThanOrEqual(100);
    expect(de.map((question) => question.id)).toEqual(en.map((question) => question.id));
  });

  it.each(['en', 'de'] as const)('has unique, valid %s rows', (locale) => {
    const questions = getQuestionLibrary(locale);
    expect(new Set(questions.map((question) => question.text)).size).toBe(questions.length);
    expect(questions.length).toBeGreaterThan(MAX_TOTAL_ROUNDS);
    for (const question of questions) {
      expect(question.answer.length).toBeLessThanOrEqual(MAX_BLUFF_LENGTH);
      expect(question.aliases.every((alias) => answerKey(alias).length > 0)).toBe(true);
      // A question that contains its own answer gives it away.
      expect(` ${answerKey(question.text)} `).not.toContain(` ${answerKey(question.answer)} `);
    }
  });
});

describe('loading', () => {
  it('parses quotes, commas and aliases and skips invalid rows', () => {
    __setQuestionFileReaderForTests(
      () =>
        '\uFEFFquestion,answer,aliases\r\n"Say ""hi"", who?","A cat, maybe","Cat|the tomcat"\r\n\r\n# note\r\n"No answer?","",""\r\nPlain?,Dog,\r\n'
    );
    expect(getQuestionLibrary('en')).toEqual([
      { id: 'q-001', text: 'Say "hi", who?', answer: 'Cat, maybe', aliases: ['Cat', 'the tomcat'] },
      { id: 'q-005', text: 'Plain?', answer: 'Dog', aliases: [] },
    ]);
  });

  it('fails loudly instead of starting without questions', () => {
    __setQuestionFileReaderForTests(() => 'question,answer,aliases\n');
    expect(() => getQuestionLibrary('de')).toThrow('No valid questions for locale de');
  });
});

describe('pickQuestions', () => {
  it('avoids questions the party has seen until they run out', () => {
    const all = getQuestionLibrary('en');
    const fresh = all.slice(0, 3).map((question) => question.id);
    const seen = new Set(all.slice(3).map((question) => question.id));
    expect(
      pickQuestions(3, 'en', seen)
        .map((question) => question.id)
        .sort()
    ).toEqual(fresh);

    const deck = pickQuestions(5, 'en', seen).map((question) => question.id);
    expect(new Set(deck).size).toBe(5);
    expect(deck).toEqual(expect.arrayContaining(fresh));
    expect(seen.size).toBe(0);
  });
});

describe('bundled number questions', () => {
  it('holds the same questions and numbers in both languages', () => {
    const en = getQuestionLibrary('en', 'numbers');
    const de = getQuestionLibrary('de', 'numbers');
    expect(en.length).toBeGreaterThanOrEqual(60);
    expect(de.map(({ id, answer }) => [id, parseWholeNumber(answer)])).toEqual(
      en.map(({ id, answer }) => [id, parseWholeNumber(answer)])
    );
    for (const { text, answer } of [...en, ...de]) {
      expect(` ${answerKey(text)} `).not.toContain(` ${answerKey(answer)} `);
    }
    expect(new Set(de.map(({ text }) => text)).size).toBe(de.length);
  });

  it('starts over in one mode without forgetting the other', () => {
    const seen = new Set(getQuestionLibrary('en', 'numbers').map(({ id }) => id));
    seen.add('q-001');
    expect(pickQuestions(3, 'en', seen, 'numbers')).toHaveLength(3);
    expect([...seen]).toEqual(['q-001']);
  });
});
