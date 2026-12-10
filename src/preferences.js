export const preferenceLimit = 24;

export function normalizePreferences(entries) {
  const preferences = new Map();
  for (const item of Array.isArray(entries) ? entries : []) {
    if (typeof item?.topic !== 'string' || typeof item.text !== 'string') continue;
    const topic = item.topic.replace(/\s+/g, ' ').trim().slice(0, 32);
    const text = item.text.replace(/\s+/g, ' ').trim().slice(0, 180);
    if (!topic || !text) continue;
    preferences.delete(topic);
    preferences.set(topic, { topic, text });
  }
  return [...preferences.values()].slice(-preferenceLimit);
}

export function applyRememberedPreferences(preferences, decision, userText) {
  if (!userText || !decision) return preferences;
  const hasQuote = entry => typeof entry?.quote === 'string' && entry.quote.trim() && userText.includes(entry.quote);
  const forgotten = new Set((Array.isArray(decision.forget) ? decision.forget : []).filter(hasQuote).map(entry => entry.topic));
  const remembered = normalizePreferences((Array.isArray(decision.remember) ? decision.remember : []).filter(hasQuote));
  const updated = normalizePreferences([...preferences.filter(item => !forgotten.has(item.topic)), ...remembered]);
  return JSON.stringify(updated) === JSON.stringify(preferences) ? preferences : updated;
}

export function parsePreferenceLines(text) {
  return normalizePreferences(text.split('\n').map(line => {
    const separator = line.search(/[:：]/);
    return separator < 0 ? { topic: line, text: line } : { topic: line.slice(0, separator), text: line.slice(separator + 1) };
  }));
}

export function formatPreferenceLines(preferences) {
  return preferences.map(({ topic, text }) => topic === text ? text : `${topic}：${text}`).join('\n');
}
