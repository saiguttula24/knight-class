import { facts, line } from './samples';
import {
  addTry,
  dropCheck,
  fresh,
  isUntouched,
  knownTry,
  lastTry,
  showAnswer,
  startCheck,
  tryAgain,
  wrongTries,
  type Try,
} from './steps';

const wrong: Try = {
  uci: 'h7h6',
  verdict: 'wrong',
  line: line('tried', 'black', [
    ['h6', 'h7h6'],
    ['Qxf7#', 'h5f7'],
  ]),
};
const good: Try = { uci: 'g8e7', verdict: 'good', line: line('tried', 'black', [['Ne7', 'g8e7']]) };

describe('the steps of a moment', () => {
  it('starts with the question and nothing tried', () => {
    expect(fresh()).toEqual({ step: 'question', tries: [] });
    expect(isUntouched(fresh())).toBe(true);
  });

  it('knows the best move without asking the engine', () => {
    expect(knownTry(facts(), 'g8f6')).toMatchObject({ verdict: 'best', line: { kind: 'better' } });
  });

  it('knows the move of the game without asking the engine', () => {
    expect(knownTry(facts(), 'b6b2')).toMatchObject({ verdict: 'game', line: { kind: 'played' } });
  });

  it('asks the engine about every other move', () => {
    expect(knownTry(facts(), 'h7h6')).toBeUndefined();
  });

  it('waits while the engine looks at a try', () => {
    expect(startCheck(fresh(), 'h7h6')).toMatchObject({ step: 'checking', checking: 'h7h6' });
  });

  it('shows the answer of the opponent after a wrong try, and keeps the explanation closed', () => {
    const after = addTry(startCheck(fresh(), 'h7h6'), wrong);

    expect(after.step).toBe('tried');
    expect(after.solved).toBeUndefined();
    expect(lastTry(after)).toBe(wrong);
  });

  it('gives the position back for another try', () => {
    const again = tryAgain(addTry(fresh(), wrong));

    expect(again.step).toBe('question');
    expect(again.tries).toEqual([wrong]);
    expect(isUntouched(again)).toBe(false);
  });

  it('opens the explanation after the best move', () => {
    expect(addTry(fresh(), knownTry(facts(), 'g8f6')!)).toMatchObject({
      step: 'answer',
      solved: 'found',
    });
  });

  it('counts another good move as found', () => {
    expect(addTry(fresh(), good)).toMatchObject({ step: 'answer', solved: 'found' });
  });

  it('treats the move of the game as a try that did not work', () => {
    expect(addTry(fresh(), knownTry(facts(), 'b6b2')!).step).toBe('tried');
  });

  it('opens the explanation when the pupil asks for it, at any time', () => {
    expect(showAnswer(fresh())).toMatchObject({ step: 'answer', solved: 'shown' });
    expect(showAnswer(addTry(fresh(), wrong))).toMatchObject({
      step: 'answer',
      solved: 'shown',
      tries: [wrong],
    });
  });

  it('goes back to the question if the engine does not answer', () => {
    expect(dropCheck(startCheck(addTry(fresh(), wrong), 'a7a6'))).toEqual({
      step: 'question',
      tries: [wrong],
    });
  });

  it('counts the tries that did not work', () => {
    const progress = addTry(
      tryAgain(addTry(tryAgain(addTry(fresh(), wrong)), knownTry(facts(), 'b6b2')!)),
      good,
    );

    expect(wrongTries(progress)).toBe(2);
  });
});
