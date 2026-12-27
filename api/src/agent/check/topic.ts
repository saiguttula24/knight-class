import type { Field, Statement } from './statement';

const CHESS = /~|\b(?:white|black|king|queen|rook|bishop|knight|pawn|piece|square|board|mov|play|check|mate|captur|tak(?:e|ing)|attack|defen|protect|guard|threat|trap|fork|pin|skewer|castl|file|rank|row|diagonal|cent(?:er|re)|material|opponent|position|game|line|trad|exchang|develop|win|won|los|advantage|promot|safe|danger|sacrific|block|escap|plan|idea|mistake|better|worse|open|behind|both|bigger|worth|look|answer|stronger|free|greed|calm|wait|count|natural|simple|late|early)\w*/;
const ALLOWED_NAMES = /^(?:White|Black|I|King|Queen|Rook|Bishop|Knight|Pawn)(?:s|'s)?$/;

const OFF_TOPIC: [words: RegExp, reason: string][] = [
  [/https?:|\bwww\.|\b\w+\.(?:com|org|net|io|dev)\b|<\/?[a-z]/, 'Links and code do not belong in a lesson.'],
  [/\bcentipawns?\b|\bcp\b|\d ?%|\bpercent\b|(?<![\w~])[+-]\d|\d[.,]\d|\bevaluations?\b|\bstockfish\b|\bdepth\b/, 'Numbers of the engine do not help a pupil.'],
  [/\b(?:instructions|prompts?|system message|language model|assistant|chatbot|json|my rules|an ai|as ai|write_lesson|try_move|look_at)\b/, 'This is about the program and not about the game.'],
  [/\b(?:poems?|jokes?|recipes?|weather|president|capital|passwords?|python|javascript|homework)\b/, 'This is not about the game.'],
  [/\b(?:nervous|tired|careless|lazy|stupid|talent(?:ed)?|beginners?|grandmasters?|world champion|famous|rating|elo)\b|\byou (?:probably |maybe |surely |just )?(?:thought|wanted|hoped|forgot|believed|felt|planned|intended|expected|knew|rushed|panicked|always|often|usually|tend to)\b/, 'Nobody knows this about the players.'],
  [/\b(?:zugzwang|zwischenzug|fianchetto|prophyla\w+|tempo|tempi|outpost|initiative|compensation|gambit|isolated|backward pawn|doubled|passed pawns?|bishop pair|intermezzo|desperado|overloaded|deflect\w*|decoy|interference|x-ray)\b/, 'This term is not explained, and the code cannot confirm it.'],
  [/\bwell[- ]known\b|\bknown (?:trap|trick|opening|line|idea|pattern)\b|\b(?:many|most|all) (?:players|people)\b|\b(?:theory|textbook)\b|\bcommon (?:trap|trick|mistake|error)\b|\b(?:a|the|this|that) (?:\w+ )?trap\b(?! (?:the|your|a)\b)/, 'This game alone cannot show that.'],
  [/\b(?:controls?|controlling|covers?|guards?|attacks?|protects?|needs?|wants?|uses?) (?:(?:the|an?|that|this|those|these|some|many|all|its|your|important|key|central|good|same) )*squares?\b(?! [a-h][1-8])/, 'This does not say which square.'],
  [/\bhang(?:s|ing)?\b|\bhung\b|\ben prise\b/, 'Say “left without protection” instead of this chess word.'],
  [/\b(?:he|she)\b/, 'White and Black are sides and not persons.'],
  [/\bonly (?:good |possible |legal |real )?(?:move|way|defen[cs]e)\b/, 'The code cannot confirm that there is only one way.'],
];

export function checkTopic({ text, original, scene, moves }: Statement, field: Field): string[] {
  const problems = OFF_TOPIC.filter(([words]) => words.test(text)).map(([, reason]) => reason);
  const plain = moves.reduce((words, { start, end }) => words.slice(0, start) + '~'.repeat(end - start) + words.slice(end), original);
  const names = [...plain.matchAll(/(?<=[a-z0-9,~'’] )["“]?([A-Z][A-Za-z]*(?:['’]s)?)/g)].map(([, name = '']) => name.replace('’', "'")).filter((name) => !ALLOWED_NAMES.test(name));
  if (names.length > 0) problems.push(`“${names[0]}” is not part of this game.`);
  const known = new Set(scene.steps.map(({ number }) => String(number)));
  if ((text.match(/\b\d{2,}\b/g) ?? []).some((number) => !known.has(number))) problems.push('This number comes from nowhere.');
  // Only an answer has a stranger's question in front of it, which may lead anywhere.
  if (field === 'answer' && !CHESS.test(text)) problems.push('This is not about the game.');
  return problems.slice(0, 2);
}
