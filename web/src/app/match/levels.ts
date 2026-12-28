export type Level = 'easy' | 'medium' | 'strong';
export const LEVELS: { level: Level; name: string; rating: number }[] = [
  { level: 'easy', name: 'Easy', rating: 200 },
  { level: 'medium', name: 'Medium', rating: 1000 },
  { level: 'strong', name: 'Strong', rating: 1700 },
];
