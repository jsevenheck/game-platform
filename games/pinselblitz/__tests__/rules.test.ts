import { applyBoardOp, emptyBoard, readBoardOp } from '../core/src/board';
import {
  MAX_BOARD_POINTS,
  MAX_COORDINATE,
  MAX_OP_POINTS,
  MAX_STROKES,
} from '../core/src/constants';
import {
  isOneTypoAway,
  judgeGuess,
  maskWord,
  pickHintPositions,
  pointsForDrawer,
  pointsForGuess,
  readGuess,
} from '../core/src/rules';

describe('guesses', () => {
  const word = { id: 'w-1', text: 'Käsebrot', aliases: ['Brot mit Käse'] };

  it.each(['käsebrot', 'KAESEBROT', ' Käse-Brot ', 'das Käsebrot', 'brot mit käse'])(
    'accepts "%s"',
    (guess) => expect(judgeGuess(word, guess)).toBe('correct')
  );
  it.each(['Käsebrt', 'Käsebrott', 'Käsebort', 'ein leckeres Käsebrot'])(
    'calls "%s" close',
    (guess) => expect(judgeGuess(word, guess)).toBe('close')
  );
  it.each(['Käse', 'Brot', 'Wurstbrot', '!!!'])('calls "%s" wrong', (guess) =>
    expect(judgeGuess(word, guess)).toBe('wrong')
  );

  it('does not call another short word close', () => {
    expect(judgeGuess({ id: 'w-2', text: 'Hut', aliases: [] }, 'Hund')).toBe('wrong');
    expect(judgeGuess({ id: 'w-2', text: 'Hut', aliases: [] }, 'gut')).toBe('wrong');
  });

  it('does not find short words inside unrelated ones', () => {
    const egg = { id: 'w-3', text: 'Spiegelei', aliases: ['Ei'] };
    for (const guess of ['Schwein', 'Eimer', 'Reis', 'eine Insel'])
      expect(judgeGuess(egg, guess)).toBe('wrong');
    expect(judgeGuess(egg, 'ein gelbes Ei')).toBe('close');
    expect(judgeGuess(egg, 'Spiegeleier')).toBe('close');
  });

  it('counts exactly one typo', () => {
    expect(isOneTypoAway('katze', 'katze')).toBe(false);
    expect(isOneTypoAway('katze', 'aktze')).toBe(true);
    expect(isOneTypoAway('katze', 'atzek')).toBe(false);
    expect(isOneTypoAway('katze', 'kat')).toBe(false);
  });

  it('cleans the text and rejects empty or long input', () => {
    expect(readGuess('  a\u0000 \n b\u202e ')).toBe('a b');
    expect(readGuess(' \u200b ')).toBeNull();
    expect(readGuess('x'.repeat(41))).toBeNull();
  });
});

describe('points', () => {
  it('fall from 100 to 40 with the time', () => {
    expect(pointsForGuess(80_000, 80_000)).toBe(100);
    expect(pointsForGuess(40_000, 80_000)).toBe(70);
    expect(pointsForGuess(0, 80_000)).toBe(40);
  });
  it('give the drawer the average', () => {
    expect(pointsForDrawer([100, 50, 0])).toBe(50);
    expect(pointsForDrawer([])).toBe(0);
  });
});

describe('hints', () => {
  it('reveal letters only, and fewer in short words', () => {
    expect(pickHintPositions('Ei')).toHaveLength(0);
    expect(pickHintPositions('Hut')).toHaveLength(1);
    for (let i = 0; i < 50; i += 1) {
      const positions = pickHintPositions('Eis am-Stiel');
      expect(new Set(positions).size).toBe(2);
      expect(positions).not.toContain(3);
      expect(positions).not.toContain(6);
    }
  });
  it('hide everything else but spaces and hyphens', () => {
    expect(maskWord('Ab c-d', [1])).toEqual([null, 'b', ' ', null, '-', null]);
  });
});

describe('board', () => {
  const start = { type: 'start', color: 1, brush: 0, points: [1, 2] } as const;
  const begin = () => ({ ...start, points: [...start.points] });

  it('draws, undoes and restores a cleared picture', () => {
    const board = emptyBoard();
    expect(applyBoardOp(board, { type: 'extend', stroke: 0, points: [3, 4] })).toBe(false);
    expect(applyBoardOp(board, { type: 'undo' })).toBe(false);
    expect(applyBoardOp(board, { type: 'clear' })).toBe(false);
    applyBoardOp(board, begin());
    applyBoardOp(board, { type: 'extend', stroke: 0, points: [3, 4] });
    applyBoardOp(board, begin());
    expect(board.strokes.map((stroke) => stroke.points)).toEqual([
      [1, 2, 3, 4],
      [1, 2],
    ]);
    applyBoardOp(board, { type: 'clear' });
    expect(board.strokes).toEqual([]);
    applyBoardOp(board, { type: 'undo' });
    expect(board.strokes).toHaveLength(2);
    applyBoardOp(board, { type: 'undo' });
    expect(board.strokes).toHaveLength(1);
  });

  it('never extends an older stroke when the start got lost', () => {
    const board = emptyBoard();
    applyBoardOp(board, begin());
    expect(applyBoardOp(board, { type: 'extend', stroke: 1, points: [9, 9] })).toBe(false);
    expect(board.strokes[0]!.points).toEqual([1, 2]);
  });

  it('stops at the size limits', () => {
    const strokes = emptyBoard();
    for (let i = 0; i < MAX_STROKES; i += 1) expect(applyBoardOp(strokes, begin())).toBe(true);
    expect(applyBoardOp(strokes, begin())).toBe(false);

    const points = emptyBoard();
    applyBoardOp(points, begin());
    const piece = Array<number>(MAX_OP_POINTS * 2).fill(1);
    while (applyBoardOp(points, { type: 'extend', stroke: 0, points: piece }));
    expect(points.strokes[0]!.points.length / 2).toBeLessThanOrEqual(MAX_BOARD_POINTS);
  });

  it.each([
    null,
    'undo',
    {},
    { type: '__proto__' },
    { ...start, color: 99 },
    { ...start, brush: '1' },
    { ...start, points: [] },
    { ...start, points: [1] },
    { ...start, points: [1, NaN] },
    { ...start, points: [1, MAX_COORDINATE + 1] },
    { ...start, points: [0.5, 1] },
    { type: 'extend', points: [1, 1] },
    { type: 'extend', stroke: 0, points: Array(MAX_OP_POINTS * 2 + 2).fill(1) },
    { type: 'extend', stroke: 0, points: { length: 2 } },
  ])('rejects %j', (input) => expect(readBoardOp(input)).toBeNull());

  it('passes on known fields only', () => {
    expect(readBoardOp({ ...begin(), extra: 'x' })).toEqual(start);
    expect(readBoardOp({ type: 'undo', points: [1] })).toEqual({ type: 'undo' });
  });
});
