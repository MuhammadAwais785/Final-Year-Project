const DEFAULT_IN_CHUNK_SIZE = 200;

/**
 * Splits an identifier list into bounded chunks to stay well under PostgREST URL limits.
 */
function chunkArray(items, size = DEFAULT_IN_CHUNK_SIZE) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const chunks = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Applies SQL limit and offset via PostgREST .range() when offset > 0.
 */
function applyLimitAndOffset(query, limit, offset = 0) {
  if (offset > 0 && typeof query.range === 'function') {
    return query.range(offset, offset + limit - 1);
  }
  return query.limit(limit);
}

/**
 * Collects all matching pages sequentially until fewer than pageSize rows return or maxRows is reached.
 */
async function fetchAllPaged(fetchPage, { pageSize = 500, maxRows = 10000 } = {}) {
  const all = [];
  for (let offset = 0; offset < maxRows; offset += pageSize) {
    const batchLimit = Math.min(pageSize, maxRows - offset);
    const page = await fetchPage(offset, batchLimit);
    all.push(...page);
    if (page.length < batchLimit) break;
  }
  return all;
}

module.exports = {
  DEFAULT_IN_CHUNK_SIZE,
  chunkArray,
  applyLimitAndOffset,
  fetchAllPaged
};
