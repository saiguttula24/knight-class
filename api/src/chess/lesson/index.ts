import type { Explanation, MomentFacts } from '../../contract';
import { betterOf } from './better';
import { hintOf } from './hint';
import { join, pick } from './phrases';
import { problemOf } from './problem';
import { RULES } from './rules';
import { titleOf } from './title';
import { topicOf, viewOf } from './topic';

/**
 * A complete lesson about one moment without any AI.
 * `index` is the place of the moment in the lesson. It changes the words, so that three moments do not sound the same.
 */
export function explainWithoutAi(facts: MomentFacts, index = 0): Explanation {
  const view = viewOf(facts);
  const topic = topicOf(view);
  return {
    ply: facts.ply,
    title: titleOf(topic, view, index),
    hint: hintOf(topic, view, index),
    problem: join(problemOf(topic, view)),
    better: join(betterOf(topic, view, index)),
    remember: pick(RULES[topic], index),
    tried: [],
    by: 'engine',
  };
}
