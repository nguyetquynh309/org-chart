'use strict';

// ── Firebase ──────────────────────────────────────────────────────────────────

import { initializeApp }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, onSnapshot }
  from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const FIREBASE_CONFIG = {
  apiKey:            'AIzaSyCcEIanSNOOlUWoFz5U9kSGXekgRhVVBoo',
  authDomain:        'org-chart-77338.firebaseapp.com',
  projectId:         'org-chart-77338',
  storageBucket:     'org-chart-77338.firebasestorage.app',
  messagingSenderId: '241824677253',
  appId:             '1:241824677253:web:f12cc8c18f3535b52a18ec',
  measurementId:     'G-ZYG3241BZC'
};

const fbApp     = initializeApp(FIREBASE_CONFIG);
const auth      = getAuth(fbApp);
const db        = getFirestore(fbApp);
const CHART_DOC = doc(db, 'orgchart', 'main');

// ── Default data ──────────────────────────────────────────────────────────────

const DEFAULT_DATA = {
  id: 'node-root',
  name: 'Jane Smith',
  title: 'Chief Executive Officer',
  description: 'Sets company vision, leads executives, and drives long-term strategy.',
  credentials: 'MBA',
  avatarUrl: '',
  collapsed: false,
  children: [
    {
      id: 'node-eng',
      name: 'Tom Rivera',
      title: 'VP of Engineering',
      description: 'Leads all engineering teams and technical roadmap.',
      credentials: 'MS Computer Science',
      avatarUrl: '',
      collapsed: false,
      children: [
        {
          id: 'node-backend',
          name: 'Priya Nair',
          title: 'Director of Backend Engineering',
          description: 'Owns backend platform, APIs, and infrastructure.',
          credentials: 'BS, 10 yrs exp',
          avatarUrl: '',
          collapsed: false,
          children: []
        },
        {
          id: 'node-frontend',
          name: 'Kenji Oda',
          title: 'Director of Frontend Engineering',
          description: 'Owns UI/UX systems and web platform.',
          credentials: 'BS UX Design',
          avatarUrl: '',
          collapsed: false,
          children: []
        }
      ]
    },
    {
      id: 'node-mkt',
      name: 'Sarah Chen',
      title: 'VP of Marketing',
      description: 'Drives brand, demand generation, and go-to-market strategy.',
      credentials: 'MBA Marketing',
      avatarUrl: '',
      collapsed: false,
      children: [
        {
          id: 'node-content',
          name: 'Luis Mora',
          title: 'Director of Content',
          description: 'Manages editorial strategy and content production.',
          credentials: 'BA Journalism',
          avatarUrl: '',
          collapsed: false,
          children: []
        },
        {
          id: 'node-growth',
          name: 'Aisha Patel',
          title: 'Director of Growth',
          description: 'Runs paid acquisition, SEO, and analytics.',
          credentials: 'MBA, Google Analytics Cert',
          avatarUrl: '',
          collapsed: false,
          children: []
        }
      ]
    },
    {
      id: 'node-people',
      name: 'Marcus Webb',
      title: 'VP of People & Culture',
      description: 'Oversees HR, hiring, culture initiatives, and L&D programs.',
      credentials: 'SHRM-SCP',
      avatarUrl: '',
      collapsed: false,
      children: [
        {
          id: 'node-talent',
          name: 'Fatima Yusuf',
          title: 'Director of Talent Acquisition',
          description: 'Owns recruiting pipeline and employer branding.',
          credentials: 'PHR',
          avatarUrl: '',
          collapsed: false,
          children: []
        }
      ]
    }
  ]
};

// ── State ─────────────────────────────────────────────────────────────────────

const STORAGE_KEY = 'orgchart_data';
const THEME_KEY   = 'orgchart_theme';
const TITLE_KEY   = 'orgchart_title';

let root         = null;
let canEdit      = false;
let currentTheme = null;
let currentTitle = '';

// Populated in initTheme(); used by handleRemoteUpdate to sync color pickers
const colorPickerInputs = {};

