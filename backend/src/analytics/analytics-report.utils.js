const STATUS_LABELS = {
  normal: 'Normal',
  intermitente: 'Intermitência',
  falta: 'Falta de água',
  sem_informacao: 'Sem informação',
};

const SOURCE_LABELS = {
  manual: 'Manual',
  system: 'Sistema',
  migration: 'Migração',
};

const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const datePartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function formatDateTime(value) {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return dateTimeFormatter.format(date).replace(',', '');
}

function getStatusLabel(status) {
  return STATUS_LABELS[status] || status || 'Não informado';
}

function getSourceLabel(source) {
  return SOURCE_LABELS[source] || source || 'Não informada';
}

function getGeneratedByLabel(generatedBy = {}) {
  if (generatedBy.name && generatedBy.email) {
    return `${generatedBy.name} (${generatedBy.email})`;
  }

  return generatedBy.name || generatedBy.email || 'Usuário autenticado';
}

function buildReportScopeDescription(report) {
  const neighborhood = report.filters.neighborhood_name || 'Todos os bairros';
  const incidentType = report.filters.status
    ? getStatusLabel(report.filters.status)
    : 'Intermitência e falta de água';

  return `Período: ${formatDateTime(report.period.from)} até ${formatDateTime(report.period.to)} (Brasília) | Bairro: ${neighborhood} | Ocorrência: ${incidentType}`;
}

function buildReportFilename(extension, generatedAt = new Date()) {
  const parts = datePartsFormatter.formatToParts(new Date(generatedAt));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `relatorio-administrativo-${values.year}-${values.month}-${values.day}.${extension}`;
}

module.exports = {
  buildReportFilename,
  buildReportScopeDescription,
  formatDateTime,
  getGeneratedByLabel,
  getSourceLabel,
  getStatusLabel,
};
