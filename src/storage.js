import { appearances, discussionLimits, id, refreshStarterRole } from './state.js';
import { normalizePreferences } from './preferences.js';

const draftPrefix = 'tongpin-draft-v1';
const unsaved = new Map();
const backupFormat = 'tongpin-workspace';
const appearancesCount = appearances.length;

function draftKey(roomId, roleId) {
  return roleId ? `${draftPrefix}:${roomId}:role:${roleId}` : `${draftPrefix}:${roomId}:message`;
}

export function readDraft(roomId, roleId) {
  const key = draftKey(roomId, roleId);
  if (unsaved.has(key)) return unsaved.get(key);

  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

export function writeDraft(roomId, roleId, value) {
  const key = draftKey(roomId, roleId);
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    unsaved.delete(key);
  } catch (error) {
    unsaved.set(key, value);
    throw error;
  }
}

function roomSnapshot(room) {
  return {
    room,
    draft: readDraft(room.id),
    roles: ['new', ...room.members.map(member => member.id)].flatMap(roleId => {
      const value = readDraft(room.id, roleId);
      return value ? [{ roleId, value }] : [];
    }),
  };
}

export function exportBackup(state) {
  return JSON.stringify({
    format: backupFormat,
    version: 1,
    groups: state.rooms.map(roomSnapshot),
    preferences: normalizePreferences(state.preferences),
  }, null, 2);
}

function check(condition) {
  if (!condition) throw new Error('这不是有效的同频备份，或备份文件不完整。');
}

const validId = value => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value);
const validAppearance = value => Number.isInteger(value) && value >= 0 && value < appearancesCount;

function roleFields(role) {
  check(role && [role.name, role.subtitle, role.prompt].every(value => typeof value === 'string'));
  check(validAppearance(role.appearance));
  const { name, subtitle, prompt, appearance } = role;
  return { name, subtitle, prompt, appearance };
}

function readGroup(group) {
  const room = group?.room;
  check(room && validId(room.id) && typeof room.name === 'string');
  check(Array.isArray(room.members) && Array.isArray(room.messages));
  check(Number.isInteger(room.rounds) && room.rounds >= 1 && room.rounds <= 5);
  check(room.discussionLimit === undefined || discussionLimits.includes(room.discussionLimit));
  const members = room.members.map(role => {
    const fields = roleFields(role);
    check(validId(role.id) && fields.name.trim() && fields.prompt.trim());
    return refreshStarterRole({ id: role.id, ...fields });
  });
  const memberIds = new Set(members.map(member => member.id));
  check(memberIds.size === members.length);

  const messages = room.messages.map(message => {
    check(message && validId(message.id));
    const { id, kind, name, text, appearance, at, interrupted } = message;
    check(['topic', 'me', 'assistant'].includes(kind));
    check(typeof name === 'string' && typeof text === 'string' && Number.isFinite(at));
    check(kind !== 'assistant' || validAppearance(appearance));
    return { id, kind, name, text, appearance, at, interrupted: interrupted || undefined };
  });

  check(group.draft === null || typeof group.draft === 'string');
  check(Array.isArray(group.roles));
  const roles = group.roles.map(draft => {
    check(draft && (draft.roleId === 'new' || memberIds.has(draft.roleId)));
    return { roleId: draft.roleId, value: roleFields(draft.value) };
  });
  check(new Set(roles.map(draft => draft.roleId)).size === roles.length);
  const emblem = ['coffee', 'flask', 'messages'].includes(room.emblem) ? room.emblem : undefined;

  return {
    room: { id: room.id, name: room.name, members, messages, rounds: room.rounds, discussionLimit: room.discussionLimit, emblem },
    draft: group.draft,
    roles,
  };
}

export function importBackup(text, state) {
  let backup;
  try {
    backup = JSON.parse(text);
  } catch {
    check(false);
  }
  check(backup?.format === backupFormat && backup.version === 1);
  check(Array.isArray(backup.groups) && backup.groups.length > 0);
  const groups = backup.groups.map(readGroup);
  check(new Set(groups.map(group => group.room.id)).size === groups.length);

  const existingById = new Map(state.rooms.map(room => [room.id, room]));
  const additions = groups.flatMap(group => {
    const existing = existingById.get(group.room.id);
    if (!existing) return [group];
    if (JSON.stringify(readGroup(roomSnapshot(existing))) === JSON.stringify(group)) return [];
    return [{ ...group, room: { ...group.room, id: id(), name: `${group.room.name}（备份）` } }];
  });
  const existingTopics = new Set(state.preferences.map(({ topic }) => topic));
  const preferences = normalizePreferences([
    ...normalizePreferences(backup.preferences).filter(({ topic }) => !existingTopics.has(topic)),
    ...state.preferences,
  ]);
  return { groups: additions, preferences };
}
