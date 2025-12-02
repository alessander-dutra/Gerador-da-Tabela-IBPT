import { IBPTStatus, SyncHistoryItem, ApiResponse, ExpirationSummary, NCMExpirationItem, ConnectionTestResult, NCMDetail } from '../types';

// Utility to simulate network delay
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Mock Data
let mockStatus: IBPTStatus = {
  lastSync: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(), // 2 days ago
  totalNCMs: 14502,
  version: '24.1.A', // Old version installed locally
  latestVersion: '25.2.H', // Latest available on server
  nextScheduledSync: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(), // Overdue
  isUpToDate: false // System starts as outdated to prompt update
};

let mockHistory: SyncHistoryItem[] = [
  {
    id: '1',
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24 * 2).toISOString(),
    status: 'SUCCESS',
    recordsProcessed: 14502,
    durationMs: 4500,
    details: 'Sincronização agendada concluída (Versão 24.1.A).',
    triggeredBy: 'SCHEDULED'
  },
  {
    id: '2',
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
    status: 'FAILURE',
    recordsProcessed: 0,
    durationMs: 1200,
    details: 'Erro de conexão com API IBPT: Timeout.',
    triggeredBy: 'SCHEDULED'
  },
  {
    id: '3',
    timestamp: new Date(Date.now() - 1000 * 60 * 60 * 48 - 1000 * 60 * 5).toISOString(),
    status: 'SUCCESS',
    recordsProcessed: 14498,
    durationMs: 4200,
    details: 'Sincronização manual anterior.',
    triggeredBy: 'MANUAL'
  }
];

// Mock Expiring NCMs
let mockExpiringItems: NCMExpirationItem[] = [
  {
    code: '8471.30.12',
    description: 'Máquinas automáticas para processamento de dados (Tablets)',
    expirationDate: '2023-12-31',
    status: 'EXPIRED'
  },
  {
    code: '3926.90.90',
    description: 'Outras obras de plástico',
    expirationDate: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString().split('T')[0], // 5 days ago
    status: 'EXPIRED'
  },
  {
    code: '8517.12.31',
    description: 'Telefones para redes celulares (Smartphones)',
    expirationDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 15).toISOString().split('T')[0], // 15 days from now
    status: 'EXPIRING_SOON'
  },
  {
    code: '9018.90.99',
    description: 'Instrumentos e aparelhos para medicina (Urgente)',
    expirationDate: new Date(Date.now() + 1000 * 60 * 60 * 24 * 3).toISOString().split('T')[0], // 3 days from now
    status: 'EXPIRING_SOON'
  }
];

// Token for validation comparison
const VALID_TOKEN = "ybvI0DiBlYQbbFC4agSVtmvvSC1gCln4cujHiJ_XZBVYX5jgYdcsaItLvRsyqS6y";

