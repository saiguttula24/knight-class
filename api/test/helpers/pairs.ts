import type { SceneName } from './scenes';

/** Two texts that differ in what they say about one piece: the first one is true. Most of them name this piece only as "it", "this" or "which". */
export const pairs: [scene: SceneName, right: string, wrong: string][] = [
  // What the real AI wrote
  ['pin', 'Better is Re1. Move the rook to e1. It protects the pawn on e4.', 'Better is Re1. Move the rook to e1. It protects the king and the pawn on g2.'],
  ['queen', 'Better is Qf3. Move the queen to f3. It stays safe and protects the pawn on g2.', 'Better is Qf3. Move the queen to f3. It stays safe and protects the pawn on b6.'],
  // The move or the piece itself
  ['pin', 'Re1 protects e4.', 'Re1 protects g2.'],
  ['pin', 'The rook goes to e1 and protects the pawn on e4.', 'The rook goes to e1 and protects the pawn on h2.'],
  ['queen', 'Qf3 covers e2 and g2.', 'Qf3 covers e2 and b6.'],
  ['queen', 'Better is Qf3. The queen protects both e2 and the pawn on g2.', 'Better is Qf3. The queen protects both the pawn on g2 and the pawn on b6.'],
  ['mate', 'Better is 8… Be7. The bishop controls d8.', 'Better is 8… Be7. The bishop controls e8.'],
  ['opera', 'The knight on d7 protects the king from the bishop on b5.', 'The knight on f6 protects the king.'],
  // It
  ['pin', 'You moved the pawn to h3. It attacks the bishop on g4.', 'You moved the pawn to h3. It attacks the queen on g6.'],
  ['pin', 'The bishop on g4 attacks your knight on f3. It also looks at your queen.', 'The bishop on g4 attacks your knight on f3. It also looks at your rook on a1.'],
  ['queen', 'You moved the queen to g3. It protects the pawn on g2.', 'You moved the queen to g3. It protects the pawn on e4.'],
  ['queen', 'Black moves the knight to e2. It attacks your king and your queen.', 'Black moves the knight to e2. It attacks your king and your rook on a1.'],
  ['queen', 'Black has a knight on f4. It threatens your queen on h3 and your pawn on g2.', 'Black has a knight on f4. It threatens your queen on h3 and your rook on f1.'],
  ['fork', 'Better is Ne7+. Move the knight to e7. It attacks the king and the queen.', 'Better is Ne7+. Move the knight to e7. It attacks the king and the rook on a8.'],
  ['fork', 'Black moved the knight from c6 to a5. It attacks your bishop on c4.', 'Black moved the knight from c6 to a5. It still protects e7.'],
  ['fork', 'The bishop on b6 is strong. It protects the pawn on c7.', 'The bishop on b6 is strong. It protects the pawn on d6.'],
  ['fork', 'Your knight goes to e7. From there it attacks the queen.', 'Your knight goes to e7. From there it attacks the bishop on b6.'],
  ['opera', 'White plays 11. Bxb5+. It attacks your king.', 'White plays 11. Bxb5+. It attacks your queen.'],
  ['opera', 'You put the knight on d7. It blocks the check.', 'You put the knight on d7. It blocks the bishop on g5.'],
  ['opera', 'White castles and brings the rook to d1. It attacks the knight on d7.', 'White castles and brings the rook to d1. It attacks your queen on e7.'],
  ['opera', 'The bishop on g5 attacks the knight on f6. It is pinned to the queen.', 'The bishop on g5 attacks the knight on f6. It is pinned to the king.'],
  ['mate', 'The bishop goes to g5. It attacks your king on d8.', 'The bishop goes to g5. It attacks your queen on e5.'],
  // This, that and which
  ['pin', 'You move the rook to e1. This protects the pawn on e4.', 'You move the rook to e1. This protects your king.'],
  ['pin', 'Better is 14. Re1, which supports the pawn on e4.', 'Better is 14. Re1, which supports the pawn on g2.'],
  ['queen', 'Black answers 26… Ne2+, which attacks the queen on g3.', 'Black answers 26… Ne2+, which attacks the rook on f1.'],
  ['fork', 'Black moved the knight to a5. That attacks your bishop on c4.', 'Black moved the knight to a5. That protects the queen on g6.'],
  ['pin', 'Better is Re1. This move guards the pawn on e4.', 'Better is Re1. This move guards the bishop on a2.'],
  ['fork', 'Better is Ne7+. It gives check and attacks the queen.', 'Better is Ne7+. It gives check and attacks the bishop on b6.'],
  // A verb behind "and" or "to"
  ['queen', 'The knight jumps to e2 with check and then takes the queen.', 'The knight jumps to e2 with check and then takes the rook.'],
  ['pin', 'Move the rook to e1 to protect the pawn on e4.', 'Move the rook to e1 to protect the pawn on g2.'],
  ['fork', 'The knight jumps to e7, gives check and attacks the queen.', 'The knight jumps to e7, gives check and attacks the rook on a8.'],
  // Something is done to "it"
  ['pin', 'Your knight is on f3. The bishop on g4 attacks it.', 'Your knight is on f3. The rook on f8 attacks it.'],
  ['pin', 'Your pawn on g2 cannot take back, because the queen on g6 pins it to your king.', 'Your pawn on g2 cannot take back, because the bishop on g4 pins it to your king.'],
  ['queen', 'Your queen on h3 is in danger. It is attacked by the knight on f4.', 'Your queen on h3 is in danger. It is attacked by the rook on f8.'],
  ['fork', 'You take the pawn on c7 with the knight. The bishop on b6 takes it.', 'You take the pawn on c7 with the knight. The queen on g6 takes it.'],
  ['mate', 'White gives up the queen on d8. Your king takes it.', 'White gives up the queen on d8. Your bishop takes it.'],
  ['mate', 'The rook goes to d8 and gives checkmate. The bishop on g5 protects it.', 'The rook goes to d8 and gives checkmate. The knight on e4 protects it.'],
  ['pin', 'The pawn on h3 attacks the bishop on g4, but the bishop takes it.', 'The pawn on h3 attacks the bishop on g4, but the queen takes it.'],
  ['mate', 'The knight on e4 is free. You take it on e4 with your knight.', 'Your bishop goes to e7. White takes it on e7.'],
  ['fork', 'The knight goes to e7. It attacks the queen, and the queen cannot take it.', 'The knight goes to e7, and the queen takes it on e7.'],
  ['queen', 'Your queen goes to g3, and the knight takes it on g3.', 'Your queen goes to f3, and the knight takes it on g3.'],
  // Safe and protected, until somebody takes it
  ['queen', 'The queen goes to f3. It is safe there.', 'You moved the queen to g3. It is safe there.'],
  ['queen', 'Black takes the pawn on b6. It was not protected.', 'Black takes the pawn on b6. It was protected by the queen.'],
  ['fork', 'The bishop goes to a2. It is safe there.', 'Your knight goes to c7. It is safe there.'],
  ['pin', 'Your king is on g1. The queen on g6 looks at it.', 'Your pawn goes to h3. It is protected by the pawn on g2.'],
  ['mate', 'Your king takes the queen on d8. White attacks it with two pieces.', 'Your king takes the queen on d8. It is safe there.'],
  // Only a side is named
  ['queen', 'Better is Qf3. You protect the pawn on g2 and keep the queen.', 'Better is Qf3. You protect the pawn on b6 and keep the queen.'],
  ['pin', 'After 14. Re1 you protect the pawn on e4 with the rook.', 'After 14. Re1 you protect the pawn on b6.'],
  ['pin', 'After 14. h3 Black attacks the pawn on h3.', 'After 14. h3 Black attacks the pawn on a4.'],
];

