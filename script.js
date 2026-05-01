'use strict';

// ── Default data ────────────────────────────────────────────────────────────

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

// ── State ────────────────────────────────────────────────────────────────────

const STORAGE_KEY = 'orgchart_data';
let root = null;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (_) {}
  return JSON.parse(JSON.stringify(DEFAULT_DATA));
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(root));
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

// ── Rendering ────────────────────────────────────────────────────────────────

const app = document.getElementById('app');

function renderTree() {
  app.innerHTML = '';
  const wrapper = renderNode(root, true);
  app.appendChild(wrapper);
  requestAnimationFrame(drawConnectors);
}

function renderNode(node, isRoot) {
  // .node-wrapper
  const wrapper = document.createElement('div');
  wrapper.className = 'node-wrapper';

  // .card
  const card = buildCard(node, isRoot);
  wrapper.appendChild(card);

  if (node.children.length > 0) {
    if (node.collapsed) {
      // show badge
      const badge = document.createElement('div');
      badge.className = 'collapse-badge';
      const count = countDescendants(node);
      badge.textContent = `+ ${count} hidden`;
      badge.addEventListener('click', () => toggleCollapse(node.id));
      wrapper.appendChild(badge);
    } else {
      // render children row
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

  // action buttons (top-right, visible on hover)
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

  // avatar row
  const avatarWrap = document.createElement('div');
  avatarWrap.className = 'avatar-wrap';

  const avatarEl = document.createElement('div');
  avatarEl.className = 'avatar';
  avatarEl.title = 'Click to set photo URL';
  renderAvatar(avatarEl, node);

  // avatar URL popup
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
      saveState();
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

  avatarWrap.appendChild(avatarEl);

  // name field (sits next to avatar)
  const nameField = buildField(node, 'name', 'input');
  avatarWrap.appendChild(nameField);

  card.appendChild(avatarWrap);

  // remaining fields
  card.appendChild(buildField(node, 'title', 'input'));
  card.appendChild(buildField(node, 'description', 'textarea'));
  card.appendChild(buildField(node, 'credentials', 'input'));

  // collapse toggle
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
    img.onerror = () => {
      node.avatarUrl = '';
      renderAvatar(el, node);
    };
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
    // if name changed, update avatar initials
    if (fieldName === 'name') {
      const card = field.closest('.card');
      if (card) {
        const avatarEl = card.querySelector('.avatar');
        if (avatarEl && !node.avatarUrl) {
          renderAvatar(avatarEl, node);
        }
      }
    }
    saveState();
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
  return field;
}

// ── Connectors (SVG) ─────────────────────────────────────────────────────────

function drawConnectors() {
  document.querySelectorAll('.children-container > svg').forEach(s => s.remove());

  document.querySelectorAll('.children-container').forEach(container => {
    const childWrappers = Array.from(container.children).filter(
      el => el.classList.contains('node-wrapper')
    );
    if (childWrappers.length === 0) return;

    const containerRect = container.getBoundingClientRect();

    // Parent card center — this is always the true stem origin
    const parentCard = container.parentElement.querySelector(':scope > .card');
    const parentRect = parentCard.getBoundingClientRect();
    const parentCX = parentRect.left + parentRect.width / 2 - containerRect.left;
    const parentBottomY = parentRect.bottom - containerRect.top; // negative (card above container)

    // Each child card: center-x and card top-y, relative to container
    const childData = childWrappers.map(w => {
      const card = w.querySelector(':scope > .card');
      const rect = card.getBoundingClientRect();
      return {
        cx: rect.left + rect.width / 2 - containerRect.left,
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
      // Single child: straight vertical line from parent card bottom to child card top
      line(parentCX, parentBottomY, parentCX, childData[0].top);
    } else {
      const xLeft = childData[0].cx;
      const xRight = childData[childData.length - 1].cx;
      // midY: halfway through the 40px padding gap
      const midY = parentBottomY + (childData[0].top - parentBottomY) / 2;

      // Stem from parent card bottom down to H-bar level
      line(parentCX, parentBottomY, parentCX, midY);
      // Horizontal bar spanning all children
      line(xLeft, midY, xRight, midY);
      // Vertical drop from H-bar to each child
      for (const c of childData) {
        line(c.cx, midY, c.cx, c.top);
      }
    }

    container.insertBefore(svg, container.firstChild);
  });
}

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

// ── Mutations ────────────────────────────────────────────────────────────────

function toggleCollapse(nodeId) {
  const node = findNode(nodeId, root);
  if (!node) return;
  node.collapsed = !node.collapsed;
  saveState();
  renderTree();
}

function addChild(parentId) {
  const parent = findNode(parentId, root);
  if (!parent) return;
  parent.children.push({
    id: generateId(),
    name: '',
    title: '',
    description: '',
    credentials: '',
    avatarUrl: '',
    collapsed: false,
    children: []
  });
  parent.collapsed = false;
  saveState();
  renderTree();
}

function deleteNode(nodeId) {
  const parent = findParent(nodeId, root, null);
  if (!parent) return;
  parent.children = parent.children.filter(c => c.id !== nodeId);
  saveState();
  renderTree();
}

// ── Theme ────────────────────────────────────────────────────────────────────

const THEME_KEY = 'orgchart_theme';
const DEFAULT_THEME = { header: '#ffffff', headerText: '#111827', bg: '#f3f4f6', card: '#ffffff' };

function loadTheme() {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw) return Object.assign({}, DEFAULT_THEME, JSON.parse(raw));
  } catch (_) {}
  return Object.assign({}, DEFAULT_THEME);
}

function saveTheme(theme) {
  localStorage.setItem(THEME_KEY, JSON.stringify(theme));
}

function applyTheme(theme) {
  const s = document.documentElement.style;
  s.setProperty('--color-header', theme.header);
  s.setProperty('--color-header-text', theme.headerText);
  s.setProperty('--color-bg', theme.bg);
  s.setProperty('--color-card', theme.card);
}

// ── Boot ─────────────────────────────────────────────────────────────────────

// Title editing
const chartTitleEl = document.getElementById('chart-title');
const titleDisplay  = document.getElementById('title-display');
const titleInput    = document.getElementById('title-input');

(function initTitle() {
  const saved = localStorage.getItem('orgchart_title');
  if (saved) {
    titleDisplay.textContent = saved;
    titleInput.value = saved;
    document.title = saved;
  }

  titleDisplay.addEventListener('click', () => {
    titleInput.style.width = Math.max(titleDisplay.offsetWidth, 160) + 'px';
    chartTitleEl.classList.add('editing');
    titleInput.focus();
    titleInput.select();
  });

  function commitTitle() {
    const val = titleInput.value.trim() || 'Organization Chart';
    titleDisplay.textContent = val;
    titleInput.value = val;
    document.title = val;
    localStorage.setItem('orgchart_title', val);
    chartTitleEl.classList.remove('editing');
  }

  titleInput.addEventListener('blur', commitTitle);
  titleInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') { titleInput.blur(); }
    if (e.key === 'Escape') { titleInput.value = titleDisplay.textContent; titleInput.blur(); }
  });
})();

// Theme / color panel
(function initTheme() {
  const theme = loadTheme();
  applyTheme(theme);

  const themeBtn   = document.getElementById('theme-btn');
  const themePanel = document.getElementById('theme-panel');
  const colorInputs = {
    header:     document.getElementById('color-header'),
    headerText: document.getElementById('color-header-text'),
    bg:         document.getElementById('color-bg'),
    card:       document.getElementById('color-card'),
  };

  // Set pickers to current theme
  for (const [key, input] of Object.entries(colorInputs)) {
    input.value = theme[key];
    input.addEventListener('input', () => {
      theme[key] = input.value;
      applyTheme(theme);
      saveTheme(theme);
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
    Object.assign(theme, DEFAULT_THEME);
    for (const [key, input] of Object.entries(colorInputs)) {
      input.value = theme[key];
    }
    applyTheme(theme);
    saveTheme(theme);
  });
})();

document.getElementById('reset-btn').addEventListener('click', () => {
  if (confirm('Reset the chart to the default sample data? This cannot be undone.')) {
    localStorage.removeItem(STORAGE_KEY);
    root = loadState();
    renderTree();
  }
});

window.addEventListener('resize', debounce(drawConnectors, 150));

root = loadState();
renderTree();
