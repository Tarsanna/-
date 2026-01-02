
export interface Shift {
  id: string;
  staffName: string;
  storeId: 'haijiao' | 'zongbei';
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  isManualOverride: boolean;
}

export interface StaffSummary {
  name: string;
  totalHours: number;
  totalSalary: number;
  details: {
    zongbeiHours: number;
    haijiaoHours: number;
  };
}

export const STORE_RATES = {
  zongbei: 20,
  haijiao: 18
};

/**
 * Added missing types used in constants.ts, analytics.ts and geminiService.ts
 */

export enum OrderType {
  BOOK = 'BOOK',
  DRINK = 'DRINK'
}

export interface Order {
  id: string;
  storeId: 'haijiao' | 'zongbei';
  amount: number;
  type: OrderType;
  itemDetail?: string;
  timestamp: string;
}

export type ExpenseCategory = "Book Procurement" | "Drink Supplies" | "Staff Wages" | "Rent & Utilities" | "Other";

export interface Expense {
  id: string;
  category: ExpenseCategory;
  amount: number;
  isFixed: boolean;
  itemDetail: string;
  timestamp: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  currentStock: number;
  unit: string;
  threshold: number;
  averageUsagePerDrink: number;
  dailyUsage?: number;
  daysLeft?: number;
}

export interface FinancialSummary {
  revenue: number;
  expenses: number;
  profit: number;
  fixedCosts: number;
  variableCosts: number;
}