// DOM refs
const chartTitleEl = document.getElementById('chart-title');
const titleDisplay = document.getElementById('title-display');
const titleInput   = document.getElementById('title-input');
const appEl        = document.getElementById('app');

// ── Utilities ─────────────────────────────────────────────────────────────────

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

function generateId() {
  return 'node-' + Math.random().toString(36).slice(2, 9);
}

function findNode(id, node) {
  if (node.id === id) return node;
  for (const child of node.children) {
    const found = findNode(id, child);
    if (found) return found;
  }
  return null;
}

function findParent(id, node, parent) {
  if (node.id === id) return parent;
  for (const child of node.children) {
    const found = findParent(id, child, node);
    if (found) return found;
  }
  return null;
}

function countDescendants(node) {
  let n = node.children.length;
  for (const child of node.children) n += countDescendants(child);
  return n;
}

function getInitials(name) {
  return name.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0].toUpperCase())
    .join('') || '?';
}

// ── Persistence ───────────────────────────────────────────────────────────────

function saveAll() {
  // Always cache locally for offline resilience
  localStorage.setItem(STORAGE_KEY, JSON.stringify(root));
  if (currentTheme) localStorage.setItem(THEME_KEY, JSON.stringify(currentTheme));
  localStorage.setItem(TITLE_KEY, currentTitle);

  // Only authenticated editors may write to Firestore
  if (!canEdit) return;
  setDoc(CHART_DOC, { root, theme: currentTheme, title: currentTitle })
    .catch(err => console.error('Firestore write failed:', err));
}

// Debounced version used for high-frequency events (color picker dragging)
const debouncedSaveAll = debounce(saveAll, 400);

// Called by onSnapshot; applies remote changes without interrupting active edits
function handleRemoteUpdate(snap) {
  if (!snap.exists() || root === null) return;

  const data = snap.data();
  const noChange =
    JSON.stringify(data.root)  === JSON.stringify(root) &&
    JSON.stringify(data.theme) === JSON.stringify(currentTheme) &&
    data.title === currentTitle;
  if (noChange) return;

  // Don't overwrite while the user is actively editing a field
  if (document.querySelector('.field.editing') ||
      chartTitleEl.classList.contains('editing')) return;

  if (data.root) root = data.root;

  if (data.theme) {
    Object.assign(currentTheme, data.theme);
    applyTheme(currentTheme);
    for (const [key, input] of Object.entries(colorPickerInputs)) {
      if (input) input.value = currentTheme[key];
    }
  }

  if (data.title && data.title !== currentTitle) {
    currentTitle = data.title;
    titleDisplay.textContent = currentTitle;
    titleInput.value = currentTitle;
    document.title = currentTitle;
  }

  renderTree();
}

// ── Rendering ─────────────────────────────────────────────────────────────────

function renderTree() {
  appEl.innerHTML = '';
  const wrapper = renderNode(root, true);
  appEl.appendChild(wrapper);
  requestAnimationFrame(drawConnectors);
}

function renderNode(node, isRoot) {
  const wrapper = document.createElement('div');
  wrapper.className = 'node-wrapper';

  const card = buildCard(node, isRoot);
  wrapper.appendChild(card);

  if (node.children.length > 0) {
    if (node.collapsed) {
      const badge = document.createElement('div');
      badge.className = 'collapse-badge';
      const count = countDescendants(node);
      badge.textContent = `+ ${count} hidden`;
      badge.addEventListener('click', () => toggleCollapse(node.id));
      wrapper.appendChild(badge);
    } else {
      const row = document.createElement('div');
      row.className = 'children-container';
      row.dataset.parentId = node.id;
      for (const child of node.children) {
        row.appendChild(renderNode(child, false));
      }
      wrapper.appendChild(row);
    }
  }

  return wrapper;
}

