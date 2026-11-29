export type VerifyStatus = 'genuine' | 'expired' | 'suspicious' | 'unknown';

export interface ProductInfo {
  serial: string;
  batch_no: string;
  manufactured_on: string; // YYYY-MM-DD
  expires_on: string; // YYYY-MM-DD
  colour: string | null;
  manufacturer_name: string;
  manufacturer_license_no: string;
}

export interface VerifyResponse {
  valid: boolean; // true only when status === 'genuine'
  status: VerifyStatus;
  message: string;
  product: ProductInfo | null;
  scan_count: number;
  first_scanned_at: string | null; // ISO date-time
}



// ---------- Admin API ----------

export interface StatsTotals {
  manufacturers: number;
  batches: number;
  products: number;
  scanned_products: number;
  scans: number;
}

export interface DailyScans {
  date: string; // YYYY-MM-DD, a UTC day
  genuine: number;
  expired: number;
  suspicious: number;
  unknown: number;
}

export interface SuspiciousScan {
  scanned_at: string; // ISO date-time
  serial: string;
  batch_no: string;
  scan_count: number;
}

export interface StatsResponse {
  totals: StatsTotals;
  scans_last_24h: number;
  daily: DailyScans[]; // 7 entries, oldest first, today last
  recent_suspicious: SuspiciousScan[]; // up to 20, newest first
}

export interface BatchItem {
  id: number;
  batch_no: string;
  manufacturer_name: string;
  manufacturer_license_no: string;
  manufactured_on: string; // YYYY-MM-DD
  expires_on: string; // YYYY-MM-DD
  colour: string | null;
  created_at: string; // ISO date-time
  product_count: number;
  scanned_count: number;
  suspicious_count: number;
}

export interface BatchListResponse {
  total: number;
  limit: number;
  offset: number;
  items: BatchItem[];
}

export interface BatchCreateInput {
  manufacturer_name: string;
  manufacturer_license_no: string;
  batch_no: string;
  manufactured_on: string; // YYYY-MM-DD
  expires_on: string; // YYYY-MM-DD
  colour?: string; // left out when blank
  quantity: number; // 1 to 5000
}