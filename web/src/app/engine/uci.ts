import type { Evaluation } from '../../../../api/src/contract';

const INFO = /^info depth (\d+) .*\bscore (cp|mate) (-?\d+) (?!lowerbound|upperbound).*\bpv (.+)$/;

/** Reads 'info depth 12 … score cp 34 … pv e2e4 e7e5'. The engine counts from the side to move, we count from White's side. */
export function readInfo(line: string, fen: string): Evaluation | undefined {
  const [, depth, unit, amount, moves] = INFO.exec(line) ?? [];
  if (!depth) return undefined;
  const value = Number(amount) * (isWhiteToMove(fen) ? 1 : -1) || 0;
  return {
    score: unit === 'mate' ? { mate: value } : { cp: value },
    line: moves.trim().split(' '),
    depth: Number(depth),
  };
}

const isWhiteToMove = (fen: string) => fen.split(' ')[1] === 'w';
