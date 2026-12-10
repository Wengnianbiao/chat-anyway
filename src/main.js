import MarkdownIt from 'markdown-it';
import { nextTurn, planConversation } from './conversation.js';
import { defaultModel, streamReply } from './deepseek.js';
import { clearModelConnection, loadModelConnection, saveModelConnection } from './model-connection.js';
import { applyRememberedPreferences, formatPreferenceLines, normalizePreferences, parsePreferenceLines } from './preferences.js';
import { appearances, discussionLimit, discussionLimits, id, loadState, mentionedMembers, newRoom, saveState, suggestions } from './state.js';
import { exportBackup, importBackup, readDraft, writeDraft } from './storage.js';
import { avatar, escape, icon, iconButton } from './ui.js';
import './style.css';

const markdown = new MarkdownIt({ breaks: true, linkify: true }).disable('image');
const linkOpen = markdown.renderer.rules.link_open;
markdown.renderer.rules.link_open = (tokens, index, options, environment, self) => {
  tokens[index].attrSet('target', '_blank');
  tokens[index].attrSet('rel', 'noopener noreferrer');
  return linkOpen
    ? linkOpen(tokens, index, options, environment, self)
    : self.renderToken(tokens, index, options);
};

const config = document.querySelector('#local-deepseek');
const localConnection = config ? JSON.parse(config.textContent) : { key: '', model: defaultModel };
config?.remove();
const savedConnection = loadModelConnection();
let connection = savedConnection?.connection ?? localConnection;
let connectionScope = savedConnection?.scope ?? 'page';
let verified = false;
let storageFailed = false;
const state = loadState(() => { storageFailed = true; });
state.preferences = normalizePreferences(state.preferences);
const errors = new Map();
let job = null;
let floatingToast;
let mentionStart = -1;
let drawer = '';
let followsLatest = true;
const phoneLayout = matchMedia('(max-width: 700px), (max-width: 950px) and (pointer: coarse)');
const overlayMembers = matchMedia('(max-width: 1060px)');

const app = document.querySelector('#app');
app.innerHTML = `
  <aside class="sidebar" id="sidebar" aria-label="群聊列表">
    <div class="brand">
      <div class="brand-mark">${icon('messages')}</div>
      <div><h1>同频</h1><p>AI 群聊工作台</p></div>
      ${iconButton('close-drawer', 'x', '关闭群聊列表', 'mobile-only sidebar-close')}
    </div>
    <button class="primary new-room" type="button" data-action="new-room">${icon('plus')} 新建群聊</button>
    <div class="room-list-label">我的群聊</div>
    <nav id="rooms"></nav>
    <div class="sidebar-bottom">
      <button type="button" class="connection" id="connection" data-action="connection"></button>
      <button type="button" class="connection" data-action="preferences">
        <span class="connection-icon">${icon('heart')}</span>
        <span class="connection-info"><strong>我的偏好</strong><small id="preference-summary"></small></span>
        ${icon('chevronRight')}
      </button>
      <button type="button" class="connection profile" data-action="local-data">
        <span class="connection-icon">${icon('database')}</span>
        <span class="connection-info"><strong>本地数据</strong><small id="storage-status">${storageFailed ? '本地保存不可用' : '备份与恢复'}</small></span>
        ${icon('chevronRight')}
      </button>
    </div>
  </aside>

  <main class="conversation">
    <header class="conversation-header">
      <button type="button" class="icon-button mobile-only" id="rooms-toggle" data-action="rooms-drawer" aria-label="打开群聊列表" aria-controls="sidebar" aria-expanded="false">${icon('panelLeft')}</button>
      <div class="room-emblem" id="room-emblem"></div>
      <div class="room-heading">
        <h2 id="room-title"></h2>
        <p id="room-caption"></p>
      </div>
      <div class="header-actions">
        <button type="button" class="icon-button members-toggle" id="members-toggle" data-action="members-drawer" aria-controls="members" aria-expanded="true" title="显示或隐藏成员面板">${icon('panelRight')} 成员</button>
        <div class="menu-anchor">
          ${iconButton('room-menu', 'ellipsis', '群聊选项')}
          <div class="pop-menu" id="room-menu" hidden>
            <button type="button" data-action="rename-room">${icon('pencil')} 修改群名</button>
            <button type="button" data-action="delete-room" class="danger">${icon('trash')} 删除群聊</button>
          </div>
        </div>
      </div>
    </header>

    <div class="chat-scroll" id="chat-scroll" tabindex="0" aria-label="聊天记录">
      <div class="chat-content content-width" id="chat"></div>
    </div>

    <div class="compose-area">
      <div class="content-width">
        <button type="button" class="latest-button" id="latest-button" data-action="latest" hidden>${icon('chevronDown')} 回到最新</button>
        <div id="chat-error"></div>
        <form class="composer" id="composer">
          <textarea id="draft" rows="1" maxlength="6000" aria-label="消息" placeholder="聊点什么，或 @ 某个角色…"></textarea>
          <div class="compose-actions">
            <div class="mention-anchor">
              <button type="button" class="subtle-button" data-action="mention" id="mention-button" aria-label="提及角色" aria-expanded="false">${icon('at')} <span class="mention-label">提及角色</span></button>
              <div class="pop-menu mention-menu" id="mentions" hidden></div>
            </div>
            <button type="button" class="subtle-button quick-connect" id="quick-connect" data-action="connection" hidden>${icon('settings')} 连接模型</button>
            <button type="button" class="subtle-button stop-composer" data-action="stop" id="stop-composer" hidden>${icon('stop')} 停止回复</button>
            <button type="submit" class="send" title="发送消息" aria-label="发送消息">${icon('arrow')}</button>
          </div>
        </form>
        <div class="compose-hint"><kbd>Enter</kbd> 发送<span></span><kbd>Shift + Enter</kbd> 换行</div>
      </div>
    </div>
  </main>

  <aside class="members" id="members" aria-label="群成员及发言设置"></aside>
  <button type="button" class="scrim" data-action="close-drawer" aria-label="关闭浮层" tabindex="-1"></button>
  <div class="toast" id="toast" role="status" hidden></div>
  <div class="sr-only" id="announcement" role="status"></div>
  <dialog id="dialog" aria-labelledby="dialog-title"></dialog>
`;

