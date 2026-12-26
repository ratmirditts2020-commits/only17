import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeQuiz, scoreAnswer, makePin } from '../server-logic.js';

test('normalizes a quiz and clamps time limit', () => {
  const quiz = normalizeQuiz({ title: ' Demo ', questions: [{ text: 'Q?', answers: ['A', 'B'], correctIndex: 1, timeLimit: 999 }] });
  assert.equal(quiz.title, 'Demo');
  assert.equal(quiz.questions[0].timeLimit, 90);
});

test('rejects missing or invalid questions', () => {
  assert.throws(() => normalizeQuiz({ title: 'Empty', questions: [] }));
  assert.throws(() => normalizeQuiz({ title: 'Bad', questions: [{ text: 'Q', answers: ['A'], correctIndex: 0 }] }));
});

test('scores correct answers by remaining time and wrong answers zero', () => {
  assert.equal(scoreAnswer(true, 10000, 20000), 750);
  assert.equal(scoreAnswer(false, 10000, 20000), 0);
});

test('PIN generator creates six digits', () => {
  assert.match(makePin(new Set(['100000'])), /^\d{6}$/);
});
