import type { Evaluation, Moment, Score } from '../../src/contract';

const at = (score: Score, line: string): Evaluation => ({ score, depth: 16, line: line.split(' ') });
const cp = (value: number, line: string) => at({ cp: value }, line);
const mate = (moves: number, line: string) => at({ mate: moves }, line);

/** Famous games, opening traps and invented beginner games, with the mistakes that the engine found and what it said before and after them. */
export const SAMPLES: { name: string; moves: string; moments: (Moment & { better: Evaluation; played: Evaluation })[] }[] = [
  {
    name: 'Morphy against two noblemen, 1858',
    moves: 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#',
    moments: [
      { ply: 12, mark: '?', chanceBefore: 37.6, chanceAfter: 26.3,
        better: cp(138, 'd8f6 f3b3 b8d7 b3b7 a8b8 b7a6 f6a6 c4a6 d7c5 a6d3 g8e7 b1a3'),
        played: cp(280, 'f3b3 f8c5 c4f7 e8e7 f7c4 b8c6 b3g3 e7e8 e1g1 f6e4 g3g7 h8f8') },
      { ply: 18, mark: '?', chanceBefore: 28.6, chanceAfter: 17.9,
        better: cp(248, 'e7c7 a2a4 f8c5 g5f6 g7f6 e1g1 h8f8 a4a5 b8d7 c3a4 e8c8 c4f7'),
        played: cp(413, 'c3b5 e7b4 b3b4 f8b4 c2c3 c6b5 c4b5 b8d7 c3b4 a8b8 b5d7 e8d7') },
      { ply: 20, mark: '?', chanceBefore: 19.6, chanceAfter: 8.6,
        better: cp(383, 'e7b4 b5c3 b4b3 a2b3 b8d7 e1e2 a7a5 f2f3 d7b6'),
        played: cp(643, 'c4b5 b8d7 e1c1 e7c5 g5f6 f8d6 b5d7 e8d7 f6g5 a8b8 b3f7 d7c6') },
    ],
  },
  {
    name: 'Réti against Tartakower, 1910',
    moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Qd3 e5 dxe5 Qa5+ Bd2 Qxe5 O-O-O Nxe4 Qd8+ Kxd8 Bg5+ Kc7 Bd8#',
    moments: [
      { ply: 16, mark: '??', chanceBefore: 35, chanceAfter: 0,
        better: cp(168, 'f8e7 e4f6 e5f6 g1f3 e8g8 d2g5 f6e6 h2h4 b8a6 g5e7 e6e7 f3g5'),
        played: mate(3, 'd3d8 e8d8 d2g5 d8c7 g5d8') },
    ],
  },
  {
    name: 'Byrne against Fischer, 1956',
    moves: 'Nf3 Nf6 c4 g6 Nc3 Bg7 d4 O-O Bf4 d5 Qb3 dxc4 Qxc4 c6 e4 Nbd7 Rd1 Nb6 Qc5 Bg4 Bg5 Na4 Qa3 Nxc3 bxc3 Nxe4 Bxe7 Qb6 Bc4 Nxc3 Bc5 Rfe8+ Kf1 Be6 Bxb6 Bxc4+ Kg1 Ne2+ Kf1 Nxd4+ Kg1 Ne2+ Kf1 Nc3+ Kg1 axb6 Qb4 Ra4 Qxb6 Nxd1 h3 Rxa2 Kh2 Nxf2 Re1 Rxe1 Qd8+ Bf8 Nxe1 Bd5 Nf3 Ne4 Qb8 b5 h4 h5 Ne5 Kg7 Kg1 Bc5+ Kf1 Ng3+ Ke1 Bb4+ Kd1 Bb3+ Kc1 Ne2+ Kb1 Nc3+ Kc1 Rc2#',
    moments: [
      { ply: 21, mark: '??', chanceBefore: 52.7, chanceAfter: 30,
        better: cp(29, 'f1e2 g4f3 e2f3 f6d7 c5a3 e7e5 d4e5 f8e8 e1g1 g7e5 f4e5 e8e5'),
        played: cp(-230, 'b6a4 c5a3 a4c3 b2c3 f6e4 g5e7 d8d5 e7f8 g7f8 a3b3 d5b3 a2b3') },
      { ply: 35, mark: '??', chanceBefore: 29.3, chanceAfter: 8.3,
        better: cp(-239, 'a3c3 b6c5 d4c5 g7c3 c4e6 e8e6 g2g3 b7b5 d1d7 a7a5 f3g5 e6e1'),
        played: cp(-653, 'e6c4 f1g1 c3e2 g1f1 e2d4 f1g1 d4e2 g1f1 e2c3 f1g1 a7b6 a3b4') },
    ],
  },
  {
    name: 'Deep Blue against Kasparov, 1997',
    moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 Ng5 Ngf6 Bd3 e6 N1f3 h6 Nxe6 Qe7 O-O fxe6 Bg6+ Kd8 Bf4 b5 a4 Bb7 Re1 Nd5 Bg3 Kc8 axb5 cxb5 Qd3 Bc6 Bf5 exf5 Rxe7 Bxe7 c4',
    moments: [
      { ply: 14, mark: '?!', chanceBefore: 45.2, chanceAfter: 40.0,
        better: cp(52, 'f8d6 d1e2 h7h6 g5e4 f6e4 e2e4 c6c5 e1g1 c5d4 e4d4 d7f6 c1d2'),
        played: cp(110, 'g5e6 f7e6 d3g6 e8e7 c1f4 d8a5 c2c3 a5a6 f4g3 e7d8 a2a4 b7b6') },
      { ply: 22, mark: '?!', chanceBefore: 37.8, chanceAfter: 30.8,
        better: cp(135, 'f6h7 f4g3 h7g5 f3e5 d7e5 d4e5 d8c7 f2f4 g5f7 f4f5 e6f5 g6f7'),
        played: cp(220, 'f1e1 c8b7 f4g3 a7a5 a2a4 a8a6 c2c3 f6d5 a1c1 b5a4 c3c4 d5c7') },
      { ply: 32, mark: '?!', chanceBefore: 31.4, chanceAfter: 22.2,
        better: cp(212, 'd5c7 d3c3 e7d8 e1e6 b5b4 c3e3 b7d5 g6f5 d5e6 f5e6 d8f6 e6h3'),
        played: cp(340, 'g6f5 e6f5 e1e7 d5e7 a1e1 c8b7 f3e5 d7e5 e1e5 a8d8') },
    ],
  },
  {
    name: "scholar's mate",
    moves: 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#',
    moments: [
      { ply: 6, mark: '??', chanceBefore: 52.8, chanceAfter: 0,
        better: cp(-30, 'g7g6 h5d1 f8g7 g1f3 g8e7 e1g1 e8g8 a2a4 d7d5 e4d5 e7d5 d2d3'),
        played: mate(1, 'h5f7') },
    ],
  },
  {
    name: "Légal's mate",
    moves: 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#',
    moments: [
      { ply: 8, mark: '?', chanceBefore: 44.5, chanceAfter: 30.4,
        better: cp(60, 'b8c6 h2h3 g4f3 d1f3 d8d7 c3e2 g8f6 e1g1 c6a5 c4d3 f8e7 b2b4'),
        played: cp(225, 'f3e5 d6e5 d1g4 b8c6 d2d3 g8f6 g4g3 a7a6 c3e2 f8g7 c1g5 f6h5') },
      { ply: 10, mark: '??', chanceBefore: 30.8, chanceAfter: 0,
        better: cp(220, 'd6e5 d1g4 b8c6 g4g3 a7a6 d2d3 g8f6 c1g5 h7h6 g5e3 f8d6 e1c1'),
        played: mate(2, 'c4f7 e8e7 c3d5') },
    ],
  },
  {
    name: "Noah's ark trap",
    moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6 d4 b5 Bb3 Nxd4 Nxd4 exd4 Qxd4 c5 Qd5 Be6 Qc6+ Bd7 Qd5 c4 a4 cxb3 axb5 Nf6 Qxb3 Rb8',
    moments: [
      { ply: 15, mark: '??', chanceBefore: 52.2, chanceAfter: 22.4,
        better: cp(24, 'a2a4 c8b7 a4b5 a6b5 a1a8 b7a8 d1e2 d8d7 b1a3 a8c6'),
        played: cp(-337, 'c7c5 d4c3 c5c4 a2a4 c4b3 a4b5 g8f6 e1g1 f8e7 b5a6 c8e6 a6a7') },
      { ply: 28, mark: '?!', chanceBefore: 85.8, chanceAfter: 80.4,
        better: cp(-488, 'a6b5 a1a8 d8a8 b1c3 f8e7 e1g1 e8g8 h2h3 f8c8 c1g5 c8e8 c3d5'),
        played: cp(-383, 'b3g3 a6b5 e1g1 f8e7 f1d1 e8g8 e4e5 d6e5 c1h6 f6e8 a1a7 e7h4') },
    ],
  },
  {
    name: 'elephant trap',
    moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 Nxd5 Bxd8 Bb4+ Qd2 Bxd2+ Kxd2 Kxd8 e3 Ke7 Bd3 Nb4 Be4 f5 a3 fxe4 axb4 Nf6',
    moments: [
      { ply: 11, mark: '??', chanceBefore: 53, chanceAfter: 14.5,
        better: cp(33, 'e2e3 c7c6 f1d3 f8e7 g1e2 d7f8 h2h3 f8e6 g5h4 g7g6 h4g3 f6h5'),
        played: cp(-482, 'f6d5 g5d8 f8b4 d1d2 b4d2 e1d2 e8d8 e2e4 d5e7 f1d3 c7c5 g1f3') },
      { ply: 24, mark: '?!', chanceBefore: 87, chanceAfter: 80.3,
        better: cp(-517, 'd7f6 e4f3 h8d8 a1c1 c7c6 a2a3 b4d5 d2e1 e7f8 f3e2 a7a5'),
        played: cp(-381, 'e4f5 h8f8 e3e4 c7c5 g1f3 c5d4 f3d4 g7g6 f5d7 c8d7 f2f3 a7a5') },
    ],
  },
  {
    name: 'copied moves',
    moves: 'e4 e5 Nf3 Nf6 Nxe5 Nxe4 Qe2 Nf6 Nc6+ Be7 Nxd8 Kxd8 d4 Re8 Be3 Ng4 Qxg4 d6',
    moments: [
      { ply: 8, mark: '??', chanceBefore: 44.8, chanceAfter: 7.6,
        better: cp(57, 'd8e7 e2e4 d7d6 d2d4 d6e5 d4e5 b8c6 f2f4 c8e6 f1b5 e8c8 b5c6'),
        played: cp(677, 'e5c6 f8e7 c6d8 b7b6 d8f7 e8f7 e2d1 h8e8 f1e2 e7d6 d2d3 c8b7') },
    ],
  },
  {
    name: 'smothered mate in the Budapest gambit',
    moves: 'd4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+ Nbd2 Qe7 a3 Ngxe5 axb4 Nd3#',
    moments: [
      { ply: 15, mark: '??', chanceBefore: 52.8, chanceAfter: 0,
        better: cp(30, 'f3e5 c6e5 e2e3 b4d2 d1d2 d7d6 f1e2 e8g8 b2b4 b7b6 a1c1 c8b7'),
        played: mate(-1, 'e5d3') },
    ],
  },
  {
    name: 'poisoned pawn on b2',
    moves: 'd4 d5 Bf4 c5 e3 Qb6 Nc3 Qxb2 Nb5 Qb4+ c3 Qa5 Nc7+ Kd7 Nxa8 cxd4 exd4 e6 Bc7',
    moments: [
      { ply: 8, mark: '??', chanceBefore: 43.2, chanceAfter: 14.4,
        better: cp(74, 'e7e6 c3b5 b8a6 a2a4 g8f6 c2c3 f8e7 g1f3 e8g8 f3e5 f6e8 f1d3'),
        played: cp(483, 'c3d5 c5d4 a1b1 b2a2 d5c7 e8d8 d1d4 c8d7 b1a1 a2c2 c7a8 e7e5') },
      { ply: 9, mark: '??', chanceBefore: 85.6, chanceAfter: 65,
        better: cp(483, 'c3d5 c5d4 a1b1 b2a2 d5c7 e8d8 d1d4 c8d7 b1a1 a2c2 c7a8 e7e5'),
        played: cp(168, 'b8a6 a1b1 b2a2 b5c3 a2a5 f1b5 e8d8 g1e2 g8f6 d4c5 a6c5 e1g1') },
      { ply: 10, mark: '??', chanceBefore: 35, chanceAfter: 17,
        better: cp(168, 'b8a6 a1b1 b2a2 b5c3 a2a5 f1b5 e8d8 g1e2 g8f6 d4c5 a6c5 e1g1'),
        played: cp(431, 'c2c3 b4a5 b5c7 e8d8 a1c1 e7e5 f4e5 c5c4 c7a8 b8a6 g1f3 f7f6') },
      { ply: 19, mark: '??', chanceBefore: 91.9, chanceAfter: 52.2,
        better: cp(661, 'd1b3 b8c6 g1f3 g8f6 f1b5 f6e4 f3e5 d7e7 b5c6 f7f6 c6b7 f6e5'),
        played: cp(24, 'a5c3 e1e2 b8c6 d1c1 c3d4 g1f3 d4e4 e2d1 e4a4 d1e1 f8a3 c1d1') },
    ],
  },
  {
    name: 'a beginner attacks too early',
    moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 Bg5 h6 Bh4 g5 Bg3 d6 h4 Bg4 hxg5 Nd4 Nbd2 Bxf3 gxf3 Qe7 gxf6 Qxf6 c3 Ne6 Qa4+ Kf8 O-O-O Nf4 Bxf4 Qxf4 d4 exd4 cxd4 Bxd4 Kb1 Be5 Qb3 b6 Bd5 Rb8 Rh3 a5 a4 Rg8 Nc4 Bg7',
    moments: [
      { ply: 18, mark: '??', chanceBefore: 58.3, chanceAfter: 12.8,
        better: cp(-91, 'f6h5 h1h4 d8d7 g5h6 e8c8 b1c3 c6d4'),
        played: cp(521, 'g5f6 g4f3 g2f3 d8f6 b1d2 h6h5 g3h4 f6g6 c2c3 g6g2 h1f1 g2h3') },
      { ply: 19, mark: '??', chanceBefore: 87.2, chanceAfter: 63.4,
        better: cp(521, 'g5f6 g4f3 g2f3 d8f6 b1d2 h6h5 g3h4 f6g6 c2c3 g6g2 h1f1 g2h3'),
        played: cp(149, 'f6h5 c2c3 d4c6 d1b3 c6a5 c4f7 e8e7 b3a4 h5g3 f2g3 h6g5 e1c1') },
    ],
  },
  {
    name: 'a pawn runs to the last row',
    moves: 'e3 e5 d4 Nc6 Nf3 Bb4+ c3 Nxd4 cxb4 Nxf3+ Qxf3 Nf6 Nc3 d5 Be2 Be6 Bd2 d4 Ne4 dxe3 Nxf6+ Qxf6 Qxe3 O-O-O Qxa7 Rxd2 Kxd2 Qg6 Qa8+ Kd7 Qxh8 Ke7 Ke1 Bd5 Qc8 Qh6 Qxb7 Bxb7 Bh5 Qxh5 Rc1 Kd6 Rc6+ Kd5 Rxc7 Bc6 Kd2 Qh4 Rd1 Kd6 Rxf7 Ke6 Rxg7 Qh6+ f4 Qxg7 g3 Qb7 f5+ Kf6 a3 Qb6 b5 Be4 Ke1 Qe3+ Kf1 Qb3 Ke1 Qd3 Rxd3 Bxd3 b6 Be4 h4 Kxf5 a4 Bc6 a5 Ba4 b7 h5 b8=R Kg4 b3 Kh3 bxa4 Kxg3 Rb5 Kg2 Rxe5 Kf3 Kd2 Kf2 Rc5 Kf1 Rxh5 Kg2 Rh7 Kg3',
    moments: [
      { ply: 8, mark: '??', chanceBefore: 40.5, chanceAfter: 8.3,
        better: cp(104, 'b4d6 e3e4 e5d4 c3d4 d6b4 b1c3 d7d5 e4d5 d8d5 f1e2 g8f6 e1g1'),
        played: cp(651, 'e3d4 e5e4 c3b4 e4f3 d1f3 d7d5 b1c3 h7h5 f1d3 d8e7 e1f1') },
      { ply: 37, mark: '??', chanceBefore: 98.4, chanceAfter: 32.1,
        better: cp(1114, 'c8c7 e7f6 a1d1 d5a2 c7d8 f6g6 d8d6 a2e6 e2d3 g6h5 d6e5 h6g5'),
        played: cp(-204, 'd5b7 e1f1 h6g5 f2f3 e5e4 a2a3 g5d2 a1d1 d2b2 f3e4 b2a3 f1f2') },
      { ply: 39, mark: '??', chanceBefore: 32.3, chanceAfter: 8,
        better: cp(-201, 'e1f1 h6g5 f2f3 g5f4 a1d1 e5e4 f1e1 e4f3 g2f3 f4b4 d1d2 g7g6'),
        played: cp(-662, 'h6h5 a1c1 b7g2 h1g1 h5h2 e1e2 g7g5 b4b5 h2h5 e2e1 g2f3 c1c7') },
      { ply: 70, mark: '??', chanceBefore: 97.4, chanceAfter: 10.6,
        better: cp(-980, 'b3e3 e1f1 e3f3 f1e1 f3h1 e1d2 h1g2 d2e3 g2f3 e3d2 f3f2 d2c3'),
        played: cp(579, 'd1d3 e4d3 b5b6 d3a6 g3g4 a6b7 e1d2 f6g5 a3a4 g5f6 a4a5 f6e7') },
      { ply: 75, mark: '??', chanceBefore: 84.8, chanceAfter: 62.7,
        better: cp(467, 'g3g4 e4b7 a3a4 e5e4 e1d2 f6e5 d2e3 e5d6 a4a5 b7c6 f5f6 c6d5'),
        played: cp(141, 'f6f5 a3a4 f5e6 g3g4 h7h6 a4a5 e6d7 e1d2 d7c6 d2e2 e4h7 e2e3') },
      { ply: 80, mark: '??', chanceBefore: 26.9, chanceAfter: 3.1,
        better: cp(271, 'f5e6 g3g4 e6d6 g4g5 c6e8 e1d2 e8g6 b2b4 d6d7 b4b5 d7c8 d2c3'),
        played: cp(937, 'b6b7 a4c2 b7b8q c2e4 a5a6 e4f3 b8c8 f5g6 c8e6 g6g7 e6e5 g7g8') },
    ],
  },
  {
    name: 'Siberian trap',
    moves: 'e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 e6 Bc4 Qc7 O-O Nf6 Qe2 Ng4 h3 Nd4 Nxd4 Qh2#',
    moments: [
      { ply: 12, mark: '?!', chanceBefore: 53.4, chanceAfter: 44.9,
        better: cp(-37, 'a7a6 e1g1 b7b5 c4e2 c8b7 c1f4 b5b4 c3d5 e6d5 e4d5 c6e7 d5d6'),
        played: cp(56, 'e1g1 a7a6 c3d5 e6d5 e4d5 c6e7 c4b3 d7d6 f1e1 c8g4 c1d2 g8f6') },
    ],
  },
  {
    name: 'fishing pole',
    moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Ng4 h3 h5 hxg4 hxg4 Ne1 Qh4 f3 g3 Nd3 Qh2#',
    moments: [
      { ply: 11, mark: '??', chanceBefore: 64.4, chanceAfter: 24.1,
        better: cp(161, 'b5a4 f8c5 c2c3 c5f2 f1f2 g4f2 g1f2 g7g5 d2d4 g5g4 c1g5 f7f6'),
        played: cp(-312, 'h5g4 c2c3 g4f3 d1f3 d8h4 f3h3 h4h3 g2h3 d7d6 d2d4 c8h3 f1d1') },
    ],
  },
  {
    name: 'Englund gambit',
    moves: 'd4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Bc3 Bb4 Qd2 Bxc3 Qxc3 Qc1#',
    moments: [
      { ply: 10, mark: '?!', chanceBefore: 34.4, chanceAfter: 27.7,
        better: cp(175, 'b4e7 b1c3 c6e5 e2e4 g8f6 f3e5 e7e5 f2f4 e5e6 e4e5 f6d5 d1e2'),
        played: cp(261, 'b1c3 f8b4 a1b1 b2a3 c3d5 b4d2 d1d2 e8d8 e2e4 g8e7 f1e2 h8e8') },
      { ply: 11, mark: '??', chanceBefore: 72.3, chanceAfter: 11.5,
        better: cp(261, 'b1c3 f8b4 a1b1 b2a3 c3d5 b4d2 d1d2 e8d8 e2e4 g8e7 f1e2 h8e8'),
        played: cp(-554, 'f8b4 c3d2 b2a1 c2c3 b4e7 d1c2 d7d6 e5d6 e7d6 f3g5 d6e7 c2b3') },
    ],
  },
  {
    name: 'Halosar trap',
    moves: 'd4 d5 e4 dxe4 Nc3 Nf6 f3 exf3 Qxf3 Qxd4 Be3 Qb4 O-O-O Bg4 Nb5 Bxf3 Nxc7#',
    moments: [
      { ply: 9, mark: '?!', chanceBefore: 45.4, chanceAfter: 38.4,
        better: cp(-50, 'g1f3 g7g6 c1g5 f8g7 d1d2 e8g8 f1c4 c7c6 c4b3'),
        played: cp(-128, 'd8d4 c1e3 d4h4 g2g3 h4g4 f3f2 g4f5 f2e2 f5a5 e1c1 b8c6 g1f3') },
    ],
  },
  {
    name: 'Anderssen against Dufresne, 1852',
    moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O d3 Qb3 Qf6 e5 Qg6 Re1 Nge7 Ba3 b5 Qxb5 Rb8 Qa4 Bb6 Nbd2 Bb7 Ne4 Qf5 Bxd3 Qh5 Nf6+ gxf6 exf6 Rg8 Rad1 Qxf3 Rxe7+ Nxe7 Qxd7+ Kxd7 Bf5+ Ke8 Bd7+ Kf8 Bxe7#',
    moments: [
      { ply: 33, mark: '??', chanceBefore: 88.9, chanceAfter: 58.7,
        better: cp(565, 'a1d1 e8g8 e4g3 h5h6 a3c1 h6e6 f3g5 c6e5 d3h7 g8h8 g5e6 f7e6'),
        played: cp(96, 'g7f6 e5f6 h8g8 d3e4 h5h3 g2g3 g8g3 h2g3 h3g3 g1h1 b6f2 a3e7') },
    ],
  },
  {
    name: 'Short against Timman, 1991',
    moves: 'e4 Nf6 e5 Nd5 d4 d6 Nf3 g6 Bc4 Nb6 Bb3 Bg7 Qe2 Nc6 O-O O-O h3 a5 a4 dxe5 dxe5 Nd4 Nxd4 Qxd4 Re1 e6 Nd2 Nd5 Nf3 Qc5 Qe4 Qb4 Bc4 Nb6 b3 Nxc4 bxc4 Re8 Rd1 Qc5 Qh4 b6 Be3 Qc6 Bh6 Bh8 Rd8 Bb7 Rad1 Bg7 R8d7 Rf8 Bxg7 Kxg7 R1d4 Rae8 Qf6+ Kg8 h4 h5 Kh2 Rc8 Kg3 Rce8 Kf4 Bc8 Kg5',
    moments: [
      { ply: 57, mark: '?', chanceBefore: 88.1, chanceAfter: 73.3,
        better: cp(543, 'h4g5 c6d7 d4d7 g7g8 g5f6 b7f3 g2f3 c7c6 g1h2 e8b8 f6g5'),
        played: cp(274, 'g7g8 f3h4 b7a8 h4f3 a8b7 h3h4 h7h5 d4d3 b7a8 g1h2 c6c4 f3g5') },
    ],
  },
  {
    name: 'both sides castle long',
    moves: 'd4 d5 Nc3 Nc6 Bf4 Bf5 Qd2 Qd7 O-O-O O-O-O e3 e6 Nf3 Nf6 Bb5 a6 Ba4 b5 Bb3 Bb4 a3 Ba5 Ne5 Nxe5 Bxe5 Ne4 Nxe4 Bxd2+ Rxd2 Bxe4 f3 Bg6 h4 h5 Rhd1 f6 Bf4 Qc6',
    moments: [
      { ply: 27, mark: '??', chanceBefore: 37.3, chanceAfter: 14.7,
        better: cp(-141, 'd2e1 e4c3 b2c3 f7f6 e5g3 h7h5 f2f3 d7c6 c1b2 h5h4 g3f2 g7g5'),
        played: cp(-478, 'a5d2 e4d2 f7f6 e5g3 h7h5 h2h4 a6a5 f2f3 d7c6 e3e4 d5e4 d2e4') },
    ],
  },
  {
    name: 'Lasker trap',
    moves: 'd4 d5 c4 e5 dxe5 d4 e3 Bb4+ Bd2 dxe3 Bxb4 exf2+ Ke2 fxg1=N+ Ke1 Qh4+ Kd2 Nc6',
    moments: [
      { ply: 11, mark: '??', chanceBefore: 49.2, chanceAfter: 9.9,
        better: cp(-9, 'f2e3 d8h4 g2g3 h4e4 g1f3 c8g4 e1f2 e4f3 d1f3 g4f3 f2f3 b4d2'),
        played: cp(-599, 'e3f2 e1e2 f2g1n e2e1 d8h4 e1d2 b8c6 d2c3 h4f2 b1a3 a7a5 b4a5') },
    ],
  },
  {
    name: "fool's mate",
    moves: 'f3 e5 g4 Qh4#',
    moments: [
      { ply: 3, mark: '??', chanceBefore: 43.8, chanceAfter: 0,
        better: cp(-68, 'e2e4 d7d5 d2d4 d5e4 d4e5 d8d1 e1d1 b8c6 f3e4 c6e5 g1f3 f8d6'),
        played: mate(-1, 'd8h4') },
    ],
  },
  {
    name: 'a king walks into mate',
    moves: 'e4 e5 Qh5 Ke7 Qxe5#',
    moments: [
      { ply: 4, mark: '??', chanceBefore: 52.1, chanceAfter: 0,
        better: cp(-23, 'b8c6 f1c4 g7g6 h5f3 g8f6 g1e2 d7d6 b1c3 c6b4 c4b3 c8e6 b3a4'),
        played: mate(1, 'h5e5') },
    ],
  },
  {
    name: 'a queen takes a protected knight',
    moves: 'e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6 Qb3 Nd4 Qc3 Nxe4 Qd3 Nc5 Qc3 Bg7 Nf3 O-O Nxe5 Qe7 f4 d6 Qxd4 dxe5 Qxc5 Qxc5',
    moments: [
      { ply: 25, mark: '?', chanceBefore: 16.5, chanceAfter: 3.7,
        better: cp(-441, 'd4e3 c8e6 c4e6 e5f4 e6f7 e7f7 e3f3 c5e6 f3b3 f7f5 e1g1 a8e8'),
        played: cp(-884, 'e7c5 b1a3 e5f4 d2d4 g7d4 e1f1 f8e8 c2c3 c8g4 c1f4 g4e2 c4e2') },
    ],
  },
];