/** The texts of the first runs with the real AI that are right */
export const realTexts: [scene: SceneName, field: 'hint' | 'problem' | 'better' | 'answer', text: string][] = [
  ['fork', 'hint', 'Where can the knight go to attack two pieces at once?'],
  ['fork', 'hint', 'Where can you attack two pieces at once?'],
  ['fork', 'problem', 'You took the bishop on b6, but the pawn on a7 took your knight.'],
  ['fork', 'problem', 'You took a bishop on b6. You missed a chance to win a queen for a knight.'],
  ['fork', 'better', 'Better is Ne7+. The knight to e7 checks the king and attacks the queen on g6. This fork wins a queen for a knight.'],
  ['fork', 'better', 'Better is Ne7+. Move the knight to e7. It attacks the king and the queen at the same time. That is a fork.'],
  ['fork', 'answer', 'The knight on c7 is attacked by the bishop on b6 and has no protection. Black can take it back and win a knight for a pawn. The move to e7 is much better.'],
  ['pin', 'hint', 'What is behind your pawn on g2?'],
  ['pin', 'hint', 'What protects your king on g1?'],
  ['pin', 'problem', 'You played h3, so the bishop took the pawn on h3. Your pawn on g2 cannot take back because it is pinned to your king.'],
  ['pin', 'problem', 'You moved the pawn to h3. Black took it with the bishop. Your pawn on g2 cannot take back because it is pinned to your king.'],
  ['pin', 'better', 'Better is Re1. The rook to e1 is safe and keeps the position equal.'],
  ['pin', 'answer', 'You are worse. Black won a pawn and you cannot take back. The bishop on g4 attacks your pawn on h3.'],
  ['queen', 'hint', 'Where is the knight on f4 aiming?'],
  ['queen', 'hint', 'Where is your queen safe from the knight on f4?'],
  ['queen', 'problem', 'You moved the queen to g3, but the knight on e2 checked your king and then took the queen.'],
  ['queen', 'problem', 'You moved the queen to g3. Black moved the knight to e2 and took your queen. The knight attacked your king and queen at the same time. That is a fork.'],
  ['queen', 'better', 'Better is Qf3. The queen to f3 is safe and keeps you better.'],
];
