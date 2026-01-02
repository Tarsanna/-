
import { Order, Expense, InventoryItem } from './types';

export const STORE_NAMES = {
  haijiao: '海椒市店',
  zongbei: '棕北店'
};

export const MOCK_ORDERS: Order[] = [];
export const MOCK_EXPENSES: Expense[] = [];
export const MOCK_INVENTORY: InventoryItem[] = [
  { id: 'i1', name: '咖啡豆 (意式)', currentStock: 0, unit: 'kg', threshold: 5, averageUsagePerDrink: 0.018 },
  { id: 'i2', name: '全脂鲜牛奶', currentStock: 0, unit: 'L', threshold: 10, averageUsagePerDrink: 0.25 },
  { id: 'i3', name: '茶叶 (龙井)', currentStock: 0, unit: 'kg', threshold: 2, averageUsagePerDrink: 0.005 },
];