const $ = selector => document.querySelector(selector);
const scroll = $('#chat-scroll');
const draft = $('#draft');
const composer = $('#composer');
const dialog = $('#dialog');
const mentionMenu = $('#mentions');
const roomMenu = $('#room-menu');
const sidebar = $('#sidebar');
const membersPanel = $('#members');
const conversation = $('.conversation');
const latestButton = $('#latest-button');
const room = () => state.rooms.find(group => group.id === state.activeId);

function persist() {
  try {
    saveState(state);
    return true;
  } catch {
    showStorageError();
    return false;
  }
}

function showStorageError() {
  if (!storageFailed) toast('浏览器未能保存，请从「本地数据」导出备份。');
  storageFailed = true;
  $('#storage-status').textContent = '本地保存不可用';
  const note = $('#storage-note');
  if (note) note.textContent = '当前浏览器未能保存数据。离开前可导出备份。';
  const draftNote = $('#role-draft-note');
  if (draftNote) draftNote.textContent = '当前浏览器未能保存草稿。离开前可从「本地数据」导出。';
}

function persistDraft(roomId, roleId, value) {
  try {
    writeDraft(roomId, roleId, value);
  } catch {
    showStorageError();
  }
}

function toast(text) {
  const element = $('#toast');
  clearTimeout(floatingToast);
  element.textContent = text;
  element.hidden = false;
  floatingToast = setTimeout(() => { element.hidden = true; }, 3300);
}

function roomGlyph(group, index = state.rooms.indexOf(group)) {
  return group.emblem ?? (index === 0 ? 'coffee' : 'flask');
}

function renderRooms() {
  $('#rooms').innerHTML = state.rooms.map((group, index) => `
    <button type="button" class="room-row ${group.id === state.activeId ? 'selected' : ''}"
      data-action="switch-room" data-id="${escape(group.id)}" ${group.id === state.activeId ? 'aria-current="page"' : ''}>
      <span class="room-tile">${icon(roomGlyph(group, index))}</span>
      <span class="room-row-label"><strong>${escape(group.name)}</strong><small>${group.members.length} 位 AI 角色</small></span>
    </button>
  `).join('');
  const current = room();
  $('#room-emblem').innerHTML = icon(roomGlyph(current));
  $('#room-title').textContent = current.name;
  $('#room-caption').textContent = `你与 ${current.members.length} 位 AI 角色`;
}

function renderConnection() {
  const label = verified ? '已连接' : connection.key ? '已配置' : '待配置';
  $('#quick-connect').hidden = Boolean(connection.key);
  $('#connection').innerHTML = `
    <span class="connection-icon">${icon('settings')}</span>
    <span class="connection-info"><strong>模型连接</strong><small class="connection-state">
      <i class="${connection.key ? 'ready' : ''}"></i>DeepSeek · ${label}
    </small></span>
    ${icon('chevronRight')}
  `;
}

function renderPreferences() {
  $('#preference-summary').textContent = state.preferences.length ? `已记住 ${state.preferences.length} 条` : '记住你的聊天口味';
}

