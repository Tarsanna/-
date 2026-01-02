
import { Order, OrderType, Expense, FinancialSummary, InventoryItem } from '../types';

export const calculateStoreFinancials = (orders: Order[], expenses: Expense[], storeId: 'haijiao' | 'zongbei' | 'all'): FinancialSummary => {
  const storeOrders = storeId === 'all' ? orders : orders.filter(o => o.storeId === storeId);
  
  // Expenses are now global, so they are only fully accounted for in the 'all' view
  // or treated as a shared pool. For dashboarding, we show revenue per store
  // but total profit only makes sense at the 'all' level.
  const totalRevenue = storeOrders.reduce((sum, o) => sum + o.amount, 0);
  
  const relevantExpenses = storeId === 'all' ? expenses : []; 
  const totalExpenses = relevantExpenses.reduce((sum, e) => sum + e.amount, 0);
  const fixedCosts = relevantExpenses.filter(e => e.isFixed).reduce((sum, e) => sum + e.amount, 0);
  const variableCosts = totalExpenses - fixedCosts;

  return {
    revenue: totalRevenue,
    expenses: totalExpenses,
    profit: totalRevenue - totalExpenses,
    fixedCosts,
    variableCosts
  };
};

export const getBestsellers = (orders: Order[]) => {
  const bookOrders = orders.filter(o => o.type === OrderType.BOOK && o.itemDetail);
  const counts: Record<string, number> = {};
  
  bookOrders.forEach(o => {
    const title = o.itemDetail || 'Unknown';
    counts[title] = (counts[title] || 0) + 1;
  });

  return Object.entries(counts)
    .map(([title, count]) => ({ title, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
};

export const forecastInventory = (orders: Order[], inventory: InventoryItem[]) => {
  const drinkOrders = orders.filter(o => o.type === OrderType.DRINK);
  if (drinkOrders.length === 0) return inventory.map(item => ({ ...item, daysLeft: 0 }));

  const daysInPeriod = 30; // Assume monthly forecast
  const drinkCountPerDay = drinkOrders.length / daysInPeriod;

  return inventory.map(item => {
    const dailyUsage = drinkCountPerDay * item.averageUsagePerDrink;
    const daysLeft = dailyUsage > 0 ? item.currentStock / dailyUsage : 0;
    return {
      ...item,
      dailyUsage,
      daysLeft: Math.round(daysLeft)
    };
  });
};
