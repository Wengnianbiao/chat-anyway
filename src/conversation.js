import { chooseTurn } from './deepseek.js';

export function planConversation(mode, { limit = 3, targets = [], userText = '' } = {}) {
  return { mode, limit: targets.length || limit, targets, userText, spoken: [], pending: null };
}

export async function nextTurn(connection, room, plan, preferences, signal) {
  if (plan.pending) return { member: room.members.find(member => member.id === plan.pending) };

  const target = plan.targets[plan.spoken.length];
  const last = room.messages.at(-1);
  const candidates = target
    ? room.members.filter(member => member.id === target)
    : room.members.filter(member => last?.kind !== 'assistant' || member.name !== last.name);
  if (!candidates.length) return { member: null };

  const canPause = !target && plan.spoken.length >= (plan.mode === 'discussion' ? 2 : 1);
  if (candidates.length === 1 && !canPause && !plan.userText) return { member: candidates[0] };
  return chooseTurn(connection, room, candidates, {
    canPause,
    mode: plan.mode,
    userText: plan.userText,
    preferences,
  }, signal);
}