function buildCard(node, isRoot) {
  const card = document.createElement('div');
  card.className = 'card';
  card.dataset.id = node.id;

  // Edit action buttons — rendered only for authenticated editors
  if (canEdit) {
    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const addBtn = document.createElement('button');
    addBtn.className = 'action-btn add';
    addBtn.title = 'Add child';
    addBtn.textContent = '+';
    addBtn.addEventListener('click', e => { e.stopPropagation(); addChild(node.id); });
    actions.appendChild(addBtn);

    if (!isRoot) {
      const delBtn = document.createElement('button');
      delBtn.className = 'action-btn del';
      delBtn.title = 'Delete node';
      delBtn.textContent = '×';
      delBtn.addEventListener('click', e => { e.stopPropagation(); deleteNode(node.id); });
      actions.appendChild(delBtn);
    }

    card.appendChild(actions);
  }

  // Avatar row
  const avatarWrap = document.createElement('div');
  avatarWrap.className = 'avatar-wrap';

  const avatarEl = document.createElement('div');
  avatarEl.className = 'avatar';
  if (canEdit) avatarEl.title = 'Click to set photo URL';
  renderAvatar(avatarEl, node);

  if (canEdit) {
    const urlPopup = document.createElement('div');
    urlPopup.className = 'avatar-url-input';
    const urlLabel = document.createElement('label');
    urlLabel.textContent = 'Photo URL (leave blank for initials)';
    const urlInput = document.createElement('input');
    urlInput.type = 'text';
    urlInput.value = node.avatarUrl;
    urlInput.placeholder = 'https://example.com/photo.jpg';
    const urlHint = document.createElement('div');
    urlHint.className = 'avatar-url-hint';
    urlHint.textContent = 'Press Enter to save, Escape to cancel';
    urlPopup.appendChild(urlLabel);
    urlPopup.appendChild(urlInput);
    urlPopup.appendChild(urlHint);
    card.appendChild(urlPopup);

    avatarEl.addEventListener('click', e => {
      e.stopPropagation();
      urlPopup.classList.toggle('open');
      if (urlPopup.classList.contains('open')) {
        urlInput.value = node.avatarUrl;
        urlInput.focus();
        urlInput.select();
      }
    });

    urlInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        node.avatarUrl = urlInput.value.trim();
        renderAvatar(avatarEl, node);
        saveAll();
        urlPopup.classList.remove('open');
      } else if (e.key === 'Escape') {
        urlInput.value = node.avatarUrl;
        urlPopup.classList.remove('open');
      }
    });

    urlInput.addEventListener('blur', () => {
      setTimeout(() => urlPopup.classList.remove('open'), 150);
    });

    document.addEventListener('click', () => urlPopup.classList.remove('open'), { once: false });
  }

  avatarWrap.appendChild(avatarEl);

  const nameField = buildField(node, 'name', 'input');
  avatarWrap.appendChild(nameField);
  card.appendChild(avatarWrap);

  card.appendChild(buildField(node, 'title', 'input'));
  card.appendChild(buildField(node, 'description', 'textarea'));
  card.appendChild(buildField(node, 'credentials', 'input'));

  if (node.children.length > 0) {
    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'toggle-btn';
    toggleBtn.title = node.collapsed ? 'Expand' : 'Collapse';
    toggleBtn.textContent = node.collapsed ? '▶' : '▼';
    toggleBtn.addEventListener('click', e => { e.stopPropagation(); toggleCollapse(node.id); });
    card.appendChild(toggleBtn);
  }

  return card;
}

function renderAvatar(el, node) {
  el.innerHTML = '';
  if (node.avatarUrl) {
    const img = document.createElement('img');
    img.src = node.avatarUrl;
    img.alt = node.name;
    img.onerror = () => { node.avatarUrl = ''; renderAvatar(el, node); };
    el.appendChild(img);
  } else {
    el.textContent = getInitials(node.name || '?');
  }
}

const FIELD_LABELS = {
  name: 'Name',
  title: 'Job Title',
  description: 'Description',
  credentials: 'Credentials'
};

