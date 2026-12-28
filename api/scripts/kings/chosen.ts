/**
 * The kings of the day, picked by hand from all that the search has found. The first one belongs to Sunday, 27 December 2026.
 * Every block is a week, from a hard Sunday over an easy Monday to a difficult Saturday. After the last one it begins again, so
 * only full weeks may be added, and only at the end: a day that somebody has shared keeps its king.
 *
 * The id is the number of the game and the half-move of the slip. The sentence is what visitors read before they play. It has
 * at most 105 characters, and it does not give the solution away.
 */
export const CHOSEN: [id: string, about: string][] = [
  ['155-63', 'Black is a knight ahead. White takes a pawn, and that is far too little.'],
  ['550-41', 'White’s rook has broken through next to Black’s king. White takes a knight and loses the queen.'],
  ['168-60', 'Black found the right square and sent the wrong piece.'],
  ['6-79', 'Both sides have the same pieces. White took a pawn, and the best moment of the game was gone.'],
  ['59-60', 'A pawn attacks Black’s queen. The queen stepped back, and that was the mistake.'],
  ['432-44', 'Black attacks a rook with the knight. There was something far more beautiful.'],
  ['8-41', 'White is a knight down, with a rook next to Black’s king. This is no time to take a pawn.'],

  ['91-63', 'The pieces are even, and both kings are nearly alone. White took a pawn and let the best moment go.'],
  ['393-68', 'White has a queen, Black has only a rook. The rook is enough.'],
  ['100-45', 'The two queens attack each other. White took a knight first, and that was too slow.'],
  ['228-44', 'Black took a knight and walked past one of the most famous tricks in chess.'],
  ['442-87', 'Both kings are in trouble, and it is White’s turn. The wrong check loses the game.'],
  ['219-37', 'White’s queen and rook are deep in Black’s camp. White calls the knight back.'],
  ['137-78', 'An endgame with many pawns. Black is in a hurry to trade the rooks.'],

  ['128-72', 'White’s attack is nearly there. Black has to be faster.'],
  ['269-51', 'White can take a queen or a rook. The bigger piece was the wrong one.'],
  ['371-86', 'White has a knight for a pawn and feels safe in the corner.'],
  ['510-31', 'White has the right idea and puts the bishop on the wrong square.'],
  ['597-69', 'Black offers a trade of queens. White accepts and gets far too little.'],
  ['287-51', 'White’s queen and rook are close to Black’s king. One quiet move is missing.'],
  ['21-50', 'Black is behind and wins a knight back. That is not enough.'],

  ['186-75', 'Few pieces are left, and White gives a check just because it is possible.'],
  ['58-54', 'Black took a pawn here and stopped looking at White’s king.'],
  ['333-73', 'Two white rooks have reached the seventh row. White trades one of them.'],
  ['68-20', 'White has just taken Black’s queen. It looks worse than it is.'],
  ['569-39', 'Black’s queen has gone out alone. White pushes a pawn and lets it stay there.'],
  ['436-58', 'Black takes a knight with the rook. The rook had a job at home.'],
  ['286-91', 'White’s queen and bishop stand on one long line that ends next to Black’s king. White moves a pawn.'],

  ['248-46', 'A pawn attacks Black’s knight, and Black leaves it there. It had a wonderful square to go to.'],
  ['76-73', 'White can win a knight here. It is not the best thing on the board.'],
  ['476-86', 'Black attacks a pawn with the queen and loses another one.'],
  ['464-71', 'White’s knight can uncover a check. It jumped into the corner, of all places.'],
  ['268-90', 'Black’s pawn is one step from becoming a queen. The queen steps aside, and the pawn is lost.'],
  ['208-57', 'Black’s queen attacks White’s queen. White steps aside, to the wrong side.'],
  ['387-27', 'Black’s king has walked into the middle of the board. White stops to take a pawn.'],

  ['472-65', 'Two rooks and a knight surround White’s king. White thinks only about defending.'],
  ['331-30', 'A pawn attacks Black’s queen. The queen moves away, as anybody would.'],
  ['505-51', 'White takes a rook and is mated on the next move.'],
  ['22-56', 'Two queens stand on one line, and only Black’s bishop is between them.'],
  ['480-43', 'Black’s knight attacks a rook, and White leaves the rook behind to take a pawn.'],
  ['462-51', 'White took a bishop, and Black gave checkmate two moves later.'],
  ['24-54', 'White’s queen has just taken a pawn. Behind it stands the king, and Black did not notice.'],

  ['365-70', 'White is two pawns ahead, but the king sits in the corner. Black only trades knights.'],
  ['12-69', 'White took a pawn and forgot a knight. The best move had nothing to do with either.'],
  ['20-79', 'White trades a rook, and the game is even again. One move before, it was won.'],
  ['148-27', 'White attacks a rook with the queen. A much smaller piece could have done more.'],
  ['429-80', 'White is a bishop and a knight ahead, but the king cannot make a single step.'],
  ['385-31', 'Black’s king is still in the middle, and only one bishop stands in front of it.'],
  ['69-65', 'White has two pawns far up the board and spends a move on the queen.'],

  ['569-67', 'White’s pawn reached the end of the board and was taken. White takes one back and stops too early.'],
  ['378-68', 'Two of Black’s pieces can take a rook. Black chose the wrong one.'],
  ['515-29', 'Black’s pieces stand close together in the middle. White protects a bishop and loses a pawn.'],
  ['315-68', 'Black gives check with the knight and puts it where everybody can take it.'],
  ['82-52', 'Black gives a rook for a bishop to start an attack. The attack never comes.'],
  ['127-65', 'White’s pawn stands two steps from the end of the board. White moves a knight.'],
  ['312-64', 'Black gives up a rook for one more check. It was the wrong check.'],

  ['450-64', 'Black takes a rook and is mated two moves later.'],
  ['192-45', 'Black’s king never left the middle. White moves the queen to the side of the board.'],
  ['211-68', 'Black has several checks and takes the one that looks best.'],
  ['221-56', 'Black takes a knight and loses the queen for it.'],
  ['508-76', 'White’s queen stands in front of its king. Black gives check from the other side.'],
  ['498-41', 'Black’s queen gives check and looks at a rook in the corner. The simplest answer is the best.'],
  ['595-37', 'White’s queen looks straight at Black’s king, and then it steps back.'],

  ['517-43', 'White’s bishop takes a pawn. It had a better diagonal.'],
  ['217-82', 'White’s king has walked to the side of the board. Black moves a pawn.'],
  ['536-49', 'Black is a rook ahead, but nobody stays close to the king.'],
  ['253-44', 'White’s king has just taken a knight. Black takes a pawn with check and loses the queen.'],
  ['38-53', 'White’s queen is attacked and runs away. It had something better to do.'],
  ['108-71', 'White’s queen and rook are close to Black’s king. White takes a pawn somewhere else.'],
  ['556-23', 'White’s queen takes a pawn at the side, and a bishop gets away.'],

  ['315-92', 'Both sides have the same pieces. Black takes a pawn with a pawn, and that is far too slow.'],
  ['446-73', 'White’s rook walks along the seventh row. Another piece was needed first.'],
  ['512-62', 'White has left the back row alone. Black takes a pawn.'],
  ['191-63', 'White is two bishops ahead and has only one problem left.'],
  ['273-46', 'White has just taken a rook. Black attacks the bishop that took it, and that is too slow.'],
  ['562-95', 'Black is a rook ahead. White takes a knight and stops the attack too early.'],
  ['314-43', 'White’s pawn stands close to Black’s king. White stops to attack a knight.'],

  ['91-86', 'White has just made a new queen. Black has one chance left and gives the wrong check.'],
  ['219-46', 'Black’s king is in check and has two squares to go to. One of them is checkmate.'],
  ['93-61', 'White’s knight looks for a good square and lands where a pawn can take it.'],
  ['109-66', 'Black’s knight stands in the middle of the board and in the way of its own queen.'],
  ['159-41', 'White wants to catch Black’s queen with a rook and uses the wrong one.'],
  ['364-60', 'Black is far ahead, takes one more pawn and is mated.'],
  ['33-69', 'A knight attacks White’s rook. The rook ran away and was lost.'],

  ['387-33', 'Black’s king came out too early. White takes a breath, and the chance is gone.'],
  ['191-73', 'Black has a queen for two bishops. The bishops do not mind.'],
  ['167-74', 'White is a rook ahead, but the king has nowhere to hide.'],
  ['471-33', 'White wins a knight back, and the game is about even. There was much more in it.'],
  ['151-18', 'Both queens are out early. One of them stands in front of its king.'],
  ['232-61', 'White’s rook has reached the seventh row. White moves a pawn and lets Black breathe.'],
  ['385-51', 'Both sides have the same pieces. White puts both rooks on one line, and Black gets away.'],
];
