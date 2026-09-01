const ExcelJS = require('exceljs');
const { buildAdministrativeReportData } = require('./analytics.service');
const {
  buildAdministrativeExcelFilename,
  createAdministrativeExcel,
  formatDateTime,
} = require('./analytics-excel.service');

describe('Relatorio administrativo em Excel', () => {
  function createReport() {
    return buildAdministrativeReportData([
      {
        id: 1,
        bairro: 'Alfa',
        status: 'normal',
        created_at: '2026-01-01T03:00:00.000Z',
      },
      {
        id: 2,
        bairro: 'Beta',
        status: 'normal',
        created_at: '2026-01-01T03:00:00.000Z',
      },
    ], [
      {
        id: 1,
        neighborhood_id: 1,
        neighborhood_name: 'Alfa',
        status: 'falta',
        changed_at: '2026-09-01T17:58:21.000Z',
        changed_by: 3,
        changed_by_name: 'Maria Operadora',
        changed_by_email: 'maria@example.com',
        source: 'manual',
        notes: 'Ocorrencia de teste',
      },
      {
        id: 2,
        neighborhood_id: 1,
        neighborhood_name: 'Alfa',
        status: 'normal',
        changed_at: '2026-09-01T18:03:21.000Z',
        changed_by: 3,
        changed_by_name: 'Maria Operadora',
        changed_by_email: 'maria@example.com',
        source: 'manual',
        notes: 'Normalizado',
      },
    ], {
      fromDate: new Date('2026-09-01T17:00:00.000Z'),
      toDate: new Date('2026-09-01T19:00:00.000Z'),
      neighborhoodId: null,
      status: null,
    }, {
      generatedAt: '2026-09-01T19:30:00.000Z',
      user: { id: 3, nome: 'Maria Operadora', email: 'maria@example.com' },
    });
  }

  it('gera um arquivo valido somente com as tres abas selecionadas', async () => {
    const file = await createAdministrativeExcel(createReport());
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(file);

    expect(Buffer.isBuffer(file)).toBe(true);
    expect(file.subarray(0, 2).toString()).toBe('PK');
    expect(workbook.worksheets.map((worksheet) => worksheet.name)).toEqual([
      'Histórico de incidentes',
      'Ranking por incidentes',
      'Ranking por downtime',
    ]);
    expect(workbook.getWorksheet('Histórico de incidentes').getCell('B5').value)
      .toBe('01/09/2026 14:58:21');
    expect(workbook.getWorksheet('Ranking por incidentes').getCell('B5').value).toBe('Alfa');
    expect(workbook.getWorksheet('Ranking por downtime').getCell('B5').value).toBe('Alfa');
  });

  it('usa horario de Brasilia e nome de arquivo baseado na data local', () => {
    expect(formatDateTime('2026-09-01T17:58:21.000Z')).toBe('01/09/2026 14:58:21');
    expect(buildAdministrativeExcelFilename('2026-09-02T01:30:00.000Z'))
      .toBe('relatorio-administrativo-2026-09-01.xlsx');
  });
});
