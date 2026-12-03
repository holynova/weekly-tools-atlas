import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const SOURCE_ORIGIN = 'https://weekly.tw93.fun';
const LATEST_ISSUE = 275;
const ISSUE_COUNT = 50;
const FIRST_ISSUE = LATEST_ISSUE - ISSUE_COUNT + 1;
const DATA_PATH = resolve('data/catalog.json');
const API_INDEX_URL = `${SOURCE_ORIGIN}/api/index.json`;
const POSTS_INDEX_URL = `${SOURCE_ORIGIN}/api/posts.json`;

const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

function cleanText(value = '') {
  return value
    .replace(/<img\b[^>]*>/gi, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<https?:\/\/[^>]+>/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeSection(value) {
  return value.replace(/^\d+\.\s*/, '').trim();
}

function extractUrls(value = '') {
  const urls = [];
  const pattern = /(?:<((?:https?):\/\/[^>\s]+)>|\[((?:[^\]])*)\]\(((?:https?):\/\/[^)\s]+)\)|((?:https?):\/\/[^\s)>]+))/g;
  for (const match of value.matchAll(pattern)) {
    const candidate = match[1] || match[3] || match[4];
    if (!candidate) continue;
    const cleaned = candidate.replace(/[.,;!?，。；！？]+$/u, '');
    if (!urls.includes(cleaned)) urls.push(cleaned);
  }
  return urls;
}

