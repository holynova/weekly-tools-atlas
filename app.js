const DATA_URL = './data/catalog.json';

const state = {
  catalog: null,
  query: '',
  group: 'all',
  type: 'all',
  section: 'all',
  sort: 'latest',
};

const elements = {
  resultCount: document.querySelector('#result-count'),
  searchInput: document.querySelector('#search-input'),
  groupFilter: document.querySelector('#group-filter'),
  typeFilter: document.querySelector('#type-filter'),
  sectionFilter: document.querySelector('#section-filter'),
  sortSelect: document.querySelector('#sort-select'),
  resetButton: document.querySelector('#reset-button'),
  emptyResetButton: document.querySelector('#empty-reset-button'),
  retryButton: document.querySelector('#retry-button'),
  themeToggle: document.querySelector('#theme-toggle'),
  loadingState: document.querySelector('#loading-state'),
  resourceGrid: document.querySelector('#resource-list'),
  emptyState: document.querySelector('#empty-state'),
  errorState: document.querySelector('#error-state'),
  errorMessage: document.querySelector('#error-message'),
};

function formatNumber(value) {
  return new Intl.NumberFormat('zh-CN').format(value);
}

function normalizeSearch(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLocaleLowerCase('zh-CN')
    .replace(/\s+/g, '');
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '#';
    return url.href;
  } catch {
    return '#';
  }
}

function createElement(tagName, attributes = {}, text = '') {
  const element = document.createElement(tagName);
  for (const [key, value] of Object.entries(attributes)) {
    if (value === undefined || value === null) continue;
    if (key === 'className') element.className = value;
    else if (key === 'textContent') element.textContent = value;
    else if (key === 'htmlFor') element.htmlFor = value;
    else if (key === 'dataset') Object.assign(element.dataset, value);
    else element.setAttribute(key, value);
  }
  if (text) element.textContent = text;
  return element;
}

function createOption(value, label) {
  return createElement('option', { value }, label);
}

