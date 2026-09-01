const express = require('express');
const Joi = require('joi');
const { AnalyticsService } = require('../analytics/analytics.service');
const {
  buildAdministrativeExcelFilename,
  createAdministrativeExcel,
} = require('../analytics/analytics-excel.service');
const { requireAuth, requireOperator } = require('../middleware/jwt.auth');
const { validateQuery } = require('../pipes/validation.pipe');

const router = express.Router();
const analyticsService = new AnalyticsService();

const periodFields = {
  from: Joi.string().isoDate().optional().description('Data inicial em formato ISO'),
  to: Joi.string().isoDate().optional().description('Data final em formato ISO'),
  neighborhoodId: Joi.number().integer().positive().optional(),
  status: Joi.string().valid('intermitente', 'falta').optional(),
};

const periodSchema = Joi.object(periodFields);
const timeseriesSchema = Joi.object({
  ...periodFields,
  granularity: Joi.string().valid('hour', 'day', 'week', 'month').default('day'),
});

function sendAnalyticsError(res, message, error) {
  console.error(message, error);

  const statusCode = error.statusCode || 500;
  return res.status(statusCode).json({
    success: false,
    message: statusCode === 422 ? error.message : 'Erro interno do servidor',
    error: process.env.NODE_ENV === 'development' ? error.message : undefined,
  });
}

/**
 * GET /api/analytics/overview
 * Retorna os indicadores atuais e historicos do periodo selecionado.
 */
router.get(
  '/overview',
  requireAuth,
  requireOperator,
  validateQuery(periodSchema),
  async (req, res) => {
    try {
      const data = await analyticsService.getOverview(req.query);
      return res.json({ success: true, data });
    } catch (error) {
      return sendAnalyticsError(res, 'Erro ao obter overview de analytics:', error);
    }
  }
);

/**
 * GET /api/analytics/ranking
 * Retorna os bairros mais afetados por incidentes e downtime.
 */
router.get(
  '/ranking',
  requireAuth,
  requireOperator,
  validateQuery(periodSchema),
  async (req, res) => {
    try {
      const data = await analyticsService.getRanking(req.query);
      return res.json({ success: true, data });
    } catch (error) {
      return sendAnalyticsError(res, 'Erro ao obter ranking de analytics:', error);
    }
  }
);

/**
 * GET /api/analytics/timeseries/incidents
 * Retorna os incidentes agrupados por hora, dia, semana ou mes.
 */
router.get(
  '/timeseries/incidents',
  requireAuth,
  requireOperator,
  validateQuery(timeseriesSchema),
  async (req, res) => {
    try {
      const data = await analyticsService.getIncidentTimeseries(req.query);
      return res.json({ success: true, data });
    } catch (error) {
      return sendAnalyticsError(res, 'Erro ao obter serie temporal de analytics:', error);
    }
  }
);

/**
 * GET /api/analytics/reports/administrative.xlsx
 * Gera o relatorio administrativo em Excel com os filtros selecionados.
 */
router.get(
  '/reports/administrative.xlsx',
  requireAuth,
  requireOperator,
  validateQuery(periodSchema),
  async (req, res) => {
    try {
      const report = await analyticsService.getAdministrativeReport(req.query, req.user);
      const file = await createAdministrativeExcel(report);
      const filename = buildAdministrativeExcelFilename(report.generated_at);

      res.status(200);
      res.set({
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': file.length,
        'Cache-Control': 'no-store',
      });

      return res.end(file);
    } catch (error) {
      return sendAnalyticsError(res, 'Erro ao gerar relatorio administrativo em Excel:', error);
    }
  }
);

module.exports = router;
