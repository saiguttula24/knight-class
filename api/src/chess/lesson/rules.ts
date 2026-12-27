import type { Topic } from './topic';

/** Something to remember for the next game */
export const RULES: Record<Topic, string[]> = {
  'stalemate': ['When you are far ahead, check before every move that your opponent still has a legal move.'],
  'ignored-mate': ['After every move of your opponent, ask first: what does it threaten?', 'Threats come first. Your own plan can wait one move.'],
  'back-rank': ['Give your king a way out in time. One small pawn move in front of it is enough.'],
  'allowed-mate': ['Before you move, look at every check that your opponent could give next.', 'Start with the checks when you look for the answer to your move.', 'Your king comes first. Look at the squares around it before you do anything else.'],
  'trapped-piece': ['Count the squares that your piece can go to. If there are none, it is in danger.', 'A piece needs a way out. Look for it before your opponent closes it.'],
  'ignored-danger': ['After every move of your opponent, ask: which of my pieces is attacked now?', 'Look at your own pieces first. Is one of them attacked and not protected?', 'Help the piece that is in danger, or make a bigger threat. Everything else can wait.'],
  'unsafe-square': ['Before you let go of a piece, ask: who can take it on the new square?', 'Look at the square before you look at the plan. Who attacks it, who protects it?', 'A square is only good for a piece if nobody can take it there for free.'],
  'bad-trade': ['Count an exchange to the end before you start it. What do you get, and what do you give?', 'A capture is only good if you know what happens after the answer.', 'Before you take, look who protects it. A capture can cost more than it brings.'],
  'left-post': ['Before you move a piece, ask what it protects where it stands.', 'Some pieces already have a job. Ask what falls when they leave.'],
  'opened-line': ['When a piece moves, a line opens behind it. Look who is waiting there.'],
  'fork': ['Pieces without protection invite a double attack. Keep your pieces protected.', 'Look for the squares from which one enemy piece could attack two of yours.', 'After your move, ask if one answer can hit two targets.'],
  'skewer': ['Do not leave two big pieces on one line when a rook, a bishop or a queen can reach it.'],
  'discovered-attack': ['If two enemy pieces stand on one line, ask what happens when the front one moves.'],
  'pin': ['A pinned piece protects nothing. Do not count on it.'],
  'removes-defender': ['If only one piece protects another, ask what happens when it is taken.'],
  'promotion': ['Stop a pawn early when no other pawn can hold it. Close to the last row it is worth almost a queen.'],
  'lost-material': ['Before you move, ask: what would I play now if I was my opponent?', 'Look at every check and every capture that your opponent has after your move.', 'Think one move further: your move, the best answer, and then look again.'],
  'doubtful-gain': ['Before you take something, ask what your opponent gets for it.'],
  'missed-mate': ['Look at every check first, also at the ones that seem to lose a piece.'],
  'missed-win': ['Look at checks, captures and attacks first, in every position.', 'After every move of your opponent, ask: is there something to take now?', 'Before you follow your plan, look if there is something better right now.'],
  'no-take-back': ['When something of yours is taken, look first if you can take back.', 'A capture asks a question. Taking back is the first answer to check.', 'Count the pieces after every capture. If one is missing, look how to get it back.'],
  'position': ['Before you decide, find the best answer to your move.', 'When nothing is in danger, improve the piece that does the least.', 'Compare two good moves before you choose one.'],
};

type Habit = 'threats' | 'squares' | 'tricks' | 'king' | 'chances' | 'plans';

/** Topics that come from the same habit, so that a summary can say what several moments have in common */
export const HABIT: Record<Topic, Habit> = {
  'ignored-mate': 'threats', 'ignored-danger': 'threats', 'no-take-back': 'threats',
  'unsafe-square': 'squares', 'bad-trade': 'squares', 'left-post': 'squares', 'opened-line': 'squares', 'trapped-piece': 'squares', 'lost-material': 'squares',
  'fork': 'tricks', 'skewer': 'tricks', 'discovered-attack': 'tricks', 'pin': 'tricks', 'removes-defender': 'tricks', 'promotion': 'tricks',
  'allowed-mate': 'king', 'back-rank': 'king',
  'missed-mate': 'chances', 'missed-win': 'chances', 'stalemate': 'chances',
  'position': 'plans', 'doubtful-gain': 'plans',
};

/** Goes on after 'In two of them' and 'On that move' */
export const IN_COMMON: Record<Habit, string> = {
  threats: 'something on the board needed an answer, and it did not get one',
  squares: 'your opponent had an answer that wins material',
  tricks: 'your opponent had a trick that wins material',
  king: 'your king was in more danger than it looked',
  chances: 'there was something to win, and the moment passed',
  plans: 'there was a stronger move, and your position got worse',
};

export const PRACTICE: Record<Habit, string> = {
  threats: 'After every move of your opponent, say to yourself what it attacks, before you think about your own plan.',
  squares: 'Before every move, count who attacks the square and who protects it.',
  tricks: 'Solve ten easy puzzles with forks and pins, and look for the piece that does two things at once.',
  king: 'Solve ten puzzles with checkmate in two moves, and look at every check first.',
  chances: 'In every position, look at the checks first, then at the captures, then at the attacks.',
  plans: 'When nothing is in danger, find your worst piece and give it a better square.',
};
