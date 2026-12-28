import { readGame } from '../../src/chess';
import type { Color } from '../../src/contract';
import type { PlayedGame } from '../../../web/src/app/games/game';

/** A game whose slip is known already */
export interface KnownGame {
  id: string;
  /** Who played and when, the loser first. At most 34 characters */
  who?: string;
  /** What happens, without the better move. At most 105 characters */
  about: string;
  /** The side that lost */
  side: Color;
  /** The half-move that threw the game away */
  ply: number;
  /** So many good moves win it back */
  goal: number;
  pgn: string;
}

export function readKnown({ id, side, pgn }: KnownGame): PlayedGame {
  const { moves } = readGame(pgn);
  const ending = moves.at(-1)!.san.endsWith('#') ? 'mate' : 'resigned';
  return { id: `ours:${id}`, from: 'ours', side, opponent: '', moves: moves.map(({ uci }) => uci), result: 'lost', ending };
}

/**
 * The first thing that a visitor sees. Whoever knows how the pieces move has to find the move within ten seconds. All seems lost,
 * because the queen has just been taken. But the knight that took it was pinned to the rook on e8.
 */
export const FIRST: KnownGame = {
  id: 'first',
  about: 'Black took the queen, and White lost.',
  side: 'white',
  ply: 59,
  goal: 1,
  pgn: `1. e4 e5 2. Nf3 Nf6 3. Nxe5 d6 4. Nf3 Nxe4 5. Nc3 Nxc3 6. dxc3 Be7 7. Bb5+ Nd7 8. O-O c5 9. Bd2 O-O 10. Bc4 Nf6 11. Be2 Re8
12. a4 Bg4 13. Bb5 Bd7 14. Rb1 d5 15. Ne5 Bxb5 16. axb5 Bd6 17. Nf3 Qb8 18. Be1 Qc8 19. c4 Bf4 20. b3 dxc4 21. bxc4 a6
22. bxa6 bxa6 23. Bd2 Qf5 24. Bxf4 Qxf4 25. Re1 Rxe1+ 26. Qxe1 Qxc4 27. Qe5 Re8 28. Qg5 Ne4 29. Re1 Nxg5 30. Nxg5 Rxe1# 0-1`,
};

