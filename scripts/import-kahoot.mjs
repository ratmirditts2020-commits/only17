import fs from 'node:fs/promises';
import path from 'node:path';

const quizId = process.env.KAHOOT_QUIZ_ID || 'dbccd93f-48b6-4db1-b62a-5d43f16d4bf9';
const output = process.env.QUIZ_OUTPUT || 'only17-release/data/quiz.json';
const endpoint = `https://create.kahoot.it/rest/kahoots/${encodeURIComponent(quizId)}/card/?includeKahoot=true`;

function questionText(value) {
  if (typeof value === 'string') return value.trim();
  if (value && typeof value === 'object') {
    for (const key of ['text', 'value', 'plainText', 'title']) {
      if (typeof value[key] === 'string' && value[key].trim()) return value[key].trim();
    }
  }
  return '';
}
function choiceText(choice) {
  if (typeof choice === 'string') return choice.trim();
  if (choice && typeof choice === 'object') {
    for (const key of ['answer', 'answerText', 'text', 'value']) {
      if (typeof choice[key] === 'string' && choice[key].trim()) return choice[key].trim();
    }
  }
  return '';
}
function imageUrl(question) {
  const candidates = [
    question.imageUrl,
    question.image,
    question.media?.url,
    question.media?.image,
    question.image?.url
  ];
  const found = candidates.find(v => typeof v === 'string' && /^https?:\/\//i.test(v));
  return found || null;
}
function timeLimit(raw) {
  const rawTime = Number(raw.time ?? raw.timeLimit ?? 20000);
  const seconds = rawTime > 120 ? rawTime / 1000 : rawTime;
  return Math.max(5, Math.min(90, Math.round(seconds || 20)));
}

async function main() {
  const response = await fetch(endpoint, {
    headers: {
      accept: 'application/json',
      'user-agent': 'ONLY17-Kahoot-Quiz-Importer/1.0'
    },
    signal: AbortSignal.timeout(25000)
  });
  if (!response.ok) {
    const body = (await response.text()).slice(0, 500);
    throw new Error(`Kahoot API returned HTTP ${response.status}. ${body}`);
  }
  const payload = await response.json();
  const kahoot = payload.kahoot ?? payload;
  const rawQuestions = kahoot.questions;
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    throw new Error('Kahoot API response contains no questions. The quiz may be private, unavailable, or the API response format may have changed.');
  }

  const questions = [];
  const skippedContentBlocks = [];
  const unsupportedBlocks = [];

  rawQuestions.forEach((raw, index) => {
    const text = questionText(raw.question ?? raw.text ?? raw.title);
    const rawChoices = Array.isArray(raw.choices) ? raw.choices : [];
    const type = String(raw.type ?? '').toLowerCase();

    // Kahoot content slides are not answerable questions and are not part of the round sequence.
    if (!rawChoices.length && (type === 'content' || !text)) {
      skippedContentBlocks.push(index + 1);
      return;
    }
    if (!text || rawChoices.length < 2 || rawChoices.length > 4) {
      unsupportedBlocks.push({ question: index + 1, type: type || 'unknown', reason: 'Expected a question with 2–4 answer choices.' });
      return;
    }

    const answers = rawChoices.map(choiceText);
    if (answers.some(answer => !answer)) {
      unsupportedBlocks.push({ question: index + 1, type: type || 'unknown', reason: 'An answer choice has no readable text.' });
      return;
    }
    const correctIndices = rawChoices
      .map((choice, choiceIndex) => choice && typeof choice === 'object' && choice.correct === true ? choiceIndex : -1)
      .filter(choiceIndex => choiceIndex >= 0);

    if (correctIndices.length > 1) {
      unsupportedBlocks.push({ question: index + 1, type: type || 'unknown', reason: 'Multiple correct answers are not supported by this game version.' });
      return;
    }

    const scored = correctIndices.length === 1;
    if (!scored && !['poll', 'word_cloud', 'open_ended'].includes(type)) {
      unsupportedBlocks.push({ question: index + 1, type: type || 'unknown', reason: 'Could not identify exactly one correct answer.' });
      return;
    }

    questions.push({
      text,
      answers,
      correctIndex: scored ? correctIndices[0] : null,
      scored,
      timeLimit: timeLimit(raw),
      ...(imageUrl(raw) ? { imageUrl: imageUrl(raw) } : {}),
      sourceBlock: index + 1
    });
  });

  if (unsupportedBlocks.length) {
    throw new Error(
      'Import stopped to avoid silently dropping or changing questions. Unsupported blocks: ' +
      JSON.stringify(unsupportedBlocks)
    );
  }
  if (!questions.length) throw new Error('No playable questions were found in the Kahoot.');
  if (questions.length > 80) throw new Error(`Found ${questions.length} questions; ONLY 17 currently supports up to 80.`);

  const result = {
    title: String(kahoot.title ?? payload.card?.title ?? 'ONLY 17').trim().slice(0, 70) || 'ONLY 17',
    source: {
      provider: 'Kahoot',
      quizId,
      shareUrl: `https://create.kahoot.it/share/only-17/${quizId}`,
      importedAt: new Date().toISOString(),
      apiEndpoint: endpoint
    },
    importSummary: {
      sourceBlocks: rawQuestions.length,
      importedQuestions: questions.length,
      skippedContentBlocks
    },
    questions
  };

  await fs.mkdir(path.dirname(output), { recursive: true });
  await fs.writeFile(output, JSON.stringify(result, null, 2) + '\n', 'utf8');
  console.log(`Imported ${questions.length} playable questions from Kahoot "${result.title}".`);
  console.log(`Skipped ${skippedContentBlocks.length} non-question content block(s).`);
  console.log(`Saved to ${output}`);
}

main().catch(error => {
  console.error(`Kahoot import failed: ${error.message}`);
  process.exitCode = 1;
});
