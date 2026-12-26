export function normalizeQuiz(input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.questions)) throw new Error('Нужен JSON с массивом questions.');
  if (input.questions.length < 1 || input.questions.length > 80) throw new Error('В викторине должно быть от 1 до 80 вопросов.');
  const questions = input.questions.map((q, i) => {
    const text = String(q.text ?? q.question ?? '').trim().slice(0, 300);
    const answers = Array.isArray(q.answers) ? q.answers.map(a => String(a).trim().slice(0, 160)) : [];
    const correctIndex = Number(q.correctIndex);
    if (!text || answers.length < 2 || answers.length > 4 || answers.some(a => !a) || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= answers.length) throw new Error(`Проверьте вопрос №${i + 1}: нужны текст, 2–4 ответа и correctIndex.`);
    const imageUrl = typeof q.imageUrl === 'string' && (q.imageUrl.startsWith('https://') || q.imageUrl.startsWith('http://')) ? q.imageUrl : null;
    return { text, answers, correctIndex, timeLimit: Math.max(5, Math.min(90, Number(q.timeLimit) || 20)), ...(imageUrl ? { imageUrl } : {}) };
  });
  return { title: String(input.title || 'ONLY 17').trim().slice(0, 70) || 'ONLY 17', questions };
}
export function scoreAnswer(correct, remainingMs, durationMs) {
  if (!correct) return 0;
  const speed = Math.max(0, Math.min(1, remainingMs / Math.max(1, durationMs)));
  return Math.round(500 + 500 * speed);
}
export function makePin(existing = new Set()) {
  for (let i = 0; i < 100; i++) {
    const pin = String(Math.floor(100000 + Math.random() * 900000));
    if (!existing.has(pin)) return pin;
  }
  throw new Error('Не удалось подобрать свободный PIN.');
}
