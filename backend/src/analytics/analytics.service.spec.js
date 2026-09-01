const {
  analyzeDataset,
  buildAdministrativeReportData,
  buildRankings,
  buildTimeseries,
  normalizeFilters,
} = require('./analytics.service');

const neighborhood = (id, bairro = `Bairro ${id}`) => ({
  id,
  bairro,
  status: 'normal',
  created_at: '2026-01-01T00:00:00.000Z',
});

const history = (id, neighborhoodId, status, changedAt) => ({
  id,
  neighborhood_id: neighborhoodId,
  status,
  changed_at: changedAt,
});

describe('AnalyticsService - calculos historicos', () => {
  const fromDate = new Date('2026-07-02T00:00:00.000Z');
  const toDate = new Date('2026-07-04T00:00:00.000Z');

  it('contabiliza downtime iniciado antes do periodo e calcula MTTR ate normalizacao', () => {
    const analysis = analyzeDataset(
      [neighborhood(1)],
      [
        history(1, 1, 'intermitente', '2026-07-01T12:00:00.000Z'),
        history(2, 1, 'normal', '2026-07-02T12:00:00.000Z'),
        history(3, 1, 'falta', '2026-07-03T00:00:00.000Z'),
        history(4, 1, 'normal', '2026-07-03T02:00:00.000Z'),
      ],
      { fromDate, toDate, neighborhoodId: null, status: null }
    );

    expect(analysis.incidents).toMatchObject({
      total: 1,
      intermitente: 0,
      falta: 1,
      affected_neighborhoods: 1,
    });
    expect(analysis.downtime).toEqual({
      total_min: 840,
      intermitente_min: 720,
      falta_min: 120,
    });
    expect(analysis.mttr_min).toBe(780);
    expect(analysis.resolved_incidents).toBe(2);
    expect(analysis.availability_pct).toBe(70.83);
  });

  it('inclui incidentes em andamento mesmo sem nova mudanca dentro do periodo', () => {
    const analysis = analyzeDataset(
      [neighborhood(2)],
      [history(1, 2, 'falta', '2026-07-01T00:00:00.000Z')],
      {
        fromDate: new Date('2026-07-02T00:00:00.000Z'),
        toDate: new Date('2026-07-03T00:00:00.000Z'),
        neighborhoodId: null,
        status: null,
      }
    );

    expect(analysis.incidents.total).toBe(0);
    expect(analysis.incidents.affected_neighborhoods).toBe(1);
    expect(analysis.downtime.total_min).toBe(1440);
    expect(analysis.mttr_min).toBe(0);
    expect(analysis.availability_pct).toBe(0);
  });

  it('aplica o filtro por tipo e ordena os rankings', () => {
    const neighborhoods = [neighborhood(1, 'Alfa'), neighborhood(2, 'Beta')];
    const histories = [
      history(1, 1, 'intermitente', '2026-07-02T01:00:00.000Z'),
      history(2, 1, 'falta', '2026-07-02T02:00:00.000Z'),
      history(3, 1, 'normal', '2026-07-02T04:00:00.000Z'),
      history(4, 2, 'falta', '2026-07-02T01:00:00.000Z'),
      history(5, 2, 'normal', '2026-07-02T02:00:00.000Z'),
    ];
    const analysis = analyzeDataset(neighborhoods, histories, {
      fromDate,
      toDate,
      neighborhoodId: null,
      status: 'falta',
    });
    const rankings = buildRankings(analysis);

    expect(analysis.incidents.total).toBe(2);
    expect(analysis.incidents.intermitente).toBe(0);
    expect(analysis.incidents.falta).toBe(2);
    expect(analysis.downtime).toEqual({
      total_min: 180,
      intermitente_min: 0,
      falta_min: 180,
    });
    expect(analysis.mttr_min).toBe(120);
    expect(rankings.by_incidents.map((item) => item.name)).toEqual(['Alfa', 'Beta']);
    expect(rankings.by_incidents.every((item) => item.intermitente === 0)).toBe(true);
    expect(rankings.by_downtime_min.map((item) => item.minutes)).toEqual([120, 60]);
    expect(rankings.by_downtime_min.every((item) => item.intermitente_min === 0)).toBe(true);
  });

  it('agrupa a serie temporal e preenche intervalos sem incidentes', () => {
    const filters = {
      fromDate: new Date('2026-09-01T00:00:00.000Z'),
      toDate: new Date('2026-09-01T03:00:00.000Z'),
      neighborhoodId: null,
      status: null,
    };
    const points = buildTimeseries([
      history(1, 1, 'intermitente', '2026-09-01T00:30:00.000Z'),
      history(2, 1, 'falta', '2026-09-01T01:30:00.000Z'),
    ], filters, 'hour');

    expect(points).toHaveLength(4);
    expect(points.reduce((sum, point) => sum + point.count, 0)).toBe(2);
    expect(points.reduce((sum, point) => sum + point.intermitente, 0)).toBe(1);
    expect(points.reduce((sum, point) => sum + point.falta, 0)).toBe(1);
  });

  it('rejeita um periodo cuja data inicial nao antecede a final', () => {
    expect(() => normalizeFilters({
      from: '2026-09-02T00:00:00.000Z',
      to: '2026-09-01T00:00:00.000Z',
    })).toThrow('A data inicial deve ser anterior a data final');
  });

  it('monta os dados do relatorio administrativo respeitando os filtros', () => {
    const neighborhoods = [
      neighborhood(1, 'Alfa'),
      neighborhood(2, 'Beta'),
    ];
    const histories = [
      {
        ...history(1, 1, 'intermitente', '2026-09-01T13:00:00.000Z'),
        neighborhood_name: 'Alfa',
        changed_by: 7,
        changed_by_name: 'Operador Teste',
        changed_by_email: 'operador@example.com',
        source: 'manual',
        notes: 'Intermitencia registrada',
      },
      {
        ...history(2, 1, 'normal', '2026-09-01T13:30:00.000Z'),
        neighborhood_name: 'Alfa',
      },
      {
        ...history(3, 2, 'falta', '2026-09-01T14:00:00.000Z'),
        neighborhood_name: 'Beta',
        changed_by: 7,
        changed_by_name: 'Operador Teste',
        source: 'manual',
        notes: 'Falta registrada',
      },
      {
        ...history(4, 2, 'normal', '2026-09-01T15:00:00.000Z'),
        neighborhood_name: 'Beta',
      },
    ];

    const report = buildAdministrativeReportData(neighborhoods, histories, {
      fromDate: new Date('2026-09-01T12:00:00.000Z'),
      toDate: new Date('2026-09-01T16:00:00.000Z'),
      neighborhoodId: null,
      status: 'falta',
    }, {
      generatedAt: '2026-09-01T16:30:00.000Z',
      user: { id: 7, nome: 'Operador Teste', email: 'operador@example.com' },
    });

    expect(report.incident_history).toHaveLength(1);
    expect(report.incident_history[0]).toMatchObject({
      neighborhood_name: 'Beta',
      status: 'falta',
      changed_by_name: 'Operador Teste',
    });
    expect(report.rankings.by_incidents.map((item) => item.name)).toEqual(['Beta']);
    expect(report.rankings.by_incidents[0]).toMatchObject({
      count: 1,
      intermitente: 0,
      falta: 1,
    });
    expect(report.rankings.by_downtime_min.map((item) => item.name)).toEqual(['Beta']);
    expect(report).not.toHaveProperty('overview');
    expect(report).not.toHaveProperty('current_status');
    expect(report).not.toHaveProperty('missing_coordinates');
    expect(report.generated_by.name).toBe('Operador Teste');
  });
});
