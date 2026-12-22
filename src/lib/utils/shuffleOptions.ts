// Randomizes the display order of answer options so the correct answer is not
// always in the same position. Grading compares option ids, never positions,
// so reordering on the client is safe.
export function shuffleArray<T>(items: readonly T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function shuffleQuestionOptions<Q extends { options: unknown }>(questions: readonly Q[]): Q[] {
  return questions.map((q) =>
    Array.isArray(q.options) ? { ...q, options: shuffleArray(q.options) } : q
  );
}

export const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
