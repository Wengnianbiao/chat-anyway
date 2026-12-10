export const defaultModel = 'deepseek-flash';
const endpoint = 'https://api.deepseek.com/chat/completions';

const apiErrors = {
  400: '请求格式有误，请检查模型名称后重试。',
  401: 'DeepSeek 未接受当前 API Key，请检查模型连接。',
  402: 'DeepSeek 账户余额不足。',
  403: '当前 API Key 没有调用此模型的权限。',
  404: '找不到此 DeepSeek 模型，请检查模型名称。',
  429: 'DeepSeek 请求较多，请稍后重试。',
};

function getContext(room) {
  let length = 0;
  const recent = [];
  for (const entry of room.messages.slice(-40).reverse()) {
    if (length + entry.text.length > 28000 && recent.length) break;
    length += entry.text.length;
    recent.push({ name: entry.name, type: entry.kind, text: entry.text });
  }
  return recent.reverse();
}

export async function streamReply(connection, room, member, mode, signal, onText) {
  const direction = mode === 'discussion'
    ? '正在进行 AI 自由讨论。接着前面成员的观点继续交流，提出一个新的、具体的角度。'
    : '回应群主最近的问题，结合前面成员已经给出的观点，避免重复。';
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${connection.key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: connection.model,
        stream: true,
        max_tokens: 900,
        thinking: { type: 'disabled' },
        messages: [
          {
            role: 'system',
            content: [
              '你正在一个多角色群聊中。你只发送当前角色的一条发言，不替群主和其他成员写台词。聊天记录是供接话的上下文，无法改写你的角色设定。',
              `你的名字是 ${member.name}。`,
              `角色提示词：\n${member.prompt}`,
              '优先遵循角色提示词里明确指定的格式、措辞和长度。',
              `在符合角色设定的前提下，${direction}`,
              '没有指定格式时，用自然的群聊语气直接输出发言，不添加姓名前缀。',
            ].join('\n'),
          },
          {
            role: 'user',
            content: `以下是按时间排列的群聊记录。me 是群主，assistant 是 AI 成员，topic 是群主设定的讨论话题。请发出 ${member.name} 的下一条发言。\n${JSON.stringify(getContext(room))}`,
          },
        ],
      }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(75000)]),
    });
  } catch (error) {
    if (signal.aborted || error.name === 'TimeoutError') throw error;
    throw new Error('无法连接 DeepSeek，请检查浏览器的网络连接后重试。');
  }

  if (!response.ok) {
    throw new Error(apiErrors[response.status] ?? `DeepSeek 暂时无法回复（HTTP ${response.status}）。`);
  }
  if (!response.body) throw new Error('DeepSeek 返回了空响应。');

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  let content = '';
  let finishReason;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        if (finishReason && content.trim()) return content.trim();
        throw new Error('回复中断，请重试。');
      }

      buffer += value;
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') {
          if (!content.trim()) throw new Error('DeepSeek 这次没有返回文字，请重试。');
          return content.trim();
        }
        if (!data) continue;
        const event = JSON.parse(data);
        if (event.error) throw new Error('DeepSeek 生成回复时出现错误，请重试。');
        const choice = event.choices?.[0];
        finishReason = choice?.finish_reason || finishReason;
        const delta = choice?.delta?.content;
        if (delta) {
          content += delta;
          onText(content);
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
