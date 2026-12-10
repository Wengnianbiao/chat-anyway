const storageKey = 'tongpin-model-connection-v1';

function read(storage) {
  try {
    const value = JSON.parse(window[storage].getItem(storageKey));
    if (typeof value?.key === 'string' && value.key.trim() && typeof value.model === 'string' && value.model.trim()) {
      return { key: value.key, model: value.model };
    }
  } catch {
    // Private browsers can restrict access to either store.
  }
  return null;
}

function write(storage, connection) {
  try {
    if (connection) window[storage].setItem(storageKey, JSON.stringify(connection));
    else window[storage].removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}

export function loadModelConnection() {
  const session = read('sessionStorage');
  const remembered = read('localStorage');
  if (session && (!remembered || session.key !== remembered.key || session.model !== remembered.model)) {
    return { connection: session, scope: 'tab' };
  }
  return remembered ? { connection: remembered, scope: 'browser' } : null;
}

export function saveModelConnection(connection, remember) {
  const savedInTab = write('sessionStorage', connection);
  const savedInBrowser = write('localStorage', remember ? connection : null);
  if (remember && savedInBrowser) {
    write('sessionStorage', null);
    return { scope: 'browser' };
  }
  return {
    scope: savedInTab ? 'tab' : 'page',
    keptPreviousKey: !savedInBrowser && Boolean(read('localStorage')),
  };
}

export function clearModelConnection() {
  const session = write('sessionStorage', null);
  const browser = write('localStorage', null);
  return session && browser;
}
