// Sends a report to the browser: one page, all rows (for printing), or a CSV file.
import { toCsv } from '../services/csvService.js';
import { getToday } from '../services/dateService.js';
import { getPagePosition, readPage } from '../services/inputHelpers.js';
import { getReport } from '../services/reportService.js';

// GET /api/reports/overdue?type=AC&page=1&limit=25
// Also: ?all=true for every row, used by the Print button
export async function showReport(req, res) {
  const { page: requestedPage, limit } = readPage(req.query);
  const today = getToday();
  const { subtitle = '', total, totals, columns, getRows } = await getReport(
    req.params.name,
    req.query,
    today
  );

  const answer = { subtitle, today, total, totals, columns };
  if (req.query.all === 'true') {
    res.json({ ...answer, rows: await getRows(), page: 1, totalPages: 1 });
    return;
  }

  const { page, totalPages, skip } = getPagePosition(requestedPage, limit, total);
  res.json({ ...answer, rows: await getRows(skip, limit), page, totalPages });
}

// GET /api/reports/overdue/csv?type=AC
export async function downloadReport(req, res) {
  const { name } = req.params;
  const today = getToday();
  const report = await getReport(name, req.query, today);
  const rows = await report.getRows(); // all matching rows, not only one page

  res.type('text/csv; charset=utf-8');
  res.attachment(`${name}-report-${today}.csv`); // "save this as a file with this name"
  res.send(toCsv(report, rows));
}
