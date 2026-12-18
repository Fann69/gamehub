const reportService = require('../services/reportService');

function sendResult(res, result) {
  if (result.error) return res.status(400).json({ success: false, message: result.error });
  return res.json({ success: true, ...result });
}

async function handle(method, req, res) {
  try { return sendResult(res, await reportService[method](req.query)); }
  catch (error) { console.error(`Report ${method} error:`, error.message); return res.status(500).json({ success: false, message: 'Gagal memuat laporan.' }); }
}

const getSummary = (req, res) => handle('getSummary', req, res);
const getSales = (req, res) => handle('getSales', req, res);
const getTenants = (req, res) => handle('getTenants', req, res);
const getGames = (req, res) => handle('getGames', req, res);
const getPayments = (req, res) => handle('getPayments', req, res);
const getCustomers = (req, res) => handle('getCustomers', req, res);
const getCategories = (req, res) => handle('getCategories', req, res);
const getOrders = (req, res) => handle('getOrders', req, res);

async function getOptions(req, res) {
  try { return res.json({ success: true, data: await reportService.getOptions() }); }
  catch (error) { console.error('Report options error:', error.message); return res.status(500).json({ success: false, message: 'Gagal memuat filter laporan.' }); }
}

async function exportOrders(req, res) {
  try {
    const result = await reportService.exportOrders(req.query);
    if (result.error) return res.status(400).json({ success: false, message: result.error });
    const filename = `sales-report-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(result.csv);
  } catch (error) { console.error('Report export error:', error.message); return res.status(500).json({ success: false, message: 'Gagal export laporan.' }); }
}

module.exports = { getSummary, getSales, getTenants, getGames, getPayments, getCustomers, getCategories, getOrders, getOptions, exportOrders };
