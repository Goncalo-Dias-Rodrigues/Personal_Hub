export function getMusicRatingColorClass(rating: number): string {
  if (rating <= 2.5) return 'text-red-400';
  if (rating <= 5) return 'text-orange-400';
  if (rating <= 7.5) return 'text-sky-400';
  return 'text-green-400';
}
