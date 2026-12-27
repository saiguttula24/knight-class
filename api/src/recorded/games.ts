import type { Example } from '../contract';

/** The first one is what visitors see first. `<id>.json` next to this file has the evaluations and the lesson, see scripts/record.ts. The website imports both. */
export const games: Example[] = [
  {
    id: 'knight-forks',
    title: 'Two knight forks',
    about: 'A made-up game between two beginners. White overlooks a fork, and at the end Black finds one.',
    side: 'white',
    pgn: `[Event "Made-up example"]
[White "Pupil"]
[Black "Friend"]
[Result "0-1"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. d3 Nf6 5. Nc3 O-O 6. Bg5 h6 7. Bxf6 Qxf6
8. Nd5 Qg6 9. O-O d6 10. c3 Bb6 11. a4 Na5 12. Nxb6 axb6 13. Ba2 Bg4 14. h3 Bxh3
15. Nh4 Qg5 16. Qf3 Be6 17. Bxe6 fxe6 18. Qh3 Qf4 19. Ng6 Qg5 20. Nxf8 Rxf8
21. b4 Nc6 22. Qxe6+ Kh8 23. Qh3 Ne7 24. a5 Ng6 25. axb6 Nf4 26. Qg3 Ne2+
27. Kh2 Nxg3 0-1`,
  },
  {
    id: 'opera-1858',
    title: 'The opera game',
    about: 'Paul Morphy against two noblemen who play together, in a box of the Paris opera in 1858. Black’s king never leaves the middle.',
    side: 'black',
    pgn: `[Event "Paris Opera"]
[Site "Paris"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke Karl and Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  },
  {
    id: 'vienna-1910',
    title: 'Lost in eleven moves',
    about: 'Richard Réti against Savielly Tartakower, Vienna 1910. Black takes a knight and is mated three moves later.',
    side: 'black',
    pgn: `[Event "Vienna"]
[Site "Vienna"]
[Date "1910.??.??"]
[White "Richard Réti"]
[Black "Savielly Tartakower"]
[Result "1-0"]

1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Nf6 5. Qd3 e5 6. dxe5 Qa5+ 7. Bd2 Qxe5
8. O-O-O Nxe4 9. Qd8+ Kxd8 10. Bg5+ Kc7 11. Bd8# 1-0`,
  },
  {
    id: 'deep-blue-1997',
    title: 'The computer that beat the world champion',
    about: 'Deep Blue against Garry Kasparov, New York 1997, the sixth and last game of the match. Black gives up after 19 moves.',
    side: 'black',
    pgn: `[Event "Deep Blue - Kasparov, game 6"]
[Site "New York"]
[Date "1997.05.11"]
[White "Deep Blue"]
[Black "Garry Kasparov"]
[Result "1-0"]

1. e4 c6 2. d4 d5 3. Nc3 dxe4 4. Nxe4 Nd7 5. Ng5 Ngf6 6. Bd3 e6 7. N1f3 h6
8. Nxe6 Qe7 9. O-O fxe6 10. Bg6+ Kd8 11. Bf4 b5 12. a4 Bb7 13. Re1 Nd5
14. Bg3 Kc8 15. axb5 cxb5 16. Qd3 Bc6 17. Bf5 exf5 18. Rxe7 Bxe7 19. c4 1-0`,
  },
];
