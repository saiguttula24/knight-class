import { sayCheck, sayWhyNoCoach, sayWhyNoQuestions } from './words';

describe('why the coach does not write', () => {
  const open = { available: true, left: { lessons: 2, questions: 5 } };

  it('says nothing if the coach can write', () => {
    expect(sayWhyNoCoach(open, 80)).toBeUndefined();
    expect(sayWhyNoQuestions(open)).toBeUndefined();
  });

  it('names the free amount, the visitor or the server, whichever it is', () => {
    expect(sayWhyNoCoach({ ...open, available: false }, 80)).toMatch(
      /used up its free amount for today/,
    );
    expect(sayWhyNoCoach({ ...open, left: { lessons: 0, questions: 5 } }, 80)).toMatch(
      /^You have used your lessons/,
    );
    expect(sayWhyNoCoach(undefined, 80)).toMatch(/cannot be reached/);
    expect(sayWhyNoCoach(open, 301)).toMatch(/^This game is too long/);
  });

  it('does the same for questions', () => {
    expect(sayWhyNoQuestions(undefined)).toMatch(/cannot be reached/);
    expect(sayWhyNoQuestions({ ...open, available: false })).toMatch(/used up its free amount/);
    expect(sayWhyNoQuestions({ ...open, left: { lessons: 2, questions: 0 } })).toMatch(
      /^You have asked all your questions/,
    );
  });
});

describe('the honest line under the words of the coach', () => {
  const removed = (count: number) => ({
    removed: Array.from({ length: count }, () => ({
      text: 'Nh8 wins.',
      reason: 'It is not possible.',
    })),
  });

  it('counts the sentences that had to go', () => {
    expect(sayCheck(removed(0))).toMatch(/and none of them had to go\.$/);
    expect(sayCheck(removed(1))).toMatch(/and one of them was wrong and had to go\.$/);
    expect(sayCheck(removed(3))).toMatch(/and 3 of them were wrong and had to go\.$/);
  });
});
