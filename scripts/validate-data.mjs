import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const EXPECTED_START = 226;
const EXPECTED_END = 275;
const EXPECTED_ISSUE_COUNT = EXPECTED_END - EXPECTED_START + 1;

function fail(message) {
  throw new Error(`Validation failed: ${message}`);
}

function assert(condition, message) {
  if (!condition) fail(message);
}

function isHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

async function main() {
  const catalog = JSON.parse(await readFile(resolve('data/catalog.json'), 'utf8'));
  const { meta, issues, items } = catalog;
  assert(meta?.issueStart === EXPECTED_START, `issueStart should be ${EXPECTED_START}`);
  assert(meta?.issueEnd === EXPECTED_END, `issueEnd should be ${EXPECTED_END}`);
  assert(meta?.issueCount === EXPECTED_ISSUE_COUNT, `issueCount should be ${EXPECTED_ISSUE_COUNT}`);
  assert(Array.isArray(issues) && issues.length === EXPECTED_ISSUE_COUNT, 'issue list must contain 50 issues');
  assert(Array.isArray(items) && items.length > 0, 'resource list must not be empty');

  const issueNumbers = issues.map((issue) => issue.issue);
  assert(new Set(issueNumbers).size === issueNumbers.length, 'issue numbers must be unique');
  assert(Math.min(...issueNumbers) === EXPECTED_START && Math.max(...issueNumbers) === EXPECTED_END, 'issue range is incomplete');

  const ids = new Set();
  const canonicalUrls = new Set();
  let mentionCount = 0;
  const computedTypeCounts = {};
  const computedGroupCounts = {};

  for (const item of items) {
    assert(item.id && !ids.has(item.id), `duplicate or empty item id: ${item.id}`);
    ids.add(item.id);
    assert(item.name, `item ${item.id} has no name`);
    assert(isHttpUrl(item.url), `item ${item.id} has an invalid resource URL`);
    assert(item.canonicalUrl && !canonicalUrls.has(item.canonicalUrl), `duplicate canonical URL: ${item.canonicalUrl}`);
    canonicalUrls.add(item.canonicalUrl);
    assert(item.type && item.group, `item ${item.id} is missing classification`);
    assert(Array.isArray(item.mentions) && item.mentions.length > 0, `item ${item.id} has no mentions`);
    assert(item.mentionCount === item.mentions.length, `item ${item.id} has a stale mention count`);
    computedTypeCounts[item.type] = (computedTypeCounts[item.type] || 0) + 1;
    computedGroupCounts[item.group] = (computedGroupCounts[item.group] || 0) + 1;

    for (const mention of item.mentions) {
      mentionCount += 1;
      assert(mention.issue >= EXPECTED_START && mention.issue <= EXPECTED_END, `item ${item.id} has an issue outside the selected range`);
      assert(mention.sourceUrl === `https://weekly.tw93.fun/posts/${mention.issue}`, `item ${item.id} has an invalid source URL`);
      assert(mention.title && mention.description, `item ${item.id} has an incomplete mention`);
      assert(isHttpUrl(mention.url), `item ${item.id} has an invalid mention URL`);
    }
  }

  assert(meta.stats.mentionCount === mentionCount, 'mentionCount does not match the mention list');
  assert(meta.stats.resourceCount === items.length, 'resourceCount does not match the item list');
  assert(JSON.stringify(meta.stats.typeCounts) === JSON.stringify(computedTypeCounts), 'typeCounts do not match the item list');
  assert(JSON.stringify(meta.stats.groupCounts) === JSON.stringify(computedGroupCounts), 'groupCounts do not match the item list');

  console.log(`Validated ${issues.length} issues, ${mentionCount} mentions, ${items.length} unique resources, required fields, links, ranges, and computed stats.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