/** Games in which the loser threw something away. Names, places and years are checked, and only complete games are here. */
export const FAMOUS: KnownGame[] = [
  {
    id: 'legal-trap',
    who: 'Légal’s trap, 18th century',
    about: 'Légal won like this in Paris. Black takes a queen and is mated two moves later.',
    side: 'black',
    ply: 10,
    goal: 3,
    pgn: '1. e4 e5 2. Bc4 d6 3. Nf3 Nc6 4. Nc3 Bg4 5. Nxe5 Bxd1 6. Bxf7+ Ke7 7. Nd5# 1-0',
  },
  {
    id: 'petrosian-1956',
    who: 'Petrosian against Bronstein, 1956',
    about: 'Amsterdam. White plays 35 strong moves and then forgets the queen.',
    side: 'white',
    ply: 71,
    goal: 3,
    pgn: `1. c4 Nf6 2. Nc3 g6 3. g3 Bg7 4. Bg2 O-O 5. Nf3 c5 6. O-O Nc6 7. d4 d6 8. dxc5 dxc5 9. Be3 Nd7 10. Qc1 Nd4
11. Rd1 e5 12. Bh6 Qa5 13. Bxg7 Kxg7 14. Kh1 Rb8 15. Nd2 a6 16. e3 Ne6 17. a4 h5 18. h4 f5 19. Nd5 Kh7 20. b3 Rf7
21. Nf3 Qd8 22. Qc3 Qh8 23. e4 fxe4 24. Nd2 Qg7 25. Nxe4 Kh8 26. Rd2 Rf8 27. a5 Nd4 28. b4 cxb4 29. Qxb4 Nf5
30. Rad1 Nd4 31. Re1 Nc6 32. Qa3 Nd4 33. Rb2 Nc6 34. Reb1 Nd4 35. Qd6 Nf5 36. Ng5 Nxd6 0-1`,
  },
  {
    id: 'kramnik-2006',
    who: 'Kramnik against Deep Fritz, 2006',
    about: 'Bonn, the world champion against a computer. Even the best can overlook a checkmate.',
    side: 'black',
    ply: 68,
    goal: 3,
    pgn: `1. d4 d5 2. c4 dxc4 3. e4 b5 4. a4 c6 5. Nc3 b4 6. Na2 Nf6 7. e5 Nd5 8. Bxc4 e6 9. Nf3 a5 10. Bg5 Qb6 11. Nc1 Ba6
12. Qe2 h6 13. Be3 Bxc4 14. Qxc4 Nd7 15. Nb3 Be7 16. Rc1 O-O 17. O-O Rfc8 18. Qe2 c5 19. Nfd2 Qc6 20. Qh5 Qxa4
21. Nxc5 Nxc5 22. dxc5 Nxe3 23. fxe3 Bxc5 24. Qxf7+ Kh8 25. Qf3 Rf8 26. Qe4 Qd7 27. Nb3 Bb6 28. Rfd1 Qf7 29. Rf1 Qa7
30. Rxf8+ Rxf8 31. Nd4 a4 32. Nxe6 Bxe3+ 33. Kh1 Bxc1 34. Nxf8 Qe3 35. Qh7# 1-0`,
  },
  {
    id: 'anand-2014',
    who: 'Anand against Carlsen, 2014',
    about: 'Sochi, a match for the world championship. Even here, both players overlook the same move.',
    side: 'black',
    ply: 52,
    goal: 3,
    pgn: `1. e4 c5 2. Nf3 e6 3. d4 cxd4 4. Nxd4 a6 5. c4 Nf6 6. Nc3 Bb4 7. Qd3 Nc6 8. Nxc6 dxc6 9. Qxd8+ Kxd8 10. e5 Nd7
11. Bf4 Bxc3+ 12. bxc3 Kc7 13. h4 b6 14. h5 h6 15. O-O-O Bb7 16. Rd3 c5 17. Rg3 Rag8 18. Bd3 Nf8 19. Be3 g6
20. hxg6 Nxg6 21. Rh5 Bc6 22. Bc2 Kb7 23. Rg4 a5 24. Bd1 Rd8 25. Bc2 Rdg8 26. Kd2 a4 27. Ke2 a3 28. f3 Rd8
29. Ke1 Rd7 30. Bc1 Ra8 31. Ke2 Ba4 32. Be4+ Bc6 33. Bxg6 fxg6 34. Rxg6 Ba4 35. Rxe6 Rd1 36. Bxa3 Ra1 37. Ke3 Bc2
38. Re7+ 1-0`,
  },
  {
    id: 'chigorin-1892',
    who: 'Chigorin against Steinitz, 1892',
    about: 'Havana, the last game of a match for the world championship. White is a knight ahead.',
    side: 'white',
    ply: 63,
    goal: 3,
    pgn: `1. e4 e5 2. f4 exf4 3. Nf3 Nf6 4. e5 Nh5 5. Be2 g6 6. d4 Bg7 7. O-O d6 8. Nc3 O-O 9. Ne1 dxe5 10. Bxh5 gxh5
11. dxe5 Qxd1 12. Nxd1 Nc6 13. Bxf4 Bf5 14. Ne3 Be4 15. Nf3 Rfe8 16. Ng5 Bg6 17. Nd5 Bxe5 18. Nxc7 Bxc7
19. Bxc7 Rac8 20. Bg3 Nd4 21. c3 Ne2+ 22. Kf2 h4 23. Bd6 Nd4 24. cxd4 Rc2+ 25. Kg1 Ree2 26. Rae1 Rxg2+ 27. Kh1 Kg7
28. Re8 f5 29. Ne6+ Kf6 30. Re7 Rge2 31. d5 Rcd2 32. Bb4 Rxh2+ 0-1`,
  },
  {
    id: 'korchnoi-1978',
    who: 'Korchnoi against Karpov, 1978',
    about: 'Baguio City, a match for the world championship. Black’s pieces are closer to White’s king than it seems.',
    side: 'white',
    ply: 77,
    goal: 3,
    pgn: `1. c4 Nf6 2. Nc3 e6 3. d4 Bb4 4. e3 O-O 5. Bd3 c5 6. d5 b5 7. dxe6 fxe6 8. cxb5 a6 9. Nge2 d5 10. O-O e5
11. a3 axb5 12. Bxb5 Bxc3 13. bxc3 Ba6 14. Rb1 Qd6 15. c4 d4 16. Ng3 Nc6 17. a4 Na5 18. Qd3 Qe6 19. exd4 cxd4
20. c5 Rfc8 21. f4 Rxc5 22. Bxa6 Qxa6 23. Qxa6 Rxa6 24. Ba3 Rd5 25. Nf5 Kf7 26. fxe5 Rxe5 27. Rb5 Nc4 28. Rb7+ Ke6
29. Nxd4+ Kd5 30. Nf3 Nxa3 31. Nxe5 Kxe5 32. Re7+ Kd4 33. Rxg7 Nc4 34. Rf4+ Ne4 35. Rd7+ Ke3 36. Rf3+ Ke2
37. Rxh7 Ncd2 38. Ra3 Rc6 39. Ra1 Nf3+ 0-1`,
  },
  {
    id: 'dufresne-1852',
    who: 'Dufresne against Anderssen, 1852',
    about: 'This one is called the Evergreen Game. Black takes a knight and is mated five moves later.',
    side: 'black',
    ply: 38,
    goal: 3,
    pgn: `1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3 Ba5 6. d4 exd4 7. O-O d3 8. Qb3 Qf6 9. e5 Qg6 10. Re1 Nge7
11. Ba3 b5 12. Qxb5 Rb8 13. Qa4 Bb6 14. Nbd2 Bb7 15. Ne4 Qf5 16. Bxd3 Qh5 17. Nf6+ gxf6 18. exf6 Rg8 19. Rad1 Qxf3
20. Rxe7+ Nxe7 21. Qxd7+ Kxd7 22. Bf5+ Ke8 23. Bd7+ Kf8 24. Bxe7# 1-0`,
  },
  {
    id: 'thomas-1912',
    who: 'Thomas against Edward Lasker, 1912',
    about: 'London. Black’s king has to walk across the whole board to its checkmate.',
    side: 'black',
    ply: 20,
    goal: 3,
    pgn: `1. d4 e6 2. Nf3 f5 3. Nc3 Nf6 4. Bg5 Be7 5. Bxf6 Bxf6 6. e4 fxe4 7. Nxe4 b6 8. Ne5 O-O 9. Bd3 Bb7 10. Qh5 Qe7
11. Qxh7+ Kxh7 12. Nxf6+ Kh6 13. Neg4+ Kg5 14. h4+ Kf4 15. g3+ Kf3 16. Be2+ Kg2 17. Rh2+ Kg1 18. Kd2# 1-0`,
  },
  {
    id: 'anand-1988',
    who: 'Anand against Zapata, 1988',
    about: 'Biel. Black gives up after six moves, and becomes world champion years later.',
    side: 'black',
    ply: 10,
    goal: 3,
    pgn: '1. e4 e5 2. Nf3 Nf6 3. Nxe5 d6 4. Nf3 Nxe4 5. Nc3 Bf5 6. Qe2 1-0',
  },
];
