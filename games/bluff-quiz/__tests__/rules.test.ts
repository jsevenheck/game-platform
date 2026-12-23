import {
  answerKey,
  buildOptions,
  formatAnswer,
  isRealAnswer,
  normalizeBluff,
  scoreRound,
} from '../core/src/rules';
import type { Question } from '../core/src/types';

const question: Question = {
  id: 'q-001',
  text: 'Was sagt man?',
  answer: 'Käselaib',
  aliases: ['Käse'],
};

describe('answer comparison', () => {
  it.each([
    ['  käselaib. ', 'Käselaib'],
    ['Ein Käselaib!', 'Käselaib'],
    ['Kaeselaib', 'Käselaib'],
    ['the "Eiffel Tower"', 'Eiffel tower'],
    ['T-Shirt', 't shirt'],
    ['1.000 Euro', '1000 euro'],
    ['Pokémon', 'pokemon'],
  ])('treats %j and %j as the same answer', (a, b) => {
    expect(answerKey(a)).toBe(answerKey(b));
  });

  it('keeps different answers and decimals apart', () => {
    expect(answerKey('Hund')).not.toBe(answerKey('Hunde'));
    expect(answerKey('1,5')).not.toBe(answerKey('15'));
  });

  it('recognises the real answer and its aliases', () => {
    expect(isRealAnswer(question, 'der käse')).toBe(true);
    expect(isRealAnswer(question, 'Käsekuchen')).toBe(false);
  });
});

describe('bluff normalisation', () => {
  it('gives bluffs the same shape as real answers', () => {
    expect(formatAnswer(' „ein alter   schuh“. ', 'de')).toBe('Alter schuh');
    expect(formatAnswer('a shoe!', 'en')).toBe('Shoe');
  });

  it('strips only the articles of the match language', () => {
    expect(formatAnswer('Die laughing', 'en')).toBe('Die laughing');
  });

  it.each([undefined, null, 42, {}, '', '   ', '...', '\u200B', 'x'.repeat(61)])(
    'rejects %j',
    (value) => {
      expect(normalizeBluff(value, 'en')).toBeNull();
    }
  );

  it('removes control characters and bidi overrides', () => {
    expect(normalizeBluff('A\u202Eb\u0007c', 'de')).toBe('A b c');
  });
});

describe('scoring', () => {
  it('merges equal bluffs and pays every author, voters and players who knew it', () => {
    const options = buildOptions(question, [
      ['anna', 'Ein Schuh'],
      ['ben', 'schuh'],
      ['clara', 'Teppich'],
    ]).map((option, index) => ({ ...option, id: `1-${index}` }));
    expect(options.map((option) => option.authorIds)).toEqual([[], ['anna', 'ben'], ['clara']]);

    const result = scoreRound(
      options,
      new Map([
        ['anna', '1-0'],
        ['clara', '1-1'],
        ['emil', '1-1'],
        ['ben', '1-2'],
      ]),
      ['david']
    );
    expect(result.pointsGained).toEqual({ david: 3, anna: 2 + 2, ben: 2, clara: 1 });
    expect(result.options.map((option) => option.id)).toEqual(['1-0', '1-1', '1-2']);
  });
});
