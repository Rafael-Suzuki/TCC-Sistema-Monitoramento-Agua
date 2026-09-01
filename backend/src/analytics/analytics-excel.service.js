const ExcelJS = require('exceljs');
const {
  buildReportFilename,
  buildReportScopeDescription,
  formatDateTime,
  getGeneratedByLabel,
  getSourceLabel,
  getStatusLabel,
} = require('./analytics-report.utils');

const COLORS = {
  primary: '1F4E78',
  border: 'CBD5E1',
  muted: '526072',
  white: 'FFFFFF',
  stripe: 'F5F7FA',
};


function applyThinBorder(cell) {
  cell.border = {
    top: { style: 'thin', color: { argb: COLORS.border } },
    left: { style: 'thin', color: { argb: COLORS.border } },
    bottom: { style: 'thin', color: { argb: COLORS.border } },
    right: { style: 'thin', color: { argb: COLORS.border } },
  };
}

function styleTitleRow(row) {
  row.height = 30;
  row.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.primary } };
    cell.font = { bold: true, color: { argb: COLORS.white }, size: 16 };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });
}

function styleHeaderRow(row) {
  row.height = 24;
  row.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.primary } };
    cell.font = { bold: true, color: { argb: COLORS.white } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    applyThinBorder(cell);
  });
}

function configureWorksheet(worksheet, orientation = 'landscape') {
  worksheet.properties.defaultRowHeight = 20;
  worksheet.pageSetup = {
    orientation,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    paperSize: 9,
    margins: {
      left: 0.3,
      right: 0.3,
      top: 0.5,
      bottom: 0.5,
      header: 0.2,
      footer: 0.2,
    },
  };
  worksheet.headerFooter.oddFooter = 'Página &P de &N';
}

function addTabularWorksheet(workbook, options) {
  const {
    name,
    title,
    description,
    columns,
    rows,
    emptyMessage = 'Nenhum registro encontrado para os filtros selecionados.',
  } = options;
  const worksheet = workbook.addWorksheet(name);
  const lastColumn = columns.length;

  configureWorksheet(worksheet);
  worksheet.columns = columns.map((column) => ({
    key: column.key,
    width: column.width || 18,
  }));

  worksheet.mergeCells(1, 1, 1, lastColumn);
  worksheet.getCell(1, 1).value = title;
  styleTitleRow(worksheet.getRow(1));

  worksheet.mergeCells(2, 1, 2, lastColumn);
  worksheet.getCell(2, 1).value = description;
  worksheet.getCell(2, 1).font = { color: { argb: COLORS.muted }, italic: true };
  worksheet.getCell(2, 1).alignment = { vertical: 'middle', wrapText: true };
  worksheet.getRow(2).height = 42;

  const headerRow = worksheet.getRow(4);
  columns.forEach((column, index) => {
    headerRow.getCell(index + 1).value = column.header;
  });
  styleHeaderRow(headerRow);

  rows.forEach((item, rowIndex) => {
    const row = worksheet.addRow(columns.map((column) => column.value(item, rowIndex)));
    row.eachCell((cell, columnIndex) => {
      const column = columns[columnIndex - 1];
      applyThinBorder(cell);
      cell.alignment = {
        vertical: 'top',
        horizontal: column.align || 'left',
        wrapText: true,
      };

      if (column.numFmt && typeof cell.value === 'number') {
        cell.numFmt = column.numFmt;
      }

      if (rowIndex % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.stripe } };
      }
    });
  });

  if (rows.length === 0) {
    worksheet.mergeCells(5, 1, 5, lastColumn);
    worksheet.getCell(5, 1).value = emptyMessage;
    worksheet.getCell(5, 1).font = { italic: true, color: { argb: COLORS.muted } };
    worksheet.getCell(5, 1).alignment = { horizontal: 'center', vertical: 'middle' };
    worksheet.getRow(5).height = 28;
  }

  worksheet.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4, column: lastColumn },
  };
  worksheet.views = [{ state: 'frozen', ySplit: 4 }];

  return worksheet;
}