function renderMembers() {
  const current = room();
  $('#members').innerHTML = `
    <div class="panel-heading">
      <h2>群成员 <span>${current.members.length + 1}</span></h2>
      ${iconButton('close-drawer', 'x', '关闭成员面板', 'mobile-only')}
    </div>
    <div class="members-body">
      <div class="member-list">
        <div class="member-row self">
          ${avatar('me')} <span class="member-info"><strong>我</strong><small>群主</small></span>
          <span class="self-tag">你</span>
        </div>
        ${current.members.map(member => `
          <button type="button" class="member-row" data-action="edit-role" data-id="${escape(member.id)}"
            title="编辑 ${escape(member.name)} 的角色">
            ${avatar(member.appearance)}
            <span class="member-info"><strong>${escape(member.name)}</strong><small>${escape(member.subtitle || '自定义角色')}</small></span>
            <span class="edit-role-icon">${icon('pencil')}</span>
          </button>
        `).join('')}
      </div>
      <button type="button" class="add-role" data-action="add-role">${icon('plus')} 添加 AI 角色</button>
      <section class="discussion">
        <h3>${icon('sparkles')} AI 自由讨论</h3>
        <p>谁有话想说就接一句，你可以随时加入。</p>
        <label class="discussion-limit">
          <span>发言上限</span>
          <span class="select-wrap">
            <select id="discussion-limit" aria-label="发言上限">
              ${discussionLimits.map(limit => `<option value="${limit}" ${discussionLimit(current) === limit ? 'selected' : ''}>${limit} 条</option>`).join('')}
            </select>
            ${icon('chevronDown')}
          </span>
        </label>
        <button type="button" class="discussion-button" id="discussion-button" data-action="discuss"></button>
        <p class="discussion-note" id="discussion-note"></p>
      </section>
    </div>
  `;
  updateControls();
}

function welcome() {
  return `
    <section class="welcome">
      <div class="welcome-copy">
        <div class="welcome-icon">${icon('messages')}</div>
        <h3>今天聊点什么？</h3>
        <p>和不同的 AI 角色聊聊。<br>从一个你感兴趣的话题开始。</p>
      </div>
      <img class="welcome-art" src="${import.meta.env.BASE_URL}chat-bubbles.png" alt="" width="744" height="590" />
    </section>
    <section class="suggestions" aria-label="话题灵感">
      <h3>试试这些话题</h3>
      <div class="suggestion-grid">
        ${suggestions.map((suggestion, index) => `
          <button type="button" class="suggestion" data-action="suggestion" data-id="${index}">
            <span class="suggestion-icon tone-${suggestion.color}">${icon(suggestion.icon)}</span>
            <strong>${suggestion.title}</strong>
            <small>${suggestion.caption}</small>
          </button>
        `).join('')}
      </div>
    </section>
  `;
}