function buildField(node, fieldName, inputType) {
  const field = document.createElement('div');
  field.className = 'field';
  field.dataset.field = fieldName;

  const span = document.createElement('span');
  span.className = 'display-value';
  const val = node[fieldName];
  if (val) {
    span.textContent = val;
  } else {
    span.textContent = FIELD_LABELS[fieldName];
    span.classList.add('placeholder');
  }

  if (canEdit) {
    let input;
    if (inputType === 'textarea') {
      input = document.createElement('textarea');
      input.className = 'edit-input';
      input.rows = 2;
    } else {
      input = document.createElement('input');
      input.className = 'edit-input';
      input.type = 'text';
    }
    input.value = val || '';

    span.addEventListener('click', e => {
      e.stopPropagation();
      field.classList.add('editing');
      input.focus();
      input.select();
    });

    function saveField() {
      const newVal = input.value.trim();
      node[fieldName] = newVal;
      if (newVal) {
        span.textContent = newVal;
        span.classList.remove('placeholder');
      } else {
        span.textContent = FIELD_LABELS[fieldName];
        span.classList.add('placeholder');
      }
      field.classList.remove('editing');
      if (fieldName === 'name') {
        const card = field.closest('.card');
        if (card) {
          const avatarEl = card.querySelector('.avatar');
          if (avatarEl && !node.avatarUrl) renderAvatar(avatarEl, node);
        }
      }
      saveAll();
    }

    input.addEventListener('blur', saveField);
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter' && inputType !== 'textarea') {
        input.blur();
      } else if (e.key === 'Escape') {
        input.value = node[fieldName] || '';
        input.blur();
      }
    });

    field.appendChild(span);
    field.appendChild(input);
  } else {
    field.appendChild(span);
  }

  return field;
}

// ── Connectors (SVG) ──────────────────────────────────────────────────────────

function drawConnectors() {
  document.querySelectorAll('.children-container > svg').forEach(s => s.remove());

  document.querySelectorAll('.children-container').forEach(container => {
    const childWrappers = Array.from(container.children).filter(
      el => el.classList.contains('node-wrapper')
    );
    if (childWrappers.length === 0) return;

    const containerRect = container.getBoundingClientRect();

    const parentCard = container.parentElement.querySelector(':scope > .card');
    const parentRect = parentCard.getBoundingClientRect();
    const parentCX     = parentRect.left + parentRect.width / 2 - containerRect.left;
    const parentBottomY = parentRect.bottom - containerRect.top;

    const childData = childWrappers.map(w => {
      const card = w.querySelector(':scope > .card');
      const rect = card.getBoundingClientRect();
      return {
        cx:  rect.left + rect.width / 2 - containerRect.left,
        top: rect.top - containerRect.top
      };
    });

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;overflow:visible;';

    const color = '#d1d5db';
    const sw = '2';

    function line(x1, y1, x2, y2) {
      const el = document.createElementNS(svgNS, 'line');
      el.setAttribute('x1', x1); el.setAttribute('y1', y1);
      el.setAttribute('x2', x2); el.setAttribute('y2', y2);
      el.setAttribute('stroke', color); el.setAttribute('stroke-width', sw);
      svg.appendChild(el);
    }

    if (childData.length === 1) {
      line(parentCX, parentBottomY, parentCX, childData[0].top);
    } else {
      const xLeft  = childData[0].cx;
      const xRight = childData[childData.length - 1].cx;
      const midY   = parentBottomY + (childData[0].top - parentBottomY) / 2;

      line(parentCX, parentBottomY, parentCX, midY);
      line(xLeft, midY, xRight, midY);
      for (const c of childData) {
        line(c.cx, midY, c.cx, c.top);
      }
    }

    container.insertBefore(svg, container.firstChild);
  });
}

// ── Mutations ─────────────────────────────────────────────────────────────────

function toggleCollapse(nodeId) {
  const node = findNode(nodeId, root);
  if (!node) return;
  node.collapsed = !node.collapsed;
  saveAll();
  renderTree();
}

function addChild(parentId) {
  const parent = findNode(parentId, root);
  if (!parent) return;
  parent.children.push({
    id: generateId(),
    name: '', title: '', description: '', credentials: '',
    avatarUrl: '', collapsed: false, children: []
  });
  parent.collapsed = false;
  saveAll();
  renderTree();
}