function buildAdministrativeWorkbook(report) {
  const workbook = new ExcelJS.Workbook();
  const scopeDescription = buildReportScopeDescription(report);
  workbook.creator = 'Sistema de Monitoramento de Água';
  workbook.lastModifiedBy = getGeneratedByLabel(report.generated_by);
  workbook.created = new Date(report.generated_at);
  workbook.modified = new Date(report.generated_at);
  workbook.title = 'Relatório Administrativo de Monitoramento de Água';
  workbook.subject = 'Histórico e rankings de incidentes dos bairros';
  workbook.company = 'Sistema de Monitoramento de Água';

  addTabularWorksheet(workbook, {
    name: 'Histórico de incidentes',
    title: 'Histórico de incidentes',
    description: `Intermitências e faltas de água registradas dentro dos filtros selecionados.\n${scopeDescription}`,
    columns: [
      { key: 'id', header: 'ID', width: 10, align: 'center', value: (item) => item.id },
      { key: 'date', header: 'Data e hora (Brasília)', width: 25, value: (item) => formatDateTime(item.changed_at) },
      { key: 'name', header: 'Bairro', width: 32, value: (item) => item.neighborhood_name },
      { key: 'status', header: 'Ocorrência', width: 20, value: (item) => getStatusLabel(item.status) },
      { key: 'operator', header: 'Operador', width: 30, value: (item) => item.changed_by_name || item.changed_by_email || 'Não informado' },
      { key: 'source', header: 'Origem', width: 16, value: (item) => getSourceLabel(item.source) },
      { key: 'notes', header: 'Observações', width: 48, value: (item) => item.notes || '' },
    ],
    rows: report.incident_history,
  });

  addTabularWorksheet(workbook, {
    name: 'Ranking por incidentes',
    title: 'Ranking por incidentes',
    description: `Bairros ordenados pela quantidade de ocorrências iniciadas no período.\n${scopeDescription}`,
    columns: [
      { key: 'position', header: 'Posição', width: 11, align: 'center', value: (_, index) => index + 1 },
      { key: 'name', header: 'Bairro', width: 36, value: (item) => item.name },
      { key: 'count', header: 'Total de incidentes', width: 20, align: 'center', value: (item) => item.count },
      { key: 'intermitente', header: 'Intermitências', width: 18, align: 'center', value: (item) => item.intermitente },
      { key: 'falta', header: 'Faltas de água', width: 18, align: 'center', value: (item) => item.falta },
    ],
    rows: report.rankings.by_incidents,
  });

  addTabularWorksheet(workbook, {
    name: 'Ranking por downtime',
    title: 'Ranking por downtime',
    description: `Bairros ordenados pelo tempo acumulado de indisponibilidade no período.\n${scopeDescription}`,
    columns: [
      { key: 'position', header: 'Posição', width: 11, align: 'center', value: (_, index) => index + 1 },
      { key: 'name', header: 'Bairro', width: 36, value: (item) => item.name },
      { key: 'total', header: 'Downtime total (min)', width: 21, align: 'center', value: (item) => item.minutes },
      { key: 'intermitente', header: 'Intermitência (min)', width: 21, align: 'center', value: (item) => item.intermitente_min },
      { key: 'falta', header: 'Falta de água (min)', width: 21, align: 'center', value: (item) => item.falta_min },
    ],
    rows: report.rankings.by_downtime_min,
  });

  return workbook;
}

async function createAdministrativeExcel(report) {
  const workbook = buildAdministrativeWorkbook(report);
  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

function buildAdministrativeExcelFilename(generatedAt = new Date()) {
  return buildReportFilename('xlsx', generatedAt);
}

module.exports = {
  buildAdministrativeExcelFilename,
  buildAdministrativeWorkbook,
  createAdministrativeExcel,
  formatDateTime,
};