function renderMessage(message, live = false) {
  if (message.kind === 'topic') {
    return `<div class="topic-note">${icon('sparkles')}<span><b>讨论话题</b> ${escape(message.text)}</span></div>`;
  }
  const self = message.kind === 'me';
  const tone = self ? 'me' : (appearances[message.appearance] ?? appearances[0]).color;
  const timestamp = new Date(message.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  const body = live ? '<span class="typing" aria-label="正在回复"><i></i><i></i><i></i></span>'
    : self ? escape(message.text) : markdown.render(message.text);
  return `
    <article class="message tone-${tone} ${self ? 'message-self' : ''}" ${live ? 'id="live-message"' : ''}>
      ${avatar(self ? 'me' : message.appearance)}
      <div class="message-content">
        <header><strong>${escape(message.name)}</strong><time>${timestamp}</time></header>
        <div class="message-body ${self || live ? 'plain-text' : ''}">${body}</div>
        ${message.interrupted ? '<small class="interrupted">回复已停止</small>' : ''}
      </div>
    </article>
  `;
}

function atBottom() {
  return scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 100;
}

function syncLatestButton() {
  latestButton.hidden = !room().messages.length || atBottom();
}

function scrollToLatest() {
  followsLatest = true;
  scroll.scrollTop = scroll.scrollHeight;
  syncLatestButton();
}

function renderChat(forceBottom = false) {
  const pin = forceBottom || atBottom();
  const current = room();
  const activeJob = job?.roomId === current.id ? job : null;
  const live = activeJob?.live;
  const hasTranscript = current.messages.length > 0 || Boolean(live);
  $('#chat').innerHTML = hasTranscript
    ? `<div class="transcript">${current.messages.map(message => renderMessage(message)).join('')}${live ? renderMessage(live, true) : ''}</div>
      ${activeJob?.choosing ? '<p class="choosing-speaker"><span class="typing" aria-hidden="true"><i></i><i></i><i></i></span> 等一句接话</p>' : ''}`
    : welcome();
  if (live?.text) $('#live-message .message-body').textContent = live.text;
  if (!hasTranscript) scroll.scrollTop = 0;
  else if (pin) scrollToLatest();
  syncLatestButton();
}

function renderError() {
  const error = errors.get(room().id);
  $('#chat-error').innerHTML = error
    ? `<div class="chat-error" role="alert"><span>${escape(error.text)}</span><button type="button" data-action="retry">重试</button></div>`
    : '';
}

function updateControls() {
  const running = job?.roomId === room().id;
  const button = $('#discussion-button');
  if (button) {
    button.dataset.action = running ? 'stop' : 'discuss';
    button.innerHTML = running
      ? `${icon('stop')} ${job.mode === 'discussion' ? '停止讨论' : '停止回复'}`
      : `${icon('play')} 开始自由讨论`;
    button.disabled = !running && room().members.length < 2;
    $('#discussion-limit').disabled = running;
    $('#discussion-note').textContent = room().members.length < 2
      ? '添加至少 2 位 AI 角色后开始。'
      : '话题聊完会提前停下来。';
  }
  $('#stop-composer').hidden = !running;
  composer.querySelector('.send').disabled = !draft.value.trim();
}

function renderWorkspace() {
  renderRooms();
  renderMembers();
  renderConnection();
  renderPreferences();
  renderChat(true);
  renderError();
}

function setDraft(text, save = true) {
  draft.value = text;
  if (save) persistDraft(room().id, null, text || null);
  resizeDraft();
  updateControls();
}

function resizeDraft() {
  draft.style.height = 'auto';
  draft.style.height = `${draft.scrollHeight}px`;
}

function closeMentions() {
  mentionMenu.hidden = true;
  mentionStart = -1;
  $('#mention-button').setAttribute('aria-expanded', 'false');
}

function showMentions(query = '') {
  const matches = room().members.filter(member => member.name.toLowerCase().includes(query.toLowerCase()));
  mentionMenu.innerHTML = matches.length
    ? matches.map(member => `
      <button type="button" data-action="pick-mention" data-id="${escape(member.id)}">${avatar(member.appearance)} ${escape(member.name)}</button>
    `).join('')
    : '<span class="menu-empty">没有匹配的 AI 角色</span>';
  mentionMenu.hidden = false;
  $('#mention-button').setAttribute('aria-expanded', 'true');
}

function insertMention(member) {
  if (!member) return;
  const end = draft.selectionStart;
  const start = mentionStart < 0 ? end : mentionStart;
  const before = draft.value.slice(0, start);
  const prefix = before && !/\s$/.test(before) ? ' ' : '';
  const next = `${before}${prefix}@${member.name} `;
  setDraft(next + draft.value.slice(end));
  closeMentions();
  draft.focus();
  draft.setSelectionRange(next.length, next.length);
}

function inputChanged() {
  persistDraft(room().id, null, draft.value || null);
  resizeDraft();
  updateControls();
  const before = draft.value.slice(0, draft.selectionStart);
  const match = before.match(/(?:^|\s|[，、。！？])@([^@\s]{0,24})$/u);
  if (match) {
    mentionStart = before.lastIndexOf('@');
    showMentions(match[1]);
  } else {
    closeMentions();
  }
}

function setDrawer(next, focus = true) {
  const previous = drawer;
  drawer = next;
  app.dataset.drawer = drawer;
  const membersVisible = overlayMembers.matches ? drawer === 'members' : !app.classList.contains('members-collapsed');
  sidebar.inert = drawer === 'members' || (phoneLayout.matches && drawer !== 'rooms');
  membersPanel.inert = drawer === 'rooms' || !membersVisible;
  conversation.inert = Boolean(drawer);
  $('#rooms-toggle').setAttribute('aria-expanded', String(drawer === 'rooms'));
  $('#members-toggle').setAttribute('aria-expanded', String(membersVisible));
  if (focus && next !== previous && !dialog.open) {
    const panel = next === 'rooms' ? sidebar : next === 'members' ? membersPanel : null;
    const target = panel?.querySelector('[data-action="close-drawer"]')
      ?? (previous === 'rooms' ? $('#rooms-toggle') : $('#members-toggle'));
    target.focus({ preventScroll: true });
  }
}

function switchRoom(roomId) {
  let saved = true;
  if (roomId !== state.activeId) {
    stopJob();
    state.activeId = roomId;
    saved = persist();
    closeMentions();
    setDraft(readDraft(roomId) ?? '', false);
    renderWorkspace();
  }
  setDrawer('');
  return saved;
}

function openDialog(title, fields, { submit = '保存', cancel = '取消', onSubmit, danger = false } = {}) {
  if (dialog.open) dialog.close();
  dialog.innerHTML = `
    <form class="dialog-form">
      <div class="dialog-heading"><h2 id="dialog-title">${title}</h2>${iconButton('cancel-dialog', 'x', '关闭')}</div>
      <div class="dialog-fields">${fields}</div>
      <p class="form-error" role="alert" hidden></p>
      <div class="dialog-actions">
        <button type="button" class="secondary" data-action="cancel-dialog">${cancel}</button>
        ${submit ? `<button type="submit" class="${danger ? 'danger-button' : 'primary'}">${submit}</button>` : ''}
      </div>
    </form>
  `;
  const form = dialog.querySelector('form');
  form.onsubmit = event => {
    event.preventDefault();
    const error = onSubmit?.(new FormData(form));
    if (error) {
      dialogError(form, error);
    } else {
      dialog.close();
    }
  };
  dialog.querySelectorAll('[data-action="cancel-dialog"]').forEach(button => {
    button.onclick = () => dialog.close();
  });
  const isPhone = phoneLayout.matches;
  if (isPhone) form.querySelector('[autofocus]')?.removeAttribute('autofocus');
  dialog.showModal();
  if (isPhone) {
    const heading = form.querySelector('h2');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  return form;
}

function dialogError(form, text) {
  const target = form.querySelector('.form-error');
  target.textContent = text;
  target.hidden = !text;
}

function roomDialog(existing) {
  openDialog(existing ? '修改群名' : '新建群聊', `
    <label class="field">群聊名称<input name="name" maxlength="32" required autofocus
      value="${escape(existing?.name)}" placeholder="例如：周末灵感小组" /></label>
  `, {
    submit: existing ? '保存' : '创建群聊',
    onSubmit(data) {
      const name = data.get('name').trim();
      if (!name) return '请输入群聊名称。';
      if (existing) {
        existing.name = name;
        persist();
        renderRooms();
      } else {
        const group = newRoom(name);
        group.emblem = 'messages';
        state.rooms.unshift(group);
        switchRoom(group.id);
        if (overlayMembers.matches) setDrawer('members');
        else {
          app.classList.remove('members-collapsed');
          setDrawer('', false);
        }
        toast('群聊已创建，可以添加 AI 角色了。');
      }
    },
  });
}

function deleteRoomDialog() {
  const current = room();
  openDialog('删除群聊', `<p class="dialog-description">删除「${escape(current.name)}」及这个群聊的全部聊天记录？</p>`, {
    submit: '删除群聊',
    danger: true,
    onSubmit() {
      stopJob();
      state.rooms = state.rooms.filter(group => group.id !== current.id);
      errors.delete(current.id);
      if (!state.rooms.length) state.rooms.push(newRoom('新群聊'));
      if (switchRoom(state.rooms[0].id)) {
        persistDraft(current.id, null, null);
        persistDraft(current.id, 'new', null);
        for (const member of current.members) persistDraft(current.id, member.id, null);
      }
    },
  });
}

function roleDialog(existing) {
  const current = room();
  const draftId = existing?.id ?? 'new';
  const values = readDraft(current.id, draftId) ?? existing;
  const chosen = values?.appearance ?? current.members.length % appearances.length;
  const form = openDialog(existing ? '编辑 AI 角色' : '添加 AI 角色', `
    <fieldset class="avatar-picker">
      <legend>角色头像</legend>
      ${appearances.map((appearance, index) => `
        <label title="${appearance.label}"><input type="radio" name="appearance" value="${index}"
          aria-label="${appearance.label}" ${chosen === index ? 'checked' : ''}> ${avatar(index)}</label>
      `).join('')}
    </fieldset>
    <label class="field">角色名称<input name="name" maxlength="24" required autofocus
      value="${escape(values?.name)}" placeholder="例如：小满"></label>
    <label class="field">角色简介 <span class="optional">选填</span><input name="subtitle" maxlength="36"
      value="${escape(values?.subtitle)}" placeholder="例如：擅长提问的设计师"></label>
    <label class="field">角色提示词<textarea name="prompt" rows="5" maxlength="8000" required
      placeholder="描述角色的身份、观点和说话方式。">${escape(values?.prompt)}</textarea></label>
    <p class="draft-note" id="role-draft-note">${storageFailed
      ? '当前浏览器未能保存草稿。离开前可从「本地数据」导出。'
      : `编辑草稿保存在此浏览器。${existing ? '点击保存后，新提示词才会生效。' : '点击加入后，角色才会出现在群里。'}`}</p>
    ${existing ? `<button class="text-danger" type="button" data-action="remove-role">${icon('trash')} 移出群聊</button>` : ''}
  `, {
    submit: existing ? '保存角色' : '加入群聊',
    cancel: '关闭',
    onSubmit(data) {
      const name = data.get('name').trim();
      const prompt = data.get('prompt').trim();
      if (!name || !prompt) return '请填写角色名称和提示词。';
      if (name.includes('@')) return '角色名称不能包含 @。';
      if (current.members.some(member => member.id !== existing?.id && member.name === name)) {
        return '群里已经有同名角色，请换个名字。';
      }
      stopJob();
      const fields = { name, prompt, subtitle: data.get('subtitle').trim(), appearance: Number(data.get('appearance')) };
      if (existing) Object.assign(existing, fields);
      else current.members.push({ ...fields, id: id() });
      if (persist()) persistDraft(current.id, draftId, null);
      renderRooms();
      renderMembers();
    },
  });
  form.addEventListener('input', () => {
    const data = new FormData(form);
    persistDraft(current.id, draftId, {
      name: data.get('name'),
      subtitle: data.get('subtitle'),
      prompt: data.get('prompt'),
      appearance: Number(data.get('appearance')),
    });
  });
  if (existing) {
    dialog.querySelector('[data-action="remove-role"]').onclick = () => {
      stopJob();
      current.members = current.members.filter(member => member.id !== existing.id);
      if (persist()) persistDraft(current.id, draftId, null);
      renderRooms();
      renderMembers();
      dialog.close();
    };
  }
}

function dataDialog() {
  const form = openDialog('本地数据', `
    <p class="dialog-description" id="storage-note">${storageFailed
      ? '当前浏览器未能保存数据。离开前可导出备份。'
      : '群聊、角色提示词和草稿保存在这个浏览器。换设备或浏览器时，可以用备份恢复。'}</p>
    <div class="backup-actions">
      <button type="button" class="primary" data-action="export-backup">${icon('download')} 导出备份</button>
      <button type="button" class="secondary" data-action="import-backup">${icon('upload')} 导入备份</button>
      <input type="file" accept=".json,application/json" aria-label="备份文件" hidden>
    </div>
    <p class="draft-note">备份包含聊天记录、角色草稿和我的偏好。导入时会保留已有内容。</p>
  `, { submit: null, cancel: '关闭' });

  form.querySelector('[data-action="export-backup"]').onclick = () => {
    const url = URL.createObjectURL(new Blob([exportBackup(state)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `同频备份-${new Date().toISOString().slice(0, 10)}.json`;
    form.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const picker = form.querySelector('input[type="file"]');
  form.querySelector('[data-action="import-backup"]').onclick = () => picker.click();
  picker.onchange = async () => {
    const file = picker.files[0];
    if (!file) return;
    picker.value = '';
    let backup;
    try {
      backup = importBackup(await file.text(), state);
    } catch (error) {
      if (form.isConnected && dialog.open) dialogError(form, error.message);
      return;
    }
    if (!form.isConnected || !dialog.open) return;
    const hasNewPreferences = JSON.stringify(backup.preferences) !== JSON.stringify(state.preferences);
    if (!backup.groups.length && !hasNewPreferences) {
      dialogError(form, '备份里的群聊、草稿和偏好已在此浏览器。');
      return;
    }
    state.preferences = backup.preferences;
    for (const { room: group, draft: text, roles } of backup.groups) {
      state.rooms.unshift(group);
      if (text) persistDraft(group.id, null, text);
      for (const { roleId, value } of roles) persistDraft(group.id, roleId, value);
    }
    if (backup.groups.length) switchRoom(backup.groups[0].room.id);
    else {
      persist();
      renderPreferences();
    }
    dialog.close();
    if (!storageFailed) toast(backup.groups.length ? `已导入 ${backup.groups.length} 个群聊。` : '已导入偏好。');
  };
}

function preferencesDialog() {
  openDialog('我的偏好', `
    <p class="dialog-description">角色会记住你明确说过的偏好和称呼。它们保存在这个浏览器，其他群聊也可以用到。</p>
    <label class="field">偏好记录
      <textarea name="preferences" rows="6" placeholder="例如：称呼：叫我小满&#10;聊天口味：喜欢轻松简短的回复">${escape(formatPreferenceLines(state.preferences))}</textarea>
    </label>
    <p class="draft-note">每行一条，可以添加、修改，或删掉你不想保留的偏好。</p>
  `, {
    submit: '保存偏好',
    onSubmit(data) {
      state.preferences = parsePreferenceLines(data.get('preferences'));
      persist();
      renderPreferences();
    },
  });
}

function connectionDialog() {
  const usesLocalKey = Boolean(localConnection.key) && connection.key === localConnection.key && connectionScope === 'page';
  const form = openDialog('模型连接', `
    <p class="dialog-description">${usesLocalKey
      ? '正在使用本机 iflow-agent 配置的 DeepSeek API Key。'
      : '保存后，刷新当前标签页仍会保留 API Key。'}</p>
    <label class="field">API Key<input type="password" name="key" autocomplete="off" spellcheck="false"
      ${connection.key ? '' : 'required'} placeholder="${connection.key ? '留空以使用当前密钥' : '输入 DeepSeek API Key'}"></label>
    <label class="field">模型<input name="model" value="${escape(connection.model)}" maxlength="80" required></label>
    <label class="remember-choice">
      <input type="checkbox" name="remember" ${connectionScope === 'browser' ? 'checked' : ''}>
      <span><strong>记住此浏览器</strong><small>关掉标签页再打开时也能继续使用。</small></span>
    </label>
    ${connection.key && !usesLocalKey ? `<button type="button" class="text-danger" data-action="reset-connection">${icon('trash')} ${localConnection.key ? '清除并恢复本机配置' : '清除已保存的 API Key'}</button>` : ''}
  `, {
    submit: '保存连接',
    onSubmit(data) {
      const typedKey = data.get('key').trim();
      const key = typedKey || connection.key;
      const model = data.get('model').trim();
      if (!key || !model) return '请填写 API Key 和模型名称。';
      const remember = data.has('remember');
      const next = { key, model };
      if (usesLocalKey && !typedKey && !remember) {
        applyConnection(next, 'page');
        return;
      }
      const { scope, keptPreviousKey } = saveModelConnection(next, remember);
      applyConnection(next, scope);
      if (keptPreviousKey) toast('浏览器未能更新此前保存的 Key，请检查浏览器存储设置。');
      else if (scope === 'page') toast('浏览器未能保存 Key，本次可以在当前页面使用。');
      else if (remember && scope === 'tab') toast('已保存到当前标签页，浏览器未允许长期保存。');
    },
  });
  const reset = form.querySelector('[data-action="reset-connection"]');
  if (reset) reset.onclick = () => {
    const cleared = clearModelConnection();
    applyConnection(localConnection, 'page');
    dialog.close();
    if (!cleared) toast('浏览器未能确认已清除所有保存的 Key。');
  };
}

function applyConnection(next, scope) {
  if (next.key !== connection.key || next.model !== connection.model) {
    stopJob();
    verified = false;
  }
  connection = next;
  connectionScope = scope;
  renderConnection();
}

function entry(kind, name, text, appearance) {
  return { id: id(), kind, name, text, appearance, at: Date.now() };
}

function stopJob({ repaint = true } = {}) {
  if (!job) return;
  const current = state.rooms.find(group => group.id === job.roomId);
  const live = job.live;
  job.controller.abort();
  job = null;
  $('#announcement').textContent = '已暂停 AI 接话';
  if (current && live?.text.trim()) {
    current.messages.push({ ...live, text: live.text.trim(), interrupted: true });
    persist();
  }
  if (repaint) {
    renderChat();
    updateControls();
  }
}

async function run(current, plan) {
  errors.delete(current.id);
  const task = {
    roomId: current.id,
    mode: plan.mode,
    controller: new AbortController(),
    live: null,
    choosing: false,
  };
  job = task;
  const settings = connection;
  const { signal } = task.controller;
  try {
    renderError();
    updateControls();
    while (plan.spoken.length < plan.limit) {
      task.choosing = !plan.pending;
      if (task.choosing) {
        $('#announcement').textContent = '等一句接话';
        renderChat();
      }
      const { member, decision } = await nextTurn(settings, current, plan, state.preferences, signal);
      if (job !== task) return;
      const preferences = applyRememberedPreferences(state.preferences, decision, plan.userText);
      if (preferences !== state.preferences) {
        state.preferences = preferences;
        persist();
        renderPreferences();
      }
      plan.userText = '';
      if (!member) break;
      plan.pending = member.id;
      task.choosing = false;
      const live = entry('assistant', member.name, '', member.appearance);
      task.live = live;
      $('#announcement').textContent = `${member.name} 正在回复`;
      renderChat();
      const text = await streamReply(settings, current, member, plan.mode, state.preferences, signal, content => {
        if (job !== task) return;
        live.text = content;
        const body = $('#live-message .message-body');
        if (body) {
          const pin = atBottom();
          body.textContent = content;
          if (pin) scrollToLatest();
          else syncLatestButton();
        }
      });
      if (job !== task) return;
      current.messages.push({ ...live, text });
      task.live = null;
      plan.spoken.push(member.id);
      plan.pending = null;
      verified = true;
      persist();
      renderConnection();
    }
  } catch (error) {
    if (job !== task) return;
    errors.set(current.id, {
      text: error.name === 'TimeoutError' ? '等待 DeepSeek 回复超时，请重试。' : error.message,
      plan,
    });
  } finally {
    if (job === task) {
      job = null;
      $('#announcement').textContent = 'AI 已结束发言';
      renderChat();
      renderError();
      updateControls();
    }
  }
}

function ensureConnection() {
  if (connection.key) return true;
  connectionDialog();
  return false;
}

function sendMessage() {
  const text = draft.value.trim();
  if (!text || !ensureConnection()) return;
  const current = room();
  if (!current.members.length) {
    roleDialog();
    return;
  }
  const mentioned = mentionedMembers(text, current.members);
  stopJob({ repaint: false });
  current.messages.push(entry('me', '我', text, 'me'));
  const saved = persist();
  closeMentions();
  setDraft('', saved);
  renderChat(true);
  void run(current, planConversation('reply', { targets: mentioned.map(member => member.id), userText: text }));
}

function discuss() {
  const current = room();
  if (current.members.length < 2 || !ensureConnection()) return;
  const limit = discussionLimit(current);
  const start = () => {
    renderChat(true);
    void run(current, planConversation('discussion', { limit }));
    setDrawer('');
  };
  if (current.messages.length) {
    start();
  } else {
    openDialog('开始自由讨论', `
      <label class="field">讨论话题<textarea name="topic" rows="4" maxlength="6000" required autofocus
        placeholder="例如：聊一聊没有算法推荐的一天会是什么样。">${escape(draft.value.trim())}</textarea></label>
      <p class="dialog-description">角色会顺着话题自由接话，最多 ${limit} 条。你可以随时加入。</p>
    `, {
      submit: '开始讨论',
      onSubmit(data) {
        const topic = data.get('topic').trim();
        if (!topic) return '请输入讨论话题。';
        current.messages.push(entry('topic', '讨论话题', topic));
        const saved = persist();
        if (draft.value.trim() === topic) setDraft('', saved);
        start();
      },
    });
  }
}

const actions = {
  'new-room': () => roomDialog(),
  'rename-room': () => roomDialog(room()),
  'delete-room': deleteRoomDialog,
  'switch-room': switchRoom,
  'rooms-drawer': () => setDrawer('rooms'),
  'members-drawer': () => {
    if (overlayMembers.matches) setDrawer(drawer === 'members' ? '' : 'members');
    else {
      app.classList.toggle('members-collapsed');
      setDrawer('', false);
    }
  },
  'close-drawer': () => setDrawer(''),
  'latest': scrollToLatest,
  'room-menu': () => { roomMenu.hidden = !roomMenu.hidden; },
  'add-role': () => roleDialog(),
  'edit-role': roleId => roleDialog(room().members.find(member => member.id === roleId)),
  'connection': connectionDialog,
  'preferences': preferencesDialog,
  'local-data': dataDialog,
  'suggestion': index => {
    setDraft(suggestions[index].prompt);
    draft.focus();
  },
  'mention': () => {
    if (mentionMenu.hidden) showMentions();
    else closeMentions();
  },
  'pick-mention': roleId => insertMention(room().members.find(member => member.id === roleId)),
  'discuss': discuss,
  'stop': () => stopJob(),
  'retry': () => {
    const current = room();
    const error = errors.get(current.id);
    if (error && ensureConnection()) void run(current, error.plan);
  },
};

app.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button || dialog.contains(button)) return;
  if (button.dataset.action !== 'room-menu') roomMenu.hidden = true;
  actions[button.dataset.action]?.(button.dataset.id);
});

document.addEventListener('click', event => {
  if (!event.target.closest('.mention-anchor') && event.target !== draft) closeMentions();
  if (!event.target.closest('.menu-anchor')) roomMenu.hidden = true;
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || dialog.open) return;
  closeMentions();
  roomMenu.hidden = true;
  setDrawer('');
});

app.addEventListener('change', event => {
  if (event.target.id !== 'discussion-limit') return;
  room().discussionLimit = Number(event.target.value);
  persist();
});

composer.addEventListener('submit', event => {
  event.preventDefault();
  sendMessage();
});

dialog.addEventListener('close', () => {
  if (drawer === 'members' && !membersPanel.contains(document.activeElement)) {
    membersPanel.querySelector('[data-action="close-drawer"]')?.focus({ preventScroll: true });
  }
});

draft.addEventListener('input', inputChanged);
draft.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
  if (phoneLayout.matches && !event.ctrlKey && !event.metaKey) return;
  event.preventDefault();
  const first = !mentionMenu.hidden && mentionStart >= 0 && mentionMenu.querySelector('button');
  if (first) first.click();
  else sendMessage();
});

