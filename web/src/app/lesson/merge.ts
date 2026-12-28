import type { Explanation, Lesson, MomentFacts } from '../../../../api/src/contract';

type Explain = (facts: MomentFacts, index: number) => Explanation;

/**
 * The server has asked its own engine. Its facts take the place of the browser's, because the coach will
 * write about them. A moment the pupil is already working on stays as it is until the coach is done.
 */
export function takeFacts(
  lesson: Lesson,
  facts: MomentFacts[],
  isUntouched: (index: number) => boolean,
  explain: Explain,
): Lesson {
  const moments = lesson.moments.map((moment, index) => {
    const fromServer = facts.find(({ ply }) => ply === moment.facts.ply);
    return fromServer && isUntouched(index)
      ? { facts: fromServer, explanation: explain(fromServer, index) }
      : moment;
  });
  return { ...lesson, moments };
}

/**
 * The coach's lesson replaces the code's texts, moment by moment. A moment the coach left out keeps the code's text,
 * and so does the moment with the ply `keep`: the pupil is reading its explanation right now.
 */
export function takeLesson(local: Lesson, fromCoach: Lesson, keep?: number): Lesson {
  const moments = local.moments.map((moment) => {
    const written = fromCoach.moments.find(({ facts }) => facts.ply === moment.facts.ply);
    return written && moment.facts.ply !== keep ? written : moment;
  });
  return { ...fromCoach, moments };
}