function isImageLine(line) {
  return /^\s*!\[|^\s*<img\b/i.test(line);
}

function splitTitle(rawTitle) {
  const title = cleanText(rawTitle);
  const separatorIndex = title.search(/[：:]/u);
  if (separatorIndex > 0 && separatorIndex < 36) {
    return {
      name: title.slice(0, separatorIndex).trim(),
      tagline: title.slice(separatorIndex + 1).trim(),
      titleRaw: title,
    };
  }
  return { name: title, tagline: '', titleRaw: title };
}

function getDomain(rawUrl) {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function isShareUrl(rawUrl) {
  const hostname = getDomain(rawUrl);
  return hostname !== 'weekly.tw93.fun' && hostname !== 'cdn.tw93.fun';
}

function isAuthorOwned(rawUrl) {
  const hostname = getDomain(rawUrl);
  if (hostname === 'tw93.fun' || hostname.endsWith('.tw93.fun')) return true;
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname === 'github.com' && parsed.pathname.toLowerCase().startsWith('/tw93/');
  } catch {
    return false;
  }
}

function classifyLink(rawUrl, section, title, description) {
  const hostname = getDomain(rawUrl);
  const haystack = `${rawUrl} ${section} ${title} ${description}`.toLowerCase();
  if (hostname === 'x.com' || hostname === 'twitter.com' || hostname === 't.co') {
    return { type: '社交内容', group: '文章与观点' };
  }
  if (
    /(?:latent\.space|medium\.com|substack\.com|zhihu\.com|juejin\.cn|mp\.weixin\.qq\.com|blogspot\.|wordpress\.)/i.test(hostname) ||
    /\/p\/|\/article|\/posts?\/|\/news\//i.test(rawUrl)
  ) {
    return { type: '文章', group: '文章与观点' };
  }
  if (
    hostname === 'github.com' ||
    section.includes('工具') ||
    section.includes('产品') ||
    /\b(cli|sdk|api|agent|terminal|plugin|extension|app|macos|开源|工具|产品)\b/i.test(haystack)
  ) {
    return { type: '工具与产品', group: '工具与产品' };
  }
  if (
    /\b(blog|article|post|news|medium|substack|latent\.space|zhihu|juejin|mp\.weixin|公众号|文章|评价|趋势)\b/i.test(haystack)
  ) {
    return { type: '文章', group: '文章与观点' };
  }
  if (section.includes('看看') || section.includes('工具') || section.includes('推荐')) {
    return { type: '网站', group: '网站与体验' };
  }
  return { type: '其他分享', group: '其他分享' };
}

function canonicalize(rawUrl) {
  const parsed = new URL(rawUrl);
  parsed.hash = '';
  for (const key of [...parsed.searchParams.keys()]) {
    if (key.toLowerCase().startsWith('utm_')) parsed.searchParams.delete(key);
  }
  if (parsed.pathname.length > 1) parsed.pathname = parsed.pathname.replace(/\/+$/, '');
  return parsed.toString();
}

function parseEntries(markdown, issue) {
  const lines = markdown.split(/\r?\n/);
  const entries = [];
  let section = '未分类';

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index].trim();
    const heading = line.match(/^##\s+(.+)/u);
    if (heading) {
      section = normalizeSection(cleanText(heading[1]));
      continue;
    }

    const titleMatch = line.match(/^\*\*(.+?)\*\*$/u);
    if (!titleMatch || section === '未分类') continue;

    let urlIndex = -1;
    let urls = [];
    for (let cursor = index + 1; cursor < Math.min(index + 6, lines.length); cursor += 1) {
      if (/^##\s+/u.test(lines[cursor]) || /^\*\*/u.test(lines[cursor].trim())) break;
      const candidateUrls = extractUrls(lines[cursor]).filter(isShareUrl);
      if (candidateUrls.length > 0) {
        urlIndex = cursor;
        urls = candidateUrls;
        break;
      }
    }
    if (urlIndex < 0) continue;

    const title = splitTitle(titleMatch[1]);
    const descriptionLines = [];
    for (let cursor = urlIndex + 1; cursor < lines.length; cursor += 1) {
      const contentLine = lines[cursor].trim();
      if (!contentLine || /^##\s+/u.test(contentLine) || /^\*\*/u.test(contentLine) || isImageLine(contentLine)) break;
      if (extractUrls(contentLine).length > 0) continue;
      descriptionLines.push(contentLine);
    }
    const description = cleanText(descriptionLines.join(' ')) || title.tagline || '原文未提供独立简介';
    const classification = classifyLink(urls[0], section, title.titleRaw, description);

    entries.push({
      title: title.name || title.titleRaw,
      tagline: title.tagline,
      titleRaw: title.titleRaw,
      description,
      url: urls[0],
      urls,
      canonicalUrl: canonicalize(urls[0]),
      domain: getDomain(urls[0]),
      type: classification.type,
      group: classification.group,
      section,
      authorOwned: isAuthorOwned(urls[0]),
      issue: issue.issue,
      issueTitle: issue.title,
      date: issue.date,
      sourceUrl: issue.url,
    });
  }

  return entries;
}

async function fetchJson(url, attempts = 3) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { accept: 'application/json' } });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      return await response.json();
    } catch (error) {
      lastError = error;
      if (attempt < attempts - 1) await sleep(350 * (attempt + 1));
    }
  }
  throw new Error(`${url} 请求失败: ${lastError?.message || '未知错误'}`);
}

async function mapWithConcurrency(values, concurrency, mapper) {
  const results = new Array(values.length);
  let cursor = 0;
  async function worker() {
    while (cursor < values.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await mapper(values[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, values.length) }, worker));
  return results;
}

