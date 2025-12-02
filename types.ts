

export enum SyncStatus {
  IDLE = 'IDLE',
  LOADING = 'LOADING',
  SUCCESS = 'SUCCESS',
  ERROR = 'ERROR'
}

export interface IBPTStatus {
  lastSync: string | null;
  totalNCMs: number;
  version: string;
  latestVersion: string; // New field for the latest available version on the server
  nextScheduledSync: string;
  isUpToDate: boolean;
}

export interface SyncHistoryItem {
  id: string;
  timestamp: string;
  status: 'SUCCESS' | 'FAILURE';
  recordsProcessed: number;
  durationMs: number;
  details: string;
  triggeredBy: 'SCHEDULED' | 'MANUAL' | 'SYSTEM_AUDIT';
}

export interface NCMExpirationItem {
  code: string;
  description: string;
  expirationDate: string;
  status: 'EXPIRED' | 'EXPIRING_SOON';
}

export interface ExpirationSummary {
  items: NCMExpirationItem[];
  expiredCount: number;
  expiringSoonCount: number;
}

export interface NCMHistoryRecord {
  version: string;
  validFrom: string;
  validTo: string;
  source: string;
}

export interface NCMDetail extends NCMExpirationItem {
  category: string;
  rates: {
    national: number;
    imported: number;
    state: number;
    municipal: number;
  };
  history: NCMHistoryRecord[];
}

export interface NotificationPreferences {
  alertThresholdDays: number; // e.g. 7, 15, 30
  channels: {
    inApp: boolean;
    email: boolean;
    push: boolean;
  };
  emailAddress?: string;
}

export interface ConnectionTestResult {
  isValid: boolean;
  status: 'SUCCESS' | 'ERROR';
  latencyMs: number;
  statusCode: number;
  message: string;
  timestamp: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}