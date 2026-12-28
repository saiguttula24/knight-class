/** How strong somebody is: their rating at the speed they play most */
export const mainRating = (speeds: { games?: number; rating?: number }[]): number | undefined =>
  speeds.sort((a, b) => (b.games ?? 0) - (a.games ?? 0))[0]?.rating;
