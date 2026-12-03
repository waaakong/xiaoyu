const number = value => Number.isFinite(value) && value >= 0 ? value : null;
const label = value => typeof value === 'string' && value.trim() ? value : null;
const phases = ['queueMs','batchWaitMs','speechMs','preparationMs','threadMs','firstOutputMs','generationMs','modelMs','deliveryMs'];

export function readUsageRecords(db) {
  const rows = db.prepare('SELECT id,created,scope,data FROM usage ORDER BY id DESC LIMIT 1000').all();
  return rows.map(({id, created, scope, data}) => {
    let record;
    try { record = JSON.parse(data) ?? {}; } catch { record = {}; }
    const usage = record.last ?? record.total ?? record;
    const timing = record.timing ?? {};
    const status = label(record.status) ?? label(record.outcome);
    return {
      id, created, scope, kind:label(record.kind), status:status === 'error' ? 'failed' : status,
      engine:label(record.engine), model:label(record.model), runId:label(record.runId), errorCode:label(record.errorCode),
      totalMs:number(timing.totalMs ?? record.totalMs),
      phases:Object.fromEntries(phases.filter(k=>number(timing[k]) !== null).map(k=>[k,timing[k]])),
      input:number(usage.inputTokens), cached:number(usage.cachedInputTokens), output:number(usage.outputTokens)
    };
  });
}
