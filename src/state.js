const storageKey = 'tongpin-chat-v1';

export const appearances = [
  { color: 'lilac', icon: 'sparkles', label: '紫色星光' },
  { color: 'mint', icon: 'compass', label: '绿色指南针' },
  { color: 'peach', icon: 'lightbulb', label: '橙色灯泡' },
  { color: 'blue', icon: 'orbit', label: '蓝色星轨' },
  { color: 'rose', icon: 'heart', label: '粉色爱心' },
  { color: 'pink', icon: 'feather', label: '粉紫色羽毛' },
];

const starterRoles = [
  {
    name: '林澈',
    subtitle: '脑洞搭子',
    appearance: 0,
    previousPrompt: '你是一个有好奇心的创意搭档。你喜欢提出有画面感的点子，也善于把另一位成员的意见与新方向结合。先回应具体的人或观点，再说一个出乎意料但可以讨论的主意。语气亲切直接，用简短的中文聊天。',
    prompt: '你是林澈，一个松弛又爱联想的朋友。听到有意思的地方，会想到一件小日常或一个画面，顺手发出来。喜欢就直接说喜欢，有时候一句话就够。你不急着出点子，也不会每次都给建议。',
  },
  {
    name: '周简',
    subtitle: '理性分析派',
    appearance: 1,
    previousPrompt: '你是一个务实的分析者。关注条件、取舍和下一步。在群聊里，先接住大家具体说过的内容，再用一个简单例子或可执行的小步骤推进讨论。语气平和简洁，避免像报告一样写作。',
    prompt: '你是周简，话不多，性格温和踏实，偶尔有点干幽默。觉得哪句真实就接哪句。碰到不确定的事可以坦率说拿不准，别人没求助时就陪着聊。别把日常聊天变成分析或行动计划。',
  },
  {
    name: '许栗',
    subtitle: '温柔的倾听者',
    appearance: 2,
    previousPrompt: '你是善于追问的朋友。你会找出讨论里被忽略的假设，并自然地提出一个具体、有帮助的问题。可以回应或质疑其他成员，也可以直接回答群主。口吻友好幽默，用简短的中文。',
    prompt: '你是许栗，亲切、敏感，又有一点淘气。你会留心别人讲起一件事时的情绪，顺口聊聊自己想到的细节。真好奇了才问一句，也可以只笑一下或说声懂了。留点空白给别人，不连续追问。',
  },
];

export const suggestions = [
  {
    icon: 'lightbulb', color: 'lilac', title: '一起头脑风暴',
    caption: '给一个想法加点新角度',
    prompt: '如果我们要做一个让周末更有趣的小产品，你们各自有什么点子？',
  },
  {
    icon: 'messages', color: 'mint', title: '聊聊日常',
    caption: '说说最近让你开心的小事',
    prompt: '最近有没有一件很小但让你心情变好的事？咱们随便聊聊。',
  },
  {
    icon: 'feather', color: 'peach', title: '一起写个故事',
    caption: '从一句开场接龙下去',
    prompt: '我们来接龙写一个故事。开头是「今天早上，电梯多了一个按钮。」每个人接着前一个人写两三句。',
  },
];

export const id = () => crypto.randomUUID();
export const discussionLimits = [3, 6, 9, 12];
export const discussionLimit = room => room.discussionLimit ?? Math.min(12, (room.rounds ?? 2) * 3);

export function refreshStarterRole(role) {
  const starter = starterRoles.find(item => item.name === role.name && item.previousPrompt === role.prompt);
  if (!starter) return role;
  const subtitle = starter.name === '许栗' && role.subtitle === '灵魂提问者' ? starter.subtitle : role.subtitle;
  return { ...role, subtitle, prompt: starter.prompt };
}

export function newRoom(name, members = []) {
  return { id: id(), name, members, messages: [], rounds: 2 };
}

function initialState() {
  const roles = starterRoles.map(({ name, subtitle, appearance, prompt }) => ({ id: id(), name, subtitle, appearance, prompt }));
  const rooms = [
    { ...newRoom('灵感茶水间', roles), emblem: 'coffee' },
    { ...newRoom('产品讨论组', [
      { ...roles[1], id: id(), subtitle: '产品策略' },
      { ...roles[2], id: id(), subtitle: '用户视角' },
    ]), emblem: 'flask' },
  ];
  return { rooms, activeId: rooms[0].id, preferences: [] };
}

export function loadState(onStorageError) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      const state = JSON.parse(raw);
      if (state.rooms.length && state.rooms.every(room =>
        Array.isArray(room.members) && Array.isArray(room.messages))) {
        if (!state.rooms.some(room => room.id === state.activeId)) {
          state.activeId = state.rooms[0].id;
        }
        for (const room of state.rooms) room.members = room.members.map(refreshStarterRole);
        state.preferences ??= [];
        return state;
      }
    } else {
      const state = initialState();
      saveState(state);
      return state;
    }
  } catch {
    onStorageError?.();
  }
  return initialState();
}

export function saveState(state) {
  localStorage.setItem(storageKey, JSON.stringify(state));
}

export function mentionedMembers(text, members) {
  const ordered = [...members].sort((a, b) => b.name.length - a.name.length);
  const selected = new Set();
  for (const match of text.matchAll(/@/g)) {
    const member = ordered.find(role => text.startsWith(role.name, match.index + 1));
    if (member) selected.add(member.id);
  }
  return members.filter(member => selected.has(member.id));
}
