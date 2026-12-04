import client from './client.js';

export const getReportSummary = (params) =>
  client.get('/v1/reports/summary/', { params }).then(r => r.data);

// Reports.jsx expects a flat { summary, dateRange, propertyTable, propertyChart }
// shape, but GET /v1/reports/range/ returns the nested snake_case shape
// documented in apps/reports/serializers.py (overview/period/by_property/
// net_income_by_property). apps/reports/services.py already computes
// net_income correctly (rent-only transactions + CustomIncome, advance
// collections excluded - see build_range_report()'s docstring) - this is
// purely an adapter so that correct figure actually reaches the page
// instead of Reports.jsx reading fields that don't exist and rendering
// AED 0 / NaN everywhere.
export const getReportRange = (params) =>
  client.get('/v1/reports/range/', { params }).then(r => {
    const d = r.data;
    return {
      summary: {
        occupancyRate: d.overview?.occupancy?.occupancy_rate,
        occupiedRooms: d.overview?.occupancy?.occupied,
        totalRooms: d.overview?.occupancy?.total_rooms,
        netIncome: d.overview?.net_income,
        advanceHeld: d.overview?.advance_held,
        advanceReturns: d.overview?.advance_returns
      },
      dateRange: {
        cashIncome: d.period?.cash_received,
        bankIncome: d.period?.bank_received,
        totalIncome: d.period?.total_income,
        totalExpenses: d.period?.expenses,
        netPeriod: d.period?.net,
        receivablesDue: d.period?.receivables_due
      },
      propertyTable: (d.by_property || []).map(p => ({
        name: p.property_name,
        cash: p.cash,
        bank: p.bank,
        income: p.income,
        exp: p.expenses,
        net: p.net
      })),
      propertyChart: (d.net_income_by_property || []).map(p => ({
        name: p.property_name,
        income: p.income
      }))
    };
  });