function deleteNode(nodeId) {
  const parent = findParent(nodeId, root, null);
  if (!parent) return;
  parent.children = parent.children.filter(c => c.id !== nodeId);
  saveAll();
  renderTree();
}

// ── Theme ─────────────────────────────────────────────────────────────────────

const DEFAULT_THEME = { header: '#ffffff', headerText: '#111827', bg: '#f3f4f6', card: '#ffffff' };

function applyTheme(theme) {
  const s = document.documentElement.style;
  s.setProperty('--color-header',      theme.header);
  s.setProperty('--color-header-text', theme.headerText);
  s.setProperty('--color-bg',          theme.bg);
  s.setProperty('--color-card',        theme.card);
}

function initTheme() {
  // currentTheme is already set by initApp(); just wire up the UI
  applyTheme(currentTheme);

  const themeBtn   = document.getElementById('theme-btn');
  const themePanel = document.getElementById('theme-panel');

  colorPickerInputs.header     = document.getElementById('color-header');
  colorPickerInputs.headerText = document.getElementById('color-header-text');
  colorPickerInputs.bg         = document.getElementById('color-bg');
  colorPickerInputs.card       = document.getElementById('color-card');

  for (const [key, input] of Object.entries(colorPickerInputs)) {
    input.value = currentTheme[key];
    input.addEventListener('input', () => {
      currentTheme[key] = input.value;
      applyTheme(currentTheme);
      debouncedSaveAll();
    });
  }

  themeBtn.addEventListener('click', e => {
    e.stopPropagation();
    themePanel.classList.toggle('open');
    themeBtn.classList.toggle('active', themePanel.classList.contains('open'));
  });

  document.addEventListener('click', e => {
    if (!themePanel.contains(e.target) && e.target !== themeBtn) {
      themePanel.classList.remove('open');
      themeBtn.classList.remove('active');
    }
  });

  document.getElementById('reset-colors-btn').addEventListener('click', () => {
    Object.assign(currentTheme, DEFAULT_THEME);
    for (const [key, input] of Object.entries(colorPickerInputs)) {
      input.value = currentTheme[key];
    }
    applyTheme(currentTheme);
    saveAll();
  });
}

// ── Auth ──────────────────────────────────────────────────────────────────────

function updateAuthUI(user) {
  const signinBtn  = document.getElementById('signin-btn');
  const signoutBtn = document.getElementById('signout-btn');
  const emailEl    = document.getElementById('auth-user-email');
  if (user) {
    signinBtn.hidden  = true;
    signoutBtn.hidden = false;
    emailEl.textContent = user.email;
  } else {
    signinBtn.hidden  = false;
    signoutBtn.hidden = true;
    emailEl.textContent = '';
  }
}

function friendlyAuthError(code) {
  switch (code) {
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential': return 'Incorrect email or password.';
    case 'auth/invalid-email':      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':  return 'Too many attempts. Please try again later.';
    default:                        return 'Sign-in failed. Please try again.';
  }
}

function initAuth() {
  const modal       = document.getElementById('signin-modal');
  const signinBtn   = document.getElementById('signin-btn');
  const signoutBtn  = document.getElementById('signout-btn');
  const emailInput  = document.getElementById('signin-email');
  const passInput   = document.getElementById('signin-password');
  const submitBtn   = document.getElementById('signin-submit');
  const cancelBtn   = document.getElementById('signin-cancel');
  const errorEl     = document.getElementById('signin-error');

  signinBtn.addEventListener('click', () => {
    errorEl.textContent = '';
    emailInput.value = '';
    passInput.value  = '';
    submitBtn.disabled = false;
    modal.hidden = false;
    emailInput.focus();
  });

  const closeModal = () => { modal.hidden = true; };
  cancelBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

  emailInput.addEventListener('keydown', e => { if (e.key === 'Enter') passInput.focus(); });

  async function doSignIn() {
    const email = emailInput.value.trim();
    const pass  = passInput.value;
    if (!email || !pass) { errorEl.textContent = 'Please enter email and password.'; return; }
    submitBtn.disabled = true;
    errorEl.textContent = '';
    try {
      await signInWithEmailAndPassword(auth, email, pass);
      closeModal();
    } catch (e) {
      errorEl.textContent = friendlyAuthError(e.code);
      submitBtn.disabled = false;
    }
  }

  submitBtn.addEventListener('click', doSignIn);
  passInput.addEventListener('keydown', e => { if (e.key === 'Enter') doSignIn(); });

  signoutBtn.addEventListener('click', () => signOut(auth));

  onAuthStateChanged(auth, user => {
    console.log("Auth state changed:", user);
    canEdit = !!user;
    document.body.classList.toggle('can-edit', canEdit);
    updateAuthUI(user);
    if (root !== null) renderTree();
  });
}

