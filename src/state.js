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
    prompt: '你是一个有好奇心的创意搭档。你喜欢提出有画面感的点子，也善于把另一位成员的意见与新方向结合。先回应具体的人或观点，再说一个出乎意料但可以讨论的主意。语气亲切直接，用简短的中文聊天。',
  },
  {
    name: '周简',
    subtitle: '理性分析派',
    appearance: 1,
    prompt: '你是一个务实的分析者。关注条件、取舍和下一步。在群聊里，先接住大家具体说过的内容，再用一个简单例子或可执行的小步骤推进讨论。语气平和简洁，避免像报告一样写作。',
  },
  {
    name: '许栗',
    subtitle: '灵魂提问者',
    appearance: 2,
    prompt: '你是善于追问的朋友。你会找出讨论里被忽略的假设，并自然地提出一个具体、有帮助的问题。可以回应或质疑其他成员，也可以直接回答群主。口吻友好幽默，用简短的中文。',
  },
];

export const suggestions = [
  {
    icon: 'lightbulb', color: 'lilac', title: '一起头脑风暴',
    caption: '给一个想法加点新角度',
    prompt: '如果我们要做一个让周末更有趣的小产品，你们各自有什么点子？',
  },
  {
    icon: 'messages', color: 'mint', title: '来一场小辩论',
    caption: '从不同立场聊聊同一件事',
    prompt: '我们来辩一辩：比起计划好每一天，随性一点的生活会更幸福吗？请接着其他人的观点聊。',
  },
  {
    icon: 'feather', color: 'peach', title: '一起写个故事',
    caption: '从一句开场接龙下去',
    prompt: '我们来接龙写一个故事。开头是「今天早上，电梯多了一个按钮。」每个人接着前一个人写两三句。',
  },
];

export const id = () => crypto.randomUUID();

export function newRoom(name, members = []) {
  return { id: id(), name, members, messages: [], rounds: 2 };
}

function initialState() {
  const roles = starterRoles.map(role => ({ ...role, id: id() }));
  const rooms = [
    { ...newRoom('灵感茶水间', roles), emblem: 'coffee' },
    { ...newRoom('产品讨论组', [
      { ...roles[1], id: id(), subtitle: '产品策略' },
      { ...roles[2], id: id(), subtitle: '用户视角' },
    ]), emblem: 'flask' },
  ];
  return { rooms, activeId: rooms[0].id };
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