scroll.addEventListener('scroll', () => {
  followsLatest = atBottom();
  syncLatestButton();
}, { passive: true });

const viewport = window.visualViewport;
function revealEditorField() {
  const field = document.activeElement?.closest('.dialog-fields .field');
  if (!dialog.open || !field) return;
  const fields = field.closest('.dialog-fields');
  const control = field.getBoundingClientRect();
  const region = fields.getBoundingClientRect();
  if (control.top < region.top || (control.height > region.height && control.bottom > region.bottom)) {
    fields.scrollTop += control.top - region.top - 5;
  } else if (control.bottom > region.bottom) {
    fields.scrollTop += control.bottom - region.bottom + 5;
  }
}

function fitVisualViewport() {
  if (!viewport) return;
  const root = document.documentElement;
  const editing = document.activeElement?.matches('textarea, input[type="password"], input[type="text"], input:not([type])');
  const keyboardOverlays = editing && Math.abs(viewport.scale - 1) < 0.01
    && window.innerHeight - viewport.height > 48;
  if (keyboardOverlays) {
    root.style.setProperty('--visual-height', `${viewport.height}px`);
    root.style.setProperty('--visual-top', `${viewport.offsetTop}px`);
    root.setAttribute('data-keyboard', '');
  } else if (root.hasAttribute('data-keyboard')) {
    root.style.removeProperty('--visual-height');
    root.style.removeProperty('--visual-top');
    root.removeAttribute('data-keyboard');
  }
  if (editing) revealEditorField();
}

function syncLayout() {
  setDrawer('', false);
  draft.enterKeyHint = phoneLayout.matches ? 'enter' : 'send';
  draft.placeholder = phoneLayout.matches ? '发消息…' : '聊点什么，或 @ 某个角色…';
  fitVisualViewport();
}

phoneLayout.addEventListener('change', syncLayout);
overlayMembers.addEventListener('change', syncLayout);
viewport?.addEventListener('resize', fitVisualViewport);
viewport?.addEventListener('scroll', fitVisualViewport);
document.addEventListener('focusin', fitVisualViewport);
document.addEventListener('focusout', () => requestAnimationFrame(fitVisualViewport));
new ResizeObserver(() => {
  resizeDraft();
  if (followsLatest && room().messages.length) scrollToLatest();
  else syncLatestButton();
}).observe(scroll);

syncLayout();
renderWorkspace();
setDraft(readDraft(room().id) ?? '', false);
window.addEventListener('pagehide', () => stopJob({ repaint: false }));
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  renderChat();
  updateControls();
});