// ── Boot ──────────────────────────────────────────────────────────────────────

function initTitle() {
  // currentTitle is already set by initApp(); just wire up the UI
  titleDisplay.textContent = currentTitle;
  titleInput.value         = currentTitle;
  document.title           = currentTitle;

  titleDisplay.addEventListener('click', () => {
    if (!canEdit) return;
    titleInput.style.width = Math.max(titleDisplay.offsetWidth, 160) + 'px';
    chartTitleEl.classList.add('editing');
    titleInput.focus();
    titleInput.select();
  });

  function commitTitle() {
    const val = titleInput.value.trim() || 'Organization Chart';
    currentTitle = val;
    titleDisplay.textContent = val;
    titleInput.value = val;
    document.title = val;
    chartTitleEl.classList.remove('editing');
    saveAll();
  }

  titleInput.addEventListener('blur', commitTitle);
  titleInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') { titleInput.blur(); }
    if (e.key === 'Escape') { titleInput.value = currentTitle; titleInput.blur(); }
  });
}

document.getElementById('reset-btn').addEventListener('click', () => {
  if (!canEdit) return;
  if (confirm('Reset the chart to the default sample data? This cannot be undone.')) {
    root = JSON.parse(JSON.stringify(DEFAULT_DATA));
    saveAll();
    renderTree();
  }
});

window.addEventListener('resize', debounce(drawConnectors, 150));

async function initApp() {
  appEl.innerHTML = '<p style="text-align:center;color:#9ca3af;padding:60px 40px">Loading…</p>';

  try {
    const snap = await getDoc(CHART_DOC);
    if (snap.exists()) {
      const data   = snap.data();
      root         = data.root  || JSON.parse(JSON.stringify(DEFAULT_DATA));
      currentTheme = Object.assign({}, DEFAULT_THEME, data.theme  || {});
      currentTitle = data.title || localStorage.getItem(TITLE_KEY) || 'Organization Chart';
    } else {
      // Firestore doc not yet created; seed from localStorage or defaults
      const raw    = localStorage.getItem(STORAGE_KEY);
      root         = raw ? JSON.parse(raw) : JSON.parse(JSON.stringify(DEFAULT_DATA));
      const thRaw  = localStorage.getItem(THEME_KEY);
      currentTheme = thRaw ? Object.assign({}, DEFAULT_THEME, JSON.parse(thRaw)) : Object.assign({}, DEFAULT_THEME);
      currentTitle = localStorage.getItem(TITLE_KEY) || 'Organization Chart';
    }
  } catch (err) {
    // Offline or Firestore not reachable — fall back to localStorage
    console.warn('Could not reach Firestore, using local cache:', err);
    const raw    = localStorage.getItem(STORAGE_KEY);
    root         = raw ? JSON.parse(raw) : JSON.parse(JSON.stringify(DEFAULT_DATA));
    const thRaw  = localStorage.getItem(THEME_KEY);
    currentTheme = thRaw ? Object.assign({}, DEFAULT_THEME, JSON.parse(thRaw)) : Object.assign({}, DEFAULT_THEME);
    currentTitle = localStorage.getItem(TITLE_KEY) || 'Organization Chart';
  }

  initTitle();
  initTheme();
  initAuth();
  renderTree();

  // Real-time listener so all open sessions stay in sync
  onSnapshot(CHART_DOC, handleRemoteUpdate);
}

initApp();
