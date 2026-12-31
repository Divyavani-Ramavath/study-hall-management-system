// Sends the figures for the dashboard.
import { getToday } from '../services/dateService.js';
import { getDashboard } from '../services/dashboardService.js';

// GET /api/dashboard
export async function showDashboard(req, res) {
  res.json(await getDashboard(getToday()));
}