function fillFilterOptions() {
  const items = state.catalog.items;
  const groups = [...new Set(items.map((item) => item.group))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  const types = [...new Set(items.map((item) => item.type))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  const sections = [...new Set(items.map((item) => item.section))].sort((a, b) => a.localeCompare(b, 'zh-CN'));

  elements.groupFilter.replaceChildren(createOption('all', '全部分组'), ...groups.map((value) => createOption(value, value)));
  elements.typeFilter.replaceChildren(createOption('all', '全部类型'), ...types.map((value) => createOption(value, value)));
  elements.sectionFilter.replaceChildren(createOption('all', '全部栏目'), ...sections.map((value) => createOption(value, value)));
}

function getSearchText(item) {
  const mentionText = item.mentions
    .flatMap((mention) => [mention.issue, mention.issueTitle, mention.section, mention.description])
    .join(' ');
  return normalizeSearch([item.name, item.tagline, item.description, item.url, item.domain, item.group, item.type, item.section, mentionText].join(' '));
}

function getFilteredItems() {
  const query = normalizeSearch(state.query);
  const result = state.catalog.items.filter((item) => {
    if (state.group !== 'all' && item.group !== state.group) return false;
    if (state.type !== 'all' && item.type !== state.type) return false;
    if (state.section !== 'all' && item.section !== state.section) return false;
    return !query || getSearchText(item).includes(query);
  });

  return result.sort((a, b) => {
    if (state.sort === 'oldest') return a.latestIssue - b.latestIssue || a.name.localeCompare(b.name, 'zh-CN');
    if (state.sort === 'name') return a.name.localeCompare(b.name, 'zh-CN') || b.latestIssue - a.latestIssue;
    return b.latestIssue - a.latestIssue || a.name.localeCompare(b.name, 'zh-CN');
  });
}

function addExternalLink(parent, label, href, className = '') {
  const link = createElement('a', {
    className,
    href: safeUrl(href),
    target: '_blank',
    rel: 'noreferrer',
  }, label);
  parent.append(link);
  return link;
}

function renderMentions(item) {
  if (item.mentions.length <= 1) return null;
  const details = createElement('details', { className: 'mention-details' });
  const summary = createElement('summary', {}, `查看 ${item.mentions.length} 次提及`);
  const list = createElement('ul', { className: 'mention-list' });
  for (const mention of item.mentions) {
    const listItem = createElement('li');
    const sourceLabel = createElement('span', { className: 'mention-label' }, `第 ${mention.issue} 期 / ${mention.section}`);
    listItem.append(sourceLabel);
    const description = createElement('span', { className: 'mention-description' }, mention.description);
    listItem.append(description);
    addExternalLink(listItem, '看原文', mention.sourceUrl, 'mention-link');
    list.append(listItem);
  }
  details.append(summary, list);
  return details;
}

function renderCard(item, index) {
  const row = createElement('article', {
    className: 'resource-row',
    dataset: { index },
  });
  const content = createElement('div', { className: 'resource-content' });
  const title = createElement('h2', { className: 'resource-title' });
  addExternalLink(title, item.name, item.url);
  const metadata = createElement('p', { className: 'resource-meta' });
  metadata.append(
    createElement('span', {}, item.type),
    createElement('span', {}, item.section),
    createElement('span', {}, item.domain),
    createElement('span', {}, `第 ${item.latestIssue} 期`),
  );
  const summary = item.tagline ? `${item.tagline}。${item.description}` : item.description;
  content.append(title, metadata, createElement('p', { className: 'resource-summary' }, summary));
  const mentions = renderMentions(item);
  if (mentions) content.append(mentions);

  const actions = createElement('div', { className: 'resource-actions' });
  addExternalLink(actions, '打开', item.url, 'resource-link');
  addExternalLink(actions, '原文', item.mentions[0].sourceUrl, 'resource-link');
  row.append(content, actions);
  return row;
}

function renderCards(items) {
  elements.resourceGrid.replaceChildren(...items.map((item, index) => renderCard(item, index)));
  elements.resourceGrid.hidden = items.length === 0;
  elements.emptyState.hidden = items.length !== 0;
  elements.resultCount.textContent = `显示 ${formatNumber(items.length)} / ${formatNumber(state.catalog.items.length)} 个资源`;
}

function updateView() {
  if (!state.catalog) return;
  const items = getFilteredItems();
  renderCards(items);
}

function resetFilters() {
  state.query = '';
  state.group = 'all';
  state.type = 'all';
  state.section = 'all';
  state.sort = 'latest';
  elements.searchInput.value = '';
  elements.groupFilter.value = 'all';
  elements.typeFilter.value = 'all';
  elements.sectionFilter.value = 'all';
  elements.sortSelect.value = 'latest';
  updateView();
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem('weekly-tools-theme', theme);
  elements.themeToggle.textContent = theme === 'dark' ? '浅色模式' : '深色模式';
  elements.themeToggle.setAttribute('aria-label', theme === 'dark' ? '切换为浅色模式' : '切换为深色模式');
}

function initTheme() {
  const saved = localStorage.getItem('weekly-tools-theme');
  const system = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  setTheme(saved || system);
}

function showError(error) {
  elements.loadingState.hidden = true;
  elements.resourceGrid.hidden = true;
  elements.emptyState.hidden = true;
  elements.errorState.hidden = false;
  elements.errorMessage.textContent = error instanceof Error ? error.message : '请稍后重试。';
}

async function loadCatalog() {
  elements.loadingState.hidden = false;
  elements.resourceGrid.hidden = true;
  elements.emptyState.hidden = true;
  elements.errorState.hidden = true;
  try {
    const response = await fetch(DATA_URL, { cache: 'no-store' });
    if (!response.ok) throw new Error(`数据请求失败：${response.status}`);
    state.catalog = await response.json();
    fillFilterOptions();
    elements.loadingState.hidden = true;
    updateView();
  } catch (error) {
    showError(error);
  }
}

elements.searchInput.addEventListener('input', (event) => {
  state.query = event.target.value;
  updateView();
});
elements.groupFilter.addEventListener('change', (event) => {
  state.group = event.target.value;
  updateView();
});
elements.typeFilter.addEventListener('change', (event) => {
  state.type = event.target.value;
  updateView();
});
elements.sectionFilter.addEventListener('change', (event) => {
  state.section = event.target.value;
  updateView();
});
elements.sortSelect.addEventListener('change', (event) => {
  state.sort = event.target.value;
  updateView();
});
elements.resetButton.addEventListener('click', resetFilters);
elements.emptyResetButton.addEventListener('click', resetFilters);
elements.retryButton.addEventListener('click', loadCatalog);
elements.themeToggle.addEventListener('click', () => {
  setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
});

initTheme();
loadCatalog();
