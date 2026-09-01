const { database } = require('../database/database');

const INCIDENT_STATUSES = ['intermitente', 'falta'];
const INCIDENT_STATUS_SET = new Set(INCIDENT_STATUSES);
const MINUTE_MS = 60 * 1000;
const DEFAULT_PERIOD_MS = 30 * 24 * 60 * MINUTE_MS;

function parseDate(value, fallback) {
  const date = value ? new Date(value) : fallback;

  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    const error = new Error('Periodo de analise invalido');
    error.statusCode = 422;
    throw error;
  }

  return date;
}

function normalizeFilters(options = {}) {
  const toDate = parseDate(options.to, new Date());
  const fromDate = parseDate(options.from, new Date(toDate.getTime() - DEFAULT_PERIOD_MS));

  if (fromDate.getTime() >= toDate.getTime()) {
    const error = new Error('A data inicial deve ser anterior a data final');
    error.statusCode = 422;
    throw error;
  }

  return {
    fromDate,
    toDate,
    neighborhoodId: options.neighborhoodId || null,
    status: options.status || null,
  };
}

function toTimestamp(value) {
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

function createStatusCounter() {
  return {
    normal: 0,
    intermitente: 0,
    falta: 0,
    sem_informacao: 0,
  };
}

function groupHistoryByNeighborhood(historyRows) {
  const grouped = new Map();

  historyRows.forEach((row) => {
    const neighborhoodId = Number(row.neighborhood_id);
    const changedAtMs = toTimestamp(row.changed_at);

    if (!changedAtMs) {
      return;
    }

    if (!grouped.has(neighborhoodId)) {
      grouped.set(neighborhoodId, []);
    }

    grouped.get(neighborhoodId).push({
      id: Number(row.id),
      neighborhoodId,
      status: row.status,
      changedAtMs,
    });
  });

  grouped.forEach((records) => {
    records.sort((left, right) => (
      left.changedAtMs - right.changedAtMs || left.id - right.id
    ));
  });

  return grouped;
}

function addDowntimeInterval(downtimeMs, status, startMs, endMs) {
  if (!INCIDENT_STATUS_SET.has(status) || endMs <= startMs) {
    return;
  }

  downtimeMs[status] += endMs - startMs;
}

function calculateNeighborhoodTimeline(neighborhood, records, fromMs, toMs) {
  const createdAtMs = toTimestamp(neighborhood.created_at);
  const monitoringStartMs = Math.max(fromMs, createdAtMs || fromMs);
  const monitoredMs = Math.max(0, toMs - monitoringStartMs);
  const downtimeMs = { intermitente: 0, falta: 0 };

  if (monitoredMs === 0) {
    return { monitoredMs, downtimeMs };
  }

  const recordBeforeStart = records
    .filter((record) => record.changedAtMs <= monitoringStartMs)
    .at(-1);

  let activeStatus;
  if (recordBeforeStart) {
    activeStatus = recordBeforeStart.status;
  } else if (records.length === 0) {
    // Sem historico, o status atual e o unico estado conhecido do bairro.
    activeStatus = neighborhood.status;
  } else {
    // Antes do primeiro registro historico nao ha evidencia de indisponibilidade.
    activeStatus = 'normal';
  }

  let cursorMs = monitoringStartMs;

  records
    .filter((record) => (
      record.changedAtMs > monitoringStartMs && record.changedAtMs <= toMs
    ))
    .forEach((record) => {
      addDowntimeInterval(downtimeMs, activeStatus, cursorMs, record.changedAtMs);
      activeStatus = record.status;
      cursorMs = record.changedAtMs;
    });

  addDowntimeInterval(downtimeMs, activeStatus, cursorMs, toMs);

  return { monitoredMs, downtimeMs };
}

function getResolvedIncidentDurations(records, fromMs, toMs, statusFilter) {
  const durations = [];
  let activeIncident = null;

  for (const record of records) {
    if (record.changedAtMs > toMs) {
      break;
    }

    if (INCIDENT_STATUS_SET.has(record.status)) {
      if (!activeIncident) {
        activeIncident = {
          startedAtMs: record.changedAtMs,
          statuses: new Set(),
        };
      }

      activeIncident.statuses.add(record.status);
      continue;
    }

    if (record.status === 'normal' && activeIncident) {
      const wasResolvedInPeriod = (
        record.changedAtMs >= fromMs && record.changedAtMs <= toMs
      );
      const matchesStatus = (
        !statusFilter || activeIncident.statuses.has(statusFilter)
      );

      if (wasResolvedInPeriod && matchesStatus) {
        durations.push(record.changedAtMs - activeIncident.startedAtMs);
      }
    }

    // Sem informacao encerra a medicao sem caracterizar recuperacao.
    activeIncident = null;
  }

  return durations;
}

function analyzeDataset(neighborhoodRows, historyRows, filterOptions = {}) {
  const filters = filterOptions.fromDate
    ? filterOptions
    : normalizeFilters(filterOptions);
  const fromMs = filters.fromDate.getTime();
  const toMs = filters.toDate.getTime();
  const historyByNeighborhood = groupHistoryByNeighborhood(historyRows);
  const currentStatus = createStatusCounter();

  const neighborhoodMetrics = neighborhoodRows.map((row) => {
    const neighborhood = {
      id: Number(row.id),
      name: row.bairro,
      status: row.status,
      created_at: row.created_at,
    };

    if (Object.prototype.hasOwnProperty.call(currentStatus, neighborhood.status)) {
      currentStatus[neighborhood.status] += 1;
    }

    const records = historyByNeighborhood.get(neighborhood.id) || [];
    const incidentEvents = records.filter((record) => (
      record.changedAtMs >= fromMs
      && record.changedAtMs <= toMs
      && INCIDENT_STATUS_SET.has(record.status)
    ));
    const timeline = calculateNeighborhoodTimeline(neighborhood, records, fromMs, toMs);
    const selectedIncidentEvents = filters.status
      ? incidentEvents.filter((record) => record.status === filters.status)
      : incidentEvents;
    const filteredDowntimeMs = {
      intermitente: filters.status === 'falta' ? 0 : timeline.downtimeMs.intermitente,
      falta: filters.status === 'intermitente' ? 0 : timeline.downtimeMs.falta,
    };
    const selectedDowntimeMs = filteredDowntimeMs.intermitente + filteredDowntimeMs.falta;

    return {
      neighborhoodId: neighborhood.id,
      name: neighborhood.name,
      monitoredMs: timeline.monitoredMs,
      incidents: {
        total: selectedIncidentEvents.length,
        intermitente: selectedIncidentEvents.filter((record) => record.status === 'intermitente').length,
        falta: selectedIncidentEvents.filter((record) => record.status === 'falta').length,
      },
      downtimeMs: {
        total: selectedDowntimeMs,
        intermitente: filteredDowntimeMs.intermitente,
        falta: filteredDowntimeMs.falta,
      },
      affected: selectedIncidentEvents.length > 0 || selectedDowntimeMs > 0,
      resolvedDurations: getResolvedIncidentDurations(
        records,
        fromMs,
        toMs,
        filters.status
      ),
    };
  });

  const totals = neighborhoodMetrics.reduce((summary, item) => {
    summary.monitoredMs += item.monitoredMs;
    summary.incidents.total += item.incidents.total;
    summary.incidents.intermitente += item.incidents.intermitente;
    summary.incidents.falta += item.incidents.falta;
    summary.downtimeMs.total += item.downtimeMs.total;
    summary.downtimeMs.intermitente += item.downtimeMs.intermitente;
    summary.downtimeMs.falta += item.downtimeMs.falta;

    if (item.affected) {
      summary.affectedNeighborhoods += 1;
    }

    summary.resolvedDurations.push(...item.resolvedDurations);
    return summary;
  }, {
    monitoredMs: 0,
    incidents: { total: 0, intermitente: 0, falta: 0 },
    downtimeMs: { total: 0, intermitente: 0, falta: 0 },
    affectedNeighborhoods: 0,
    resolvedDurations: [],
  });

  const totalResolvedMs = totals.resolvedDurations.reduce(
    (sum, durationMs) => sum + durationMs,
    0
  );
  const mttrMinutes = totals.resolvedDurations.length > 0
    ? Math.round((totalResolvedMs / totals.resolvedDurations.length) / MINUTE_MS)
    : 0;
  const availability = totals.monitoredMs > 0
    ? ((totals.monitoredMs - totals.downtimeMs.total) / totals.monitoredMs) * 100
    : 0;
  const intermitenteMinutes = Math.round(totals.downtimeMs.intermitente / MINUTE_MS);
  const faltaMinutes = Math.round(totals.downtimeMs.falta / MINUTE_MS);
  const totalDowntimeMinutes = filters.status === 'intermitente'
    ? intermitenteMinutes
    : filters.status === 'falta'
      ? faltaMinutes
      : intermitenteMinutes + faltaMinutes;

  return {
    period: {
      from: filters.fromDate.toISOString(),
      to: filters.toDate.toISOString(),
    },
    filters: {
      neighborhood_id: filters.neighborhoodId,
      status: filters.status,
    },
    now: {
      total: neighborhoodRows.length,
      ...currentStatus,
    },
    incidents: {
      total: totals.incidents.total,
      intermitente: totals.incidents.intermitente,
      falta: totals.incidents.falta,
      affected_neighborhoods: totals.affectedNeighborhoods,
    },
    downtime: {
      total_min: totalDowntimeMinutes,
      intermitente_min: intermitenteMinutes,
      falta_min: faltaMinutes,
    },
    mttr_min: mttrMinutes,
    resolved_incidents: totals.resolvedDurations.length,
    availability_pct: Number(Math.max(0, Math.min(100, availability)).toFixed(2)),
    neighborhoodMetrics,
  };
}

function sortByMetric(items, metricSelector) {
  return [...items].sort((left, right) => {
    const metricDifference = metricSelector(right) - metricSelector(left);
    return metricDifference || left.name.localeCompare(right.name, 'pt-BR');
  });
}

function buildRankings(analysis, limit = 5) {
  const byIncidents = sortByMetric(
    analysis.neighborhoodMetrics.filter((item) => item.incidents.total > 0),
    (item) => item.incidents.total
  ).slice(0, limit).map((item) => ({
    neighborhood_id: item.neighborhoodId,
    name: item.name,
    count: item.incidents.total,
    intermitente: item.incidents.intermitente,
    falta: item.incidents.falta,
  }));

  const byDowntime = sortByMetric(
    analysis.neighborhoodMetrics.filter((item) => item.downtimeMs.total > 0),
    (item) => item.downtimeMs.total
  ).slice(0, limit).map((item) => {
    const intermitenteMinutes = Math.round(item.downtimeMs.intermitente / MINUTE_MS);
    const faltaMinutes = Math.round(item.downtimeMs.falta / MINUTE_MS);
    const totalMinutes = analysis.filters.status === 'intermitente'
      ? intermitenteMinutes
      : analysis.filters.status === 'falta'
        ? faltaMinutes
        : intermitenteMinutes + faltaMinutes;

    return {
      neighborhood_id: item.neighborhoodId,
      name: item.name,
      minutes: totalMinutes,
      intermitente_min: intermitenteMinutes,
      falta_min: faltaMinutes,
    };
  });

  return {
    by_incidents: byIncidents,
    by_downtime_min: byDowntime,
  };
}

function buildAdministrativeReportData(
  neighborhoodRows,
  historyRows,
  filterOptions = {},
  metadata = {}
) {
  const filters = filterOptions.fromDate
    ? filterOptions
    : normalizeFilters(filterOptions);
  const analysis = analyzeDataset(neighborhoodRows, historyRows, filters);
  const fromMs = filters.fromDate.getTime();
  const toMs = filters.toDate.getTime();
  const selectedNeighborhood = neighborhoodRows.find(
    (row) => Number(row.id) === Number(filters.neighborhoodId)
  );

  const incidentHistory = historyRows
    .filter((row) => {
      const changedAtMs = toTimestamp(row.changed_at);
      return changedAtMs !== null
        && changedAtMs >= fromMs
        && changedAtMs <= toMs
        && INCIDENT_STATUS_SET.has(row.status)
        && (!filters.status || row.status === filters.status);
    })
    .sort((left, right) => {
      const timeDifference = toTimestamp(right.changed_at) - toTimestamp(left.changed_at);
      return timeDifference || Number(right.id) - Number(left.id);
    })
    .map((row) => ({
      id: Number(row.id),
      neighborhood_id: Number(row.neighborhood_id),
      neighborhood_name: row.neighborhood_name,
      status: row.status,
      changed_at: new Date(row.changed_at).toISOString(),
      changed_by: row.changed_by ? Number(row.changed_by) : null,
      changed_by_name: row.changed_by_name || null,
      changed_by_email: row.changed_by_email || null,
      source: row.source || null,
      notes: row.notes || null,
    }));

  return {
    generated_at: metadata.generatedAt
      ? new Date(metadata.generatedAt).toISOString()
      : new Date().toISOString(),
    generated_by: {
      id: metadata.user?.id || null,
      name: metadata.user?.nome || metadata.user?.name || null,
      email: metadata.user?.email || null,
    },
    period: analysis.period,
    filters: {
      ...analysis.filters,
      neighborhood_name: selectedNeighborhood?.bairro || null,
    },
    incident_history: incidentHistory,
    rankings: buildRankings(analysis, neighborhoodRows.length),
  };
}

function startOfBucket(value, granularity) {
  const date = new Date(value);

  if (granularity === 'month') {
    date.setDate(1);
    date.setHours(0, 0, 0, 0);
  } else if (granularity === 'week') {
    const daysSinceMonday = (date.getDay() + 6) % 7;
    date.setDate(date.getDate() - daysSinceMonday);
    date.setHours(0, 0, 0, 0);
  } else if (granularity === 'day') {
    date.setHours(0, 0, 0, 0);
  } else {
    date.setMinutes(0, 0, 0);
  }

  return date;
}

function advanceBucket(value, granularity) {
  const date = new Date(value);

  if (granularity === 'month') {
    date.setMonth(date.getMonth() + 1);
  } else if (granularity === 'week') {
    date.setDate(date.getDate() + 7);
  } else if (granularity === 'day') {
    date.setDate(date.getDate() + 1);
  } else {
    date.setHours(date.getHours() + 1);
  }

  return date;
}

function buildTimeseries(historyRows, filterOptions = {}, granularity = 'day') {
  const filters = filterOptions.fromDate
    ? filterOptions
    : normalizeFilters(filterOptions);
  const pointsByDate = new Map();
  const endBucket = startOfBucket(filters.toDate, granularity).getTime();
  let bucket = startOfBucket(filters.fromDate, granularity);
  let generatedPoints = 0;

  while (bucket.getTime() <= endBucket && generatedPoints < 5000) {
    const date = bucket.toISOString();
    pointsByDate.set(date, {
      date,
      count: 0,
      intermitente: 0,
      falta: 0,
    });
    bucket = advanceBucket(bucket, granularity);
    generatedPoints += 1;
  }

  historyRows.forEach((row) => {
    const changedAt = new Date(row.changed_at);
    const changedAtMs = changedAt.getTime();
    const isInPeriod = (
      changedAtMs >= filters.fromDate.getTime()
      && changedAtMs <= filters.toDate.getTime()
    );
    const matchesStatus = (
      INCIDENT_STATUS_SET.has(row.status)
      && (!filters.status || row.status === filters.status)
    );

    if (!isInPeriod || !matchesStatus) {
      return;
    }

    const bucketKey = startOfBucket(changedAt, granularity).toISOString();
    const point = pointsByDate.get(bucketKey);

    if (point) {
      point.count += 1;
      point[row.status] += 1;
    }
  });

  return Array.from(pointsByDate.values());
}

class AnalyticsService {
  async ensureDatabase() {
    if (!database.getSequelize()) {
      await database.initialize();
    }

    const sequelize = database.getSequelize();
    if (!sequelize) {
      throw new Error('Banco de dados nao disponivel para analises');
    }

    return sequelize;
  }

  async loadDataset(filters) {
    const sequelize = await this.ensureDatabase();
    const neighborhoodWhere = filters.neighborhoodId
      ? 'WHERE id = :neighborhoodId'
      : '';
    const neighborhoods = await sequelize.query(`
      SELECT id, bairro, status, created_at
      FROM neighborhood_status
      ${neighborhoodWhere}
      ORDER BY bairro ASC
    `, {
      replacements: { neighborhoodId: filters.neighborhoodId },
      type: sequelize.QueryTypes.SELECT,
    });

    if (neighborhoods.length === 0) {
      return { neighborhoods: [], history: [] };
    }

    const neighborhoodIds = neighborhoods.map((item) => Number(item.id));
    const history = await sequelize.query(`
      SELECT
        sh.id,
        sh.neighborhood_id,
        ns.bairro AS neighborhood_name,
        sh.status,
        sh.changed_at,
        sh.changed_by,
        users.nome AS changed_by_name,
        users.email AS changed_by_email,
        sh.source,
        sh.notes
      FROM status_history sh
      JOIN neighborhood_status ns ON ns.id = sh.neighborhood_id
      LEFT JOIN users ON users.id = sh.changed_by
      WHERE sh.neighborhood_id IN (:neighborhoodIds)
      ORDER BY sh.neighborhood_id ASC, sh.changed_at ASC, sh.id ASC
    `, {
      replacements: { neighborhoodIds },
      type: sequelize.QueryTypes.SELECT,
    });

    return { neighborhoods, history };
  }

  async getOverview(options = {}) {
    const filters = normalizeFilters(options);
    const dataset = await this.loadDataset(filters);
    const analysis = analyzeDataset(dataset.neighborhoods, dataset.history, filters);

    const { neighborhoodMetrics, ...overview } = analysis;
    return overview;
  }

  async getRanking(options = {}) {
    const filters = normalizeFilters(options);
    const dataset = await this.loadDataset(filters);
    const analysis = analyzeDataset(dataset.neighborhoods, dataset.history, filters);

    return buildRankings(analysis);
  }

  async getIncidentTimeseries(options = {}) {
    const filters = normalizeFilters(options);
    const dataset = await this.loadDataset(filters);
    const granularity = options.granularity || 'day';

    return {
      granularity,
      points: buildTimeseries(dataset.history, filters, granularity),
    };
  }

  async getAdministrativeReport(options = {}, user = null) {
    const filters = normalizeFilters(options);
    const dataset = await this.loadDataset(filters);

    return buildAdministrativeReportData(
      dataset.neighborhoods,
      dataset.history,
      filters,
      { user }
    );
  }
}

module.exports = {
  AnalyticsService,
  analyzeDataset,
  buildAdministrativeReportData,
  buildRankings,
  buildTimeseries,
  normalizeFilters,
};
