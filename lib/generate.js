// Question generation: OpenAI when key present, else honest offline cloze draft.
function offlineQuestions(text, count, meta) {
  const sentences = (text || '').replace(/\s+/g, ' ').split(/(?<=[.!?।])\s+/)
    .map(s => s.trim()).filter(s => s.length >= 40 && s.length <= 260);
  const words = [...new Set((text || '').match(/[A-Za-z][a-zA-Z]{4,}/g) || [])];
  const qs = [];
  for (const s of sentences) {
    if (qs.length >= count) break;
    const candidates = (s.match(/[A-Za-z][a-zA-Z]{4,}/g) || []).filter(w => !/^(which|there|their|about|after|before|under|between|through|because)$/i.test(w));
    if (!candidates.length) continue;
    const answer = candidates.sort((a, b) => b.length - a.length)[0];
    const distractors = words.filter(w => w.toLowerCase() !== answer.toLowerCase()).slice(qs.length * 3, qs.length * 3 + 3);
    while (distractors.length < 3) distractors.push(['None of these', 'All of these', 'Cannot say'][distractors.length]);
    const options = [...distractors.slice(0, 3), answer].sort((a, b) => (a.length * 7 % 5) - (b.length * 7 % 5));
    qs.push({
      question: 'Fill in the blank: ' + s.replace(new RegExp(answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), '_____'),
      options, correctIndex: options.indexOf(answer),
      explanation: `The original text says "${answer}". (Practice question — verify before use.)`,
      subject: meta.subject || 'General', topic: meta.topic || 'From your material',
      difficulty: meta.difficulty || 'Mixed', sourcePage: null, verification: 'pending',
    });
  }
  return qs;
}
async function aiQuestions(text, count, meta) {
  const prompt = `Create exactly ${count} multiple-choice questions for ${meta.exam} exam, subject ${meta.subject}, topic ${meta.topic}, difficulty ${meta.difficulty}, language ${meta.language}. Base them ONLY on this study material:\n"""${(text || '').slice(0, 12000)}"""\nReturn ONLY JSON: {"questions":[{"question":"...","options":["a","b","c","d"],"correctIndex":0,"explanation":"...","subject":"...","topic":"...","difficulty":"...","sourcePage":null}]}`;
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${(process.env.OPENAI_API_KEY || '').trim().replace(/^["']|["']$/g, '')}` },
    body: JSON.stringify({ model: (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim() || 'gpt-4o-mini', temperature: 0.4, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] }),
  });
  if (!r.ok) throw new Error(`AI service error ${r.status}`);
  const data = await r.json();
  const parsed = JSON.parse(data.choices[0].message.content);
  return (parsed.questions || []).slice(0, count).map(q => ({ ...q, verification: 'pending' }));
}
module.exports = { offlineQuestions, aiQuestions };