function buildCatalog(issueDetails, postsIndex) {
  const issues = issueDetails.map((issue) => ({
    issue: issue.issue,
    title: issue.title,
    name: issue.name || issue.title.replace(/^第\s*\d+\s*期\s*[-：]\s*/u, ''),
    date: issue.date,
    description: issue.description || '',
    url: issue.url,
    markdownUrl: issue.markdownUrl,
    coverImage: issue.coverImage || null,
  }));

  const issueMap = new Map(issues.map((issue) => [issue.issue, issue]));
  const mentions = issueDetails.flatMap((issue) => parseEntries(issue.contentMarkdown || '', issue));
  const itemMap = new Map();

  for (const mention of mentions) {
    const existing = itemMap.get(mention.canonicalUrl);
    const mentionRecord = {
      issue: mention.issue,
      issueTitle: mention.issueTitle,
      date: mention.date,
      section: mention.section,
      title: mention.title,
      tagline: mention.tagline,
      titleRaw: mention.titleRaw,
      description: mention.description,
      url: mention.url,
      sourceUrl: mention.sourceUrl,
    };
    if (existing) {
      existing.mentions.push(mentionRecord);
      continue;
    }
    itemMap.set(mention.canonicalUrl, {
      id: `resource-${itemMap.size + 1}`,
      name: mention.title,
      tagline: mention.tagline,
      titleRaw: mention.titleRaw,
      description: mention.description,
      url: mention.url,
      canonicalUrl: mention.canonicalUrl,
      domain: mention.domain,
      type: mention.type,
      group: mention.group,
      section: mention.section,
      authorOwned: mention.authorOwned,
      mentions: [mentionRecord],
    });
  }

  const items = [...itemMap.values()]
    .map((item) => {
      item.mentions.sort((a, b) => b.issue - a.issue);
      const latest = item.mentions[0];
      item.name = latest.title || item.name;
      item.tagline = latest.tagline || item.tagline;
      item.titleRaw = latest.titleRaw || item.titleRaw;
      item.description = latest.description || item.description;
      item.section = latest.section || item.section;
      item.mentionCount = item.mentions.length;
      item.latestIssue = latest.issue;
      item.latestDate = latest.date;
      return item;
    })
    .sort((a, b) => b.latestIssue - a.latestIssue || a.name.localeCompare(b.name, 'zh-CN'));

  const typeCounts = Object.fromEntries(
    [...new Set(items.map((item) => item.type))].map((type) => [type, items.filter((item) => item.type === type).length]),
  );
  const groupCounts = Object.fromEntries(
    [...new Set(items.map((item) => item.group))].map((group) => [group, items.filter((item) => item.group === group).length]),
  );

  return {
    meta: {
      title: '潮流周刊资源索引',
      source: SOURCE_ORIGIN,
      api: `${SOURCE_ORIGIN}/api/posts/{issue}.json`,
      issueStart: FIRST_ISSUE,
      issueEnd: LATEST_ISSUE,
      issueCount: issueDetails.length,
      generatedAt: new Date().toISOString(),
      latestIssue: postsIndex.latestIssue || LATEST_ISSUE,
      sourceIssueCount: postsIndex.count || null,
      coverImage: issueMap.get(LATEST_ISSUE)?.coverImage || `${SOURCE_ORIGIN}/assets/${LATEST_ISSUE}.jpg`,
      stats: {
        mentionCount: mentions.length,
        resourceCount: items.length,
        typeCounts,
        groupCounts,
      },
    },
    issues,
    items,
  };
}

async function main() {
  const [apiIndex, postsIndex] = await Promise.all([fetchJson(API_INDEX_URL), fetchJson(POSTS_INDEX_URL)]);
  if (apiIndex?.counts?.latestIssue < LATEST_ISSUE) {
    throw new Error(`源站最新期数为 ${apiIndex.counts.latestIssue}，不足以获取第 ${LATEST_ISSUE} 期`);
  }

  const issueNumbers = Array.from({ length: ISSUE_COUNT }, (_, index) => LATEST_ISSUE - index);
  const issueDetails = await mapWithConcurrency(issueNumbers, 6, async (issueNumber) => {
    const issue = await fetchJson(`${SOURCE_ORIGIN}/api/posts/${issueNumber}.json`);
    if (issue.issue !== issueNumber || typeof issue.contentMarkdown !== 'string') {
      throw new Error(`第 ${issueNumber} 期返回内容不完整`);
    }
    return issue;
  });

  const catalog = buildCatalog(issueDetails, postsIndex);
  const temporaryPath = `${DATA_PATH}.tmp`;
  await mkdir(dirname(DATA_PATH), { recursive: true });
  await writeFile(temporaryPath, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');
  await rename(temporaryPath, DATA_PATH);
  console.log(`Collected ${catalog.meta.issueCount} issues, ${catalog.meta.stats.mentionCount} mentions, ${catalog.meta.stats.resourceCount} unique resources.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
