import { todayISO } from '../utils/dates.js';
import { healthScore, unusualSpending, spendingForecast, categoryComparison, buildTips } from '../services/insights.service.js';

export async function getInsights(req, res) {
  const today = todayISO();
  const [health, anomalies, forecast, comparison] = await Promise.all([
    healthScore(req.user.id, today),
    unusualSpending(req.user.id, today),
    spendingForecast(req.user.id, today),
    categoryComparison(req.user.id, today),
  ]);
  res.json({
    success: true,
    data: {
      health, anomalies, forecast, comparison,
      tips: buildTips(health, anomalies, forecast, comparison),
      disclaimer: 'Informational only. Not financial advice.',
    },
  });
}