export const IBPTService = {
  getStatus: async (): Promise<ApiResponse<IBPTStatus>> => {
    await delay(600);
    return { success: true, data: mockStatus };
  },

  getHistory: async (): Promise<ApiResponse<SyncHistoryItem[]>> => {
    await delay(800);
    return { success: true, data: mockHistory };
  },

  getExpiringNCMs: async (): Promise<ApiResponse<ExpirationSummary>> => {
    await delay(500);
    return {
      success: true,
      data: {
        items: mockExpiringItems,
        expiredCount: mockExpiringItems.filter(i => i.status === 'EXPIRED').length,
        expiringSoonCount: mockExpiringItems.filter(i => i.status === 'EXPIRING_SOON').length
      }
    };
  },

  getNCMDetails: async (code: string): Promise<ApiResponse<NCMDetail>> => {
    await delay(600);
    
    // Find basic info or create fallback
    const basicInfo = mockExpiringItems.find(i => i.code === code) || {
        code,
        description: 'Descrição indisponível ou item arquivado.',
        expirationDate: new Date().toISOString(),
        status: 'EXPIRED' as const
    };

    const mockDetail: NCMDetail = {
        ...basicInfo,
        category: 'Bens de Informática e Telecomunicações', // Mock Category
        rates: {
            national: parseFloat((Math.random() * 20).toFixed(2)),
            imported: parseFloat((Math.random() * 30).toFixed(2)),
            state: 18.00,
            municipal: 0.00
        },
        history: [
            { version: '24.1.A', validFrom: '01/01/2024', validTo: '30/06/2024', source: 'IBPT/Empresômetro' },
            { version: '23.2.E', validFrom: '01/07/2023', validTo: '31/12/2023', source: 'IBPT/Empresômetro' },
            { version: '23.1.B', validFrom: '01/01/2023', validTo: '30/06/2023', source: 'IBPT/Empresômetro' }
        ]
    };

    return { success: true, data: mockDetail };
  },

  archiveNCM: async (ncmCode: string): Promise<ApiResponse<null>> => {
    await delay(1000);
    mockExpiringItems = mockExpiringItems.filter(i => i.code !== ncmCode);
    
    // Log action to audit history
    const auditLog: SyncHistoryItem = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toISOString(),
      status: 'SUCCESS',
      recordsProcessed: 1,
      durationMs: 150,
      details: `NCM ${ncmCode} arquivado manualmete por expiração.`,
      triggeredBy: 'SYSTEM_AUDIT'
    };
    mockHistory = [auditLog, ...mockHistory];

    return { success: true, data: null, message: `NCM ${ncmCode} arquivado com sucesso.` };
  },

  updateSingleNCM: async (ncmCode: string): Promise<ApiResponse<null>> => {
    await delay(1500);
    // Simulate updating the date
    mockExpiringItems = mockExpiringItems.filter(i => i.code !== ncmCode);
    
    // Log action
    const auditLog: SyncHistoryItem = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toISOString(),
      status: 'SUCCESS',
      recordsProcessed: 1,
      durationMs: 450,
      details: `NCM ${ncmCode} atualizado manualmente.`,
      triggeredBy: 'SYSTEM_AUDIT'
    };
    mockHistory = [auditLog, ...mockHistory];

    return { success: true, data: null, message: `NCM ${ncmCode} atualizado e revalidado.` };
  },

  triggerSync: async (): Promise<ApiResponse<null>> => {
    await delay(2500); // Simulate processing time
    
    // Simulate randomness but lean towards success for demo
    const success = Math.random() > 0.1; 
    
    if (success) {
      const newItem: SyncHistoryItem = {
        id: Math.random().toString(36).substr(2, 9),
        timestamp: new Date().toISOString(),
        status: 'SUCCESS',
        recordsProcessed: 14890, // Updated count for new version
        durationMs: 3800,
        details: 'Atualização de Tabela: Versão 25.2.H aplicada.',
        triggeredBy: 'MANUAL'
      };
      
      mockHistory = [newItem, ...mockHistory];
      mockStatus = {
        ...mockStatus,
        lastSync: newItem.timestamp,
        totalNCMs: newItem.recordsProcessed,
        version: '25.2.H', // Explicitly update to the new version
        latestVersion: '25.2.H', // Logic: If we just synced, we are now on latest
        isUpToDate: true,
        nextScheduledSync: new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString() // Schedule next check for +1 day
      };
      
      return { success: true, data: null, message: 'Tabela atualizada para a versão 25.2.H com sucesso!' };
    } else {
       const newItem: SyncHistoryItem = {
        id: Math.random().toString(36).substr(2, 9),
        timestamp: new Date().toISOString(),
        status: 'FAILURE',
        recordsProcessed: 0,
        durationMs: 3800,
        details: 'API IBPT indisponível (503).',
        triggeredBy: 'MANUAL'
      };
      mockHistory = [newItem, ...mockHistory];
      
      throw new Error("Falha ao comunicar com servidor IBPT.");
    }
  },

  testConnection: async (token?: string): Promise<ApiResponse<ConnectionTestResult>> => {
    const start = Date.now();
    await delay(1200); // Simulate network latency
    const latency = Date.now() - start;
    
    // Validate Token (Mock Logic)
    const isValid = token === VALID_TOKEN;

    if (isValid) {
      return {
        success: true,
        data: {
          isValid: true,
          status: 'SUCCESS',
          latencyMs: latency,
          statusCode: 200,
          message: "Token válido. Conexão estabelecida com sucesso.",
          timestamp: new Date().toISOString()
        }
      };
    } else {
      // Return success: false with specific 401 error data
      return {
        success: false,
        data: {
            isValid: false,
            status: 'ERROR',
            latencyMs: latency,
            statusCode: 401,
            message: "Acesso negado. Token inválido ou expirado.",
            timestamp: new Date().toISOString()
        },
        message: "Falha na validação do token"
      };
    }
  },

  sendEmailNotification: async (to: string, count: number): Promise<ApiResponse<null>> => {
    await delay(1000);
    
    // Log mock email dispatch to history
    const auditLog: SyncHistoryItem = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: new Date().toISOString(),
      status: 'SUCCESS',
      recordsProcessed: 0,
      durationMs: 800,
      details: `Email de alerta enviado para ${to} (${count} NCMs críticos).`,
      triggeredBy: 'SYSTEM_AUDIT'
    };
    mockHistory = [auditLog, ...mockHistory];

    return { success: true, data: null, message: `Email enviado para ${to}` };
  },
  
  getDownloadUrl: (version: string = '25.2.H', totalRecords: number = 14502): string => {
    // CSV Headers - standard IBPT format
    // Using semicolon separator for Brazilian locale compatibility
    const headers = "codigo;descricao;nacional;estadual;municipal;importado;vigencia_inicio;vigencia_fim;chave;versao;fonte";
    
    const rows = [];
    
    // 1. Add known expiring items first (critical data)
    // Note: Replacing '.' with ',' for decimal separator to match Brazilian CSV standard (Excel PT-BR)
    mockExpiringItems.forEach(item => {
        const row = [
            item.code,
            item.description,
            '13,45', // nacional
            '17,00', // estadual
            '0,00',  // municipal
            '20,50', // importado
            '01/01/2024',
            new Date(item.expirationDate).toLocaleDateString('pt-BR'),
            'W8s7D9',
            version,
            'IBPT/Empresometro'
        ].join(';');
        rows.push(row);
    });
    
    // 2. Generate filler data to match the expected total count
    // This makes the file feel "complete" (not just 50 rows)
    const recordsToGenerate = Math.min(totalRecords - rows.length, 15000); // Cap at 15k for performance
    
    for(let i = 0; i < recordsToGenerate; i++) {
        // Generate pseudo-random NCM code
        const chapter = Math.floor(1 + Math.random() * 98).toString().padStart(2, '0');
        const heading = Math.floor(Math.random() * 99).toString().padStart(2, '0');
        const sub = Math.floor(Math.random() * 99).toString().padStart(2, '0');
        const item = Math.floor(Math.random() * 99).toString().padStart(2, '0');
        const code = `${chapter}${heading}.${sub}.${item}`;
        
        const row = [
            code,
            `Produto Genérico Exemplo ${i+1} - Capítulo ${chapter}`,
            (Math.random() * 15).toFixed(2).replace('.', ','), // nacional
            '18,00', // estadual (std)
            (Math.random() * 2).toFixed(2).replace('.', ','), // municipal
            (Math.random() * 25).toFixed(2).replace('.', ','), // importado
            '01/01/2024',
            '31/12/2024',
            `Key-${Math.random().toString(36).substr(2, 6).toUpperCase()}`,
            version,
            'IBPT/Empresometro'
        ].join(';');
        rows.push(row);
    }

    const csvContent = [headers, ...rows].join("\r\n");
    
    // IMPLEMENTATION OF UTF-8 RULE:
    // Prepend BOM (Byte Order Mark) 0xEF, 0xBB, 0xBF
    // This allows Excel to recognize the file as UTF-8 encoded automatically.
    const bom = new Uint8Array([0xEF, 0xBB, 0xBF]);
    const blob = new Blob([bom, csvContent], { type: 'text/csv;charset=utf-8' });
    
    return URL.createObjectURL(blob);
  }
};