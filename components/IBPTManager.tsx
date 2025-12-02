import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  RefreshCw, 
  Download, 
  Database, 
  Clock, 
  AlertCircle, 
  CheckCircle, 
  FileText,
  History,
  AlertTriangle,
  Archive,
  ArrowUpCircle,
  Bell,
  BellRing,
  Settings,
  Mail,
  Smartphone,
  X,
  User,
  Cpu,
  RefreshCcw,
  Key,
  Globe,
  Terminal,
  Zap,
  Shield,
  Check,
  Layers,
  Calendar,
  Percent,
  Tag,
  Activity
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/Card';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { IBPTService } from '../services/ibptService';
import { IBPTStatus, SyncHistoryItem, SyncStatus, ExpirationSummary, NotificationPreferences, ConnectionTestResult, NCMDetail } from '../types';
import { cn, formatDate } from '../lib/utils';

const IBPTManager: React.FC = () => {
  // Application State
  const [statusData, setStatusData] = useState<IBPTStatus | null>(null);
  const [history, setHistory] = useState<SyncHistoryItem[]>([]);
  const [expirationData, setExpirationData] = useState<ExpirationSummary | null>(null);
  
  const [loadingState, setLoadingState] = useState<SyncStatus>(SyncStatus.LOADING);
  const [syncing, setSyncing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [processingNCM, setProcessingNCM] = useState<string | null>(null); // Track which NCM is being processed
  
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showUrgentBanner, setShowUrgentBanner] = useState(true);

  // NCM Detail Modal State
  const [selectedNCM, setSelectedNCM] = useState<string | null>(null);
  const [ncmDetails, setNcmDetails] = useState<NCMDetail | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  
  // Notification Permission State
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );

  // Settings Modal State
  const [showSettings, setShowSettings] = useState(false);
  const [activeSettingsTab, setActiveSettingsTab] = useState<'notifications' | 'api'>('notifications');
  
  // Preferences with Persistence
  const [preferences, setPreferences] = useState<NotificationPreferences>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('ibpt_preferences');
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch (e) {
          console.error("Failed to parse preferences", e);
        }
      }
    }
    return {
      alertThresholdDays: 7,
      channels: {
        inApp: true,
        email: false,
        push: false
      },
      emailAddress: 'admin@simplerp.com.br'
    };
  });

  // Persist preferences changes
  useEffect(() => {
    localStorage.setItem('ibpt_preferences', JSON.stringify(preferences));
  }, [preferences]);

  // API Connection Test State & Token Management
  const [connectionTestResult, setConnectionTestResult] = useState<ConnectionTestResult | null>(null);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [isTokenValid, setIsTokenValid] = useState(true); // Optimistic default
  // Initialize with valid token from context
  const [apiToken, setApiToken] = useState("ybvI0DiBlYQbbFC4agSVtmvvSC1gCln4cujHiJ_XZBVYX5jgYdcsaItLvRsyqS6y");

  // API Live Status (Background Check)
  const [apiLiveStatus, setApiLiveStatus] = useState<'ONLINE' | 'OFFLINE' | 'UNKNOWN'>('UNKNOWN');
  const [lastApiCheck, setLastApiCheck] = useState<Date | null>(null);

  // Fetch Data Routine
  const loadDashboardData = useCallback(async (isAutoRefresh = false) => {
    if (!isAutoRefresh) setLoadingState(SyncStatus.LOADING);
    
    try {
      const [statusRes, historyRes, expirationRes] = await Promise.all([
        IBPTService.getStatus(),
        IBPTService.getHistory(),
        IBPTService.getExpiringNCMs()
      ]);

      if (statusRes.success) setStatusData(statusRes.data);
      if (historyRes.success) setHistory(historyRes.data);
      if (expirationRes.success) {
        setExpirationData(expirationRes.data);
        setShowUrgentBanner(true); // Reset banner visibility on new data
      }
      
      setLoadingState(SyncStatus.SUCCESS);
    } catch (err) {
      console.error("Failed to load IBPT data", err);
      if (!isAutoRefresh) {
        setLoadingState(SyncStatus.ERROR);
        setErrorMsg("Não foi possível carregar as informações do servidor.");
      }
    }
  }, []);

  // Initial Load & Polling (5 minutes for Data)
  useEffect(() => {
    loadDashboardData();
    const intervalId = setInterval(() => {
      loadDashboardData(true);
    }, 5 * 60 * 1000);

    return () => clearInterval(intervalId);
  }, [loadDashboardData]);

  // Separate Effect for API Connectivity Heartbeat (every 60 seconds)
  useEffect(() => {
    const checkConnectivity = async () => {
      try {
        // Use the service's test method but with silent error handling
        const res = await IBPTService.testConnection(apiToken);
        if (res.data?.isValid) {
            setApiLiveStatus('ONLINE');
        } else {
            setApiLiveStatus('OFFLINE');
        }
        setLastApiCheck(new Date());
      } catch (error) {
        setApiLiveStatus('OFFLINE');
        setLastApiCheck(new Date());
      }
    };

    checkConnectivity(); // Check immediately
    const intervalId = setInterval(checkConnectivity, 60 * 1000); // Check every 60s

    return () => clearInterval(intervalId);
  }, [apiToken]);

  // Calculate Urgent Expirations based on Preferences
  const urgentExpirations = useMemo(() => {
    if (!expirationData) return [];
    
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    
    const thresholdDate = new Date(now);
    thresholdDate.setDate(now.getDate() + preferences.alertThresholdDays);

    return expirationData.items.filter(item => {
      // Skip already expired items for this specific alert
      if (item.status === 'EXPIRED') return false;
      
      const expDate = new Date(item.expirationDate);
      return expDate <= thresholdDate && expDate >= now;
    });
  }, [expirationData, preferences.alertThresholdDays]);

  // Push Notification Handler
  const requestNotificationPermission = async () => {
    if (!('Notification' in window)) {
      alert("Este navegador não suporta notificações.");
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
      
      if (permission === 'granted') {
        new Notification("Notificações SimplERP Ativadas", {
          body: "Você será avisado sobre vencimentos críticos de NCM.",
          icon: "/favicon.ico" 
        });
        // Auto-enable push setting if granted
        setPreferences(prev => ({
          ...prev,
          channels: { ...prev.channels, push: true }
        }));
      }
    } catch (error) {
      console.error("Erro ao solicitar permissão:", error);
    }
  };

  // Trigger Notification when urgent items exist AND Push is enabled
  useEffect(() => {
    if (
      notificationPermission === 'granted' && 
      preferences.channels.push && 
      urgentExpirations.length > 0
    ) {
      // Use sessionStorage to prevent spamming notification on every refresh in the same session
      const cacheKey = `notified_urgent_${urgentExpirations.length}_${preferences.alertThresholdDays}`;
      const hasNotified = sessionStorage.getItem(cacheKey);
      
      if (!hasNotified) {
        new Notification("Atenção: Vencimento de NCMs", {
          body: `Existem ${urgentExpirations.length} códigos NCM vencendo em menos de ${preferences.alertThresholdDays} dias.`,
          requireInteraction: true,
          tag: 'ncm-urgent-alert'
        });
        sessionStorage.setItem(cacheKey, 'true');
      }
    }
  }, [urgentExpirations, notificationPermission, preferences.channels.push, preferences.alertThresholdDays]);

  // Email Notification Handler
  useEffect(() => {
    const checkAndSendEmail = async () => {
      if (
        preferences.channels.email && 
        preferences.emailAddress && 
        urgentExpirations.length > 0
      ) {
        const todayStr = new Date().toISOString().split('T')[0];
        const cacheKey = `email_alert_sent_${todayStr}_${preferences.alertThresholdDays}_${preferences.emailAddress}`;
        const hasSentEmail = sessionStorage.getItem(cacheKey);

        if (!hasSentEmail) {
           try {
             sessionStorage.setItem(cacheKey, 'true'); 
             await IBPTService.sendEmailNotification(preferences.emailAddress, urgentExpirations.length);
             setSuccessMsg(`Um alerta por e-mail foi enviado para ${preferences.emailAddress}.`);
             await loadDashboardData(true); 
           } catch (err) {
             console.error("Failed to send email alert", err);
           }
        }
      }
    };

    checkAndSendEmail();
  }, [urgentExpirations, preferences.channels.email, preferences.emailAddress, preferences.alertThresholdDays, loadDashboardData]);

  // Actions
  const handleSync = async () => {
    if (!isTokenValid) return;
    setSyncing(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await IBPTService.triggerSync();
      if (res.success) {
        setSuccessMsg(res.message || "Sincronização concluída.");
        await loadDashboardData(true); // Refresh data
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro desconhecido durante sincronização.");
    } finally {
      setSyncing(false);
    }
  };

  const handleRetrySync = async (item: SyncHistoryItem) => {
    if (!isTokenValid) return;
    setSyncing(true);
    setErrorMsg(null);
    setSuccessMsg(`Retentando sincronização (ID ref: ${item.id})...`);
    
    setTimeout(async () => {
        try {
            const res = await IBPTService.triggerSync();
            if (res.success) {
                setSuccessMsg("Sincronização refeita com sucesso.");
                await loadDashboardData(true);
            }
        } catch (err) {
            setErrorMsg("Falha ao refazer sincronização.");
        } finally {
            setSyncing(false);
        }
    }, 500);
  };

  const handleDownload = () => {
    if (!isTokenValid) return;
    setDownloading(true);
    setErrorMsg(null);
    
    setTimeout(() => {
        try {
            const version = statusData?.version || '25.2.H';
            const count = statusData?.totalNCMs || 14502;
            const url = IBPTService.getDownloadUrl(version, count);
            
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `Tabela_IBPT_${version}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            setSuccessMsg("Download da base CSV completa iniciado.");
        } catch (err) {
            setErrorMsg("Erro ao gerar arquivo de download.");
        } finally {
            setDownloading(false);
        }
    }, 2000);
  };

  const handleArchiveNCM = async (ncmCode: string) => {
    setProcessingNCM(ncmCode);
    try {
      const res = await IBPTService.archiveNCM(ncmCode);
      if (res.success) {
        setSuccessMsg(res.message || "NCM arquivado.");
        await loadDashboardData(true);
      }
    } catch (err) {
      setErrorMsg("Falha ao arquivar NCM.");
    } finally {
      setProcessingNCM(null);
    }
  };

  const handleUpdateNCM = async (ncmCode: string) => {
    setProcessingNCM(ncmCode);
    try {
      const res = await IBPTService.updateSingleNCM(ncmCode);
      if (res.success) {
        setSuccessMsg(res.message || "NCM atualizado.");
        await loadDashboardData(true);
      }
    } catch (err) {
      setErrorMsg("Falha ao atualizar NCM.");
    } finally {
      setProcessingNCM(null);
    }
  };

  const handleTestConnection = async () => {
    setIsTestingConnection(true);
    setConnectionTestResult(null);
    try {
      const res = await IBPTService.testConnection(apiToken);
      
      if (res.data) {
          setConnectionTestResult(res.data);
          setIsTokenValid(res.data.isValid);
          // Update the background checker status immediately as well
          setApiLiveStatus(res.data.isValid ? 'ONLINE' : 'OFFLINE');
          setLastApiCheck(new Date());
      } else {
          setIsTokenValid(false);
      }
      
    } catch (err) {
       setConnectionTestResult({
          isValid: false,
          status: 'ERROR',
          latencyMs: 0,
          statusCode: 0,
          message: "Erro de rede: Não foi possível alcançar a API.",
          timestamp: new Date().toISOString()
       });
       setIsTokenValid(false);
       setApiLiveStatus('OFFLINE');
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleOpenDetails = async (code: string) => {
    setSelectedNCM(code);
    setLoadingDetails(true);
    setNcmDetails(null);
    
    try {
      const res = await IBPTService.getNCMDetails(code);
      if (res.success) {
        setNcmDetails(res.data);
      } else {
        setErrorMsg("Não foi possível carregar os detalhes do NCM.");
      }
    } catch (err) {
      console.error(err);
      setErrorMsg("Erro ao buscar detalhes do NCM.");
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleCloseDetails = () => {
    setSelectedNCM(null);
    setNcmDetails(null);
  };

  const toggleChannel = (channel: keyof NotificationPreferences['channels']) => {
    if (channel === 'push' && notificationPermission !== 'granted') {
      requestNotificationPermission();
      return; 
    }
    setPreferences(prev => ({
      ...prev,
      channels: { ...prev.channels, [channel]: !prev.channels[channel] }
    }));
  };

  if (loadingState === SyncStatus.LOADING) {
    return (
      <div className="w-full h-96 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <RefreshCw className="w-10 h-10 text-blue-600 animate-spin" />
          <p className="text-slate-500 font-medium">Carregando dashboard IBPT...</p>
        </div>
      </div>
    );
  }

  if (loadingState === SyncStatus.ERROR) {
    return (
      <div className="w-full p-8 text-center border-2 border-dashed border-red-200 rounded-xl bg-red-50">
        <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
        <h3 className="text-lg font-bold text-red-700">Erro de Conexão</h3>
        <p className="text-red-600 mb-6">{errorMsg}</p>
        <Button onClick={() => loadDashboardData()}>Tentar Novamente</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 relative">
      
      {/* NCM Details Modal */}
      {selectedNCM && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in duration-200">
           <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
              <div className="flex items-center justify-between p-6 border-b border-slate-100">
                <div>
                   <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                     <Tag className="w-5 h-5 text-blue-600" />
                     Detalhes do NCM
                   </h3>
                   <p className="text-sm text-slate-500 font-mono mt-1">{selectedNCM}</p>
                </div>
                <button 
                  onClick={handleCloseDetails}
                  className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              
              <div className="p-6 overflow-y-auto">
                 {loadingDetails ? (
                    <div className="flex flex-col items-center justify-center py-12">
                       <RefreshCw className="w-8 h-8 text-blue-500 animate-spin mb-3" />
                       <p className="text-slate-500 text-sm">Buscando informações fiscais...</p>
                    </div>
                 ) : ncmDetails ? (
                    <div className="space-y-6">
                       {/* Header Info */}
                       <div className="flex items-start gap-4">
                          <div className="flex-1">
                             <h4 className="text-sm font-medium text-slate-500 uppercase tracking-wider mb-1">Descrição</h4>
                             <p className="text-slate-900 font-medium">{ncmDetails.description}</p>
                             <div className="mt-2 flex items-center gap-2">
                                <Badge variant="outline" className="text-xs">
                                   {ncmDetails.category}
                                </Badge>
                                {ncmDetails.status === 'EXPIRED' ? (
                                   <Badge variant="destructive">Vencido</Badge>
                                ) : (
                                   <Badge variant="warning">Vence em Breve</Badge>
                                )}
                             </div>
                          </div>
                       </div>

                       {/* Tax Rates */}
                       <div>
                          <h4 className="text-sm font-medium text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                             <Percent className="w-4 h-4" /> Alíquotas IBPT
                          </h4>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                             <div className="p-3 bg-blue-50 border border-blue-100 rounded-lg text-center">
                                <p className="text-xs text-blue-600 font-semibold mb-1">Nacional</p>
                                <p className="text-lg font-bold text-blue-800">{ncmDetails.rates.national}%</p>
                             </div>
                             <div className="p-3 bg-indigo-50 border border-indigo-100 rounded-lg text-center">
                                <p className="text-xs text-indigo-600 font-semibold mb-1">Importado</p>
                                <p className="text-lg font-bold text-indigo-800">{ncmDetails.rates.imported}%</p>
                             </div>
                             <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-lg text-center">
                                <p className="text-xs text-emerald-600 font-semibold mb-1">Estadual</p>
                                <p className="text-lg font-bold text-emerald-800">{ncmDetails.rates.state}%</p>
                             </div>
                             <div className="p-3 bg-slate-50 border border-slate-100 rounded-lg text-center">
                                <p className="text-xs text-slate-600 font-semibold mb-1">Municipal</p>
                                <p className="text-lg font-bold text-slate-800">{ncmDetails.rates.municipal}%</p>
                             </div>
                          </div>
                       </div>

                       {/* History Timeline */}
                       <div>
                          <h4 className="text-sm font-medium text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                             <History className="w-4 h-4" /> Histórico de Vigência
                          </h4>
                          <div className="border rounded-lg overflow-hidden">
                             <table className="w-full text-sm text-left">
                                <thead className="bg-slate-50 border-b border-slate-100 text-slate-500">
                                   <tr>
                                      <th className="px-4 py-2 font-medium">Versão</th>
                                      <th className="px-4 py-2 font-medium">Vigência</th>
                                      <th className="px-4 py-2 font-medium text-right">Fonte</th>
                                   </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                   {ncmDetails.history.map((record, idx) => (
                                      <tr key={idx} className="hover:bg-slate-50">
                                         <td className="px-4 py-2 font-mono text-slate-700">{record.version}</td>
                                         <td className="px-4 py-2 text-slate-600">
                                            {record.validFrom} até {record.validTo}
                                         </td>
                                         <td className="px-4 py-2 text-right text-slate-500 text-xs">{record.source}</td>
                                      </tr>
                                   ))}
                                </tbody>
                             </table>
                          </div>
                       </div>
                    </div>
                 ) : (
                    <div className="text-center py-8 text-red-500">
                       <p>Informações não encontradas.</p>
                    </div>
                 )}
              </div>
              <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end">
                  <Button onClick={handleCloseDetails}>Fechar</Button>
              </div>
           </div>
        </div>
      )}

      {/* Settings Modal Overlay */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-6 pb-2 border-b border-slate-100 shrink-0">
              <h3 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                <Settings className="w-5 h-5 text-slate-500" />
                Configurações
              </h3>
              <button 
                onClick={() => setShowSettings(false)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="flex border-b border-slate-100 px-6 shrink-0">
                <button 
                    onClick={() => setActiveSettingsTab('notifications')}
                    className={cn(
                        "pb-3 pt-4 px-4 text-sm font-medium border-b-2 transition-colors",
                        activeSettingsTab === 'notifications' 
                            ? "border-blue-500 text-blue-600" 
                            : "border-transparent text-slate-500 hover:text-slate-700"
                    )}
                >
                    Notificações
                </button>
                <button 
                    onClick={() => setActiveSettingsTab('api')}
                    className={cn(
                        "pb-3 pt-4 px-4 text-sm font-medium border-b-2 transition-colors",
                        activeSettingsTab === 'api' 
                            ? "border-blue-500 text-blue-600" 
                            : "border-transparent text-slate-500 hover:text-slate-700"
                    )}
                >
                    Integração API
                </button>
            </div>
            
            <div className="p-6 overflow-y-auto">
              {activeSettingsTab === 'notifications' ? (
                /* Notifications Tab Content */
                <div className="space-y-6">
                  {/* Threshold Setting */}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Antecedência do Alerta
                    </label>
                    <div className="flex gap-3">
                      {[7, 15, 30].map(days => (
                        <button
                          key={days}
                          onClick={() => setPreferences(prev => ({...prev, alertThresholdDays: days}))}
                          className={cn(
                            "flex-1 py-2 px-4 rounded-md text-sm font-medium border transition-colors",
                            preferences.alertThresholdDays === days
                              ? "bg-blue-50 border-blue-500 text-blue-700"
                              : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                          )}
                        >
                          {days} dias
                        </button>
                      ))}
                    </div>
                    <p className="text-xs text-slate-500 mt-2">
                      Você será notificado quando um NCM estiver a {preferences.alertThresholdDays} dias ou menos do vencimento.
                    </p>
                  </div>

                  {/* Channels */}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-3">
                      Canais de Entrega
                    </label>
                    <div className="space-y-3">
                      {/* In App */}
                      <div 
                        onClick={() => toggleChannel('inApp')}
                        className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div className={cn("p-2 rounded-full", preferences.channels.inApp ? "bg-blue-100 text-blue-600" : "bg-slate-100 text-slate-400")}>
                            <Bell className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-sm font-medium text-slate-900">Banner no Dashboard</p>
                            <p className="text-xs text-slate-500">Alertas visuais ao acessar o sistema</p>
                          </div>
                        </div>
                        <div className={cn("w-5 h-5 rounded border flex items-center justify-center", preferences.channels.inApp ? "bg-blue-600 border-blue-600" : "border-slate-300 bg-white")}>
                          {preferences.channels.inApp && <CheckCircle className="w-3.5 h-3.5 text-white" />}
                        </div>
                      </div>

                      {/* Email Section */}
                      <div className="space-y-2">
                          <div 
                            onClick={() => toggleChannel('email')}
                            className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50 transition-colors"
                          >
                            <div className="flex items-center gap-3">
                               <div className={cn("p-2 rounded-full", preferences.channels.email ? "bg-blue-100 text-blue-600" : "bg-slate-100 text-slate-400")}>
                                <Mail className="w-4 h-4" />
                              </div>
                              <div>
                                <p className="text-sm font-medium text-slate-900">E-mail</p>
                                <p className="text-xs text-slate-500">Alertas por correio eletrônico</p>
                              </div>
                            </div>
                            <div className={cn("w-5 h-5 rounded border flex items-center justify-center", preferences.channels.email ? "bg-blue-600 border-blue-600" : "border-slate-300 bg-white")}>
                               {preferences.channels.email && <CheckCircle className="w-3.5 h-3.5 text-white" />}
                            </div>
                          </div>
                          
                          {/* Configurable Email Input */}
                          {preferences.channels.email && (
                            <div className="ml-2 pl-4 border-l-2 border-slate-100 animate-in fade-in slide-in-from-top-1">
                                <label className="block text-xs font-medium text-slate-500 mb-1">
                                    Endereço de Destino
                                </label>
                                <input 
                                    type="email"
                                    value={preferences.emailAddress}
                                    onChange={(e) => setPreferences(prev => ({...prev, emailAddress: e.target.value}))}
                                    className="w-full text-sm px-3 py-2 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                                    placeholder="admin@empresa.com.br"
                                />
                            </div>
                          )}
                      </div>

                      {/* Push */}
                      <div 
                        onClick={() => toggleChannel('push')}
                        className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                           <div className={cn("p-2 rounded-full", preferences.channels.push ? "bg-blue-100 text-blue-600" : "bg-slate-100 text-slate-400")}>
                            <Smartphone className="w-4 h-4" />
                          </div>
                          <div>
                            <p className="text-sm font-medium text-slate-900">Notificação Push</p>
                            <p className="text-xs text-slate-500">Alertas do navegador (Desktop/Mobile)</p>
                          </div>
                        </div>
                        <div className={cn("w-5 h-5 rounded border flex items-center justify-center", preferences.channels.push ? "bg-blue-600 border-blue-600" : "border-slate-300 bg-white")}>
                           {preferences.channels.push && <CheckCircle className="w-3.5 h-3.5 text-white" />}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* API Integration Tab Content */
                <div className="space-y-6">
                    {/* Live Status Indicator - NEW */}
                    <div className="flex items-center justify-between p-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <div className="flex items-center gap-3">
                            <Activity className="w-4 h-4 text-slate-500" />
                            <div>
                                <p className="text-sm font-medium text-slate-900">Status do Serviço</p>
                                <p className="text-xs text-slate-500">Monitoramento em tempo real (60s)</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                             {apiLiveStatus === 'ONLINE' ? (
                                 <span className="flex h-2.5 w-2.5 relative">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500"></span>
                                 </span>
                             ) : (
                                 <span className="h-2.5 w-2.5 rounded-full bg-red-500"></span>
                             )}
                             <span className={cn(
                                 "text-xs font-semibold", 
                                 apiLiveStatus === 'ONLINE' ? "text-green-700" : 
                                 apiLiveStatus === 'OFFLINE' ? "text-red-700" : "text-slate-500"
                             )}>
                                 {apiLiveStatus === 'ONLINE' ? 'OPERACIONAL' : 
                                  apiLiveStatus === 'OFFLINE' ? 'INDISPONÍVEL' : 'VERIFICANDO...'}
                             </span>
                        </div>
                    </div>

                    {/* Token Display - Enhanced */}
                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2 flex items-center gap-2">
                           <Key className="w-4 h-4 text-slate-500" />
                           Token de Acesso (IBPT)
                        </label>
                        <div className="relative group">
                            <input 
                                type="text" 
                                value={apiToken}
                                onChange={(e) => setApiToken(e.target.value)}
                                className={cn(
                                    "w-full pl-4 pr-10 py-2.5 bg-white border rounded-lg font-mono text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all",
                                    connectionTestResult?.isValid ? "border-green-200 text-green-700" : 
                                    connectionTestResult?.isValid === false ? "border-red-200 text-red-700" : 
                                    "border-slate-200 text-slate-600"
                                )}
                                placeholder="Insira o token do IBPT..."
                            />
                            <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                                {connectionTestResult?.isValid ? (
                                     <CheckCircle className="w-4 h-4 text-green-500" />
                                ) : connectionTestResult?.isValid === false ? (
                                     <AlertCircle className="w-4 h-4 text-red-500" />
                                ) : (
                                     <Shield className="w-4 h-4 text-slate-400" />
                                )}
                            </div>
                        </div>
                        <div className="flex items-center justify-between mt-2">
                             <p className="text-xs text-slate-500">
                                Token utilizado para autenticação no serviço De Olho Na Nota.
                            </p>
                        </div>
                    </div>

                    {/* Connection Test - Enhanced */}
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                        <div className="flex items-center justify-between mb-4">
                            <h4 className="text-sm font-medium text-slate-900 flex items-center gap-2">
                                <Globe className="w-4 h-4 text-slate-500" />
                                Teste de Conectividade
                            </h4>
                            <Button 
                                size="sm" 
                                variant={isTestingConnection ? "outline" : "primary"}
                                onClick={handleTestConnection}
                                isLoading={isTestingConnection}
                                disabled={isTestingConnection}
                            >
                                <Zap className="w-4 h-4 mr-2" />
                                {isTestingConnection ? "Testando..." : "Testar API"}
                            </Button>
                        </div>
                        
                        {connectionTestResult ? (
                            <div className="space-y-3 animate-in fade-in slide-in-from-top-2">
                                 <div className="grid grid-cols-3 gap-2">
                                    <div className="bg-white p-2 rounded border border-slate-100 text-center">
                                        <span className="text-[10px] uppercase text-slate-400 font-bold tracking-wider block mb-1">Status</span>
                                        <Badge variant={connectionTestResult.isValid ? "success" : "destructive"} className="px-2 py-0.5 text-xs">
                                            {connectionTestResult.statusCode}
                                        </Badge>
                                    </div>
                                     <div className="bg-white p-2 rounded border border-slate-100 text-center">
                                        <span className="text-[10px] uppercase text-slate-400 font-bold tracking-wider block mb-1">Latência</span>
                                        <span className="text-xs font-mono font-medium text-slate-700">{connectionTestResult.latencyMs}ms</span>
                                    </div>
                                     <div className="bg-white p-2 rounded border border-slate-100 text-center">
                                        <span className="text-[10px] uppercase text-slate-400 font-bold tracking-wider block mb-1">Resultado</span>
                                        {connectionTestResult.isValid ? (
                                             <Check className="w-4 h-4 text-green-500 mx-auto" />
                                        ) : (
                                             <X className="w-4 h-4 text-red-500 mx-auto" />
                                        )}
                                    </div>
                                 </div>

                                {/* Console-like Output */}
                                <div className="bg-slate-900 rounded-lg p-3 font-mono text-xs overflow-hidden shadow-inner">
                                    <div className="flex items-center gap-2 text-slate-500 border-b border-slate-800 pb-2 mb-2">
                                        <Terminal className="w-3 h-3" />
                                        <span>Console Output</span>
                                    </div>
                                    <div className={cn("break-all mb-1", connectionTestResult.isValid ? "text-green-400" : "text-red-400")}>
                                        <span className="text-slate-500 mr-2">$</span>
                                        {connectionTestResult.message}
                                    </div>
                                    <div className="text-slate-600">
                                         <span className="text-slate-500 mr-2">@</span>
                                         {formatDate(connectionTestResult.timestamp)}
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="text-center py-8 bg-slate-100/50 rounded border border-dashed border-slate-200">
                                <p className="text-slate-500 text-sm mb-1">Nenhum teste manual realizado</p>
                                <p className="text-xs text-slate-400">Clique no botão para verificar a API</p>
                            </div>
                        )}
                    </div>
                </div>
              )}
            </div>

            <div className="p-6 bg-slate-50 border-t border-slate-100 flex justify-end shrink-0 rounded-b-xl">
              <Button onClick={() => setShowSettings(false)}>
                Fechar
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Invalid Token Banner - High Priority */}
      {!isTokenValid && (
        <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-r-lg shadow-sm flex items-start gap-3 animate-in fade-in slide-in-from-top-2">
          <Shield className="w-6 h-6 text-red-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h4 className="font-bold text-red-800">Token de Acesso Inválido</h4>
            <p className="text-sm text-red-700 mt-1">
              A sincronização está desativada porque o token da API IBPT não é válido ou expirou.
              Por favor, atualize suas credenciais para continuar.
            </p>
            <Button 
              variant="outline" 
              size="sm" 
              className="mt-3 bg-white border-red-200 text-red-700 hover:bg-red-50 hover:text-red-900 hover:border-red-300"
              onClick={() => {
                setActiveSettingsTab('api');
                setShowSettings(true);
              }}
            >
              <Settings className="w-4 h-4 mr-2" />
              Corrigir Token nas Configurações
            </Button>
          </div>
        </div>
      )}

      {/* Dashboard Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-lg font-semibold text-slate-700">Visão Geral</h2>
        
        <div className="flex items-center gap-2">
          <Button 
            onClick={() => setShowSettings(true)}
            variant="outline"
            size="sm"
            className="text-slate-600 border-slate-300"
          >
            <Settings className="w-4 h-4 mr-2" />
            Configurações
          </Button>
          
          {notificationPermission === 'default' && (
            <Button 
              onClick={requestNotificationPermission} 
              variant="outline" 
              size="sm"
              className="text-blue-600 border-blue-200 hover:bg-blue-50"
            >
              <BellRing className="w-4 h-4 mr-2" />
              Ativar Push
            </Button>
          )}
        </div>
      </div>

      {/* Urgent Expiration Banner (In-App Channel) */}
      {preferences.channels.inApp && showUrgentBanner && urgentExpirations.length > 0 && (
        <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-r-lg shadow-sm flex items-start gap-3 animate-in fade-in slide-in-from-top-2">
          <Bell className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h4 className="font-bold text-amber-800">Atenção Necessária</h4>
            <p className="text-sm text-amber-700 mt-1">
              Existem <strong>{urgentExpirations.length} códigos NCM</strong> vencendo nos próximos {preferences.alertThresholdDays} dias. 
              Verifique a tabela de monitoramento abaixo para evitar problemas fiscais.
            </p>
          </div>
          <button 
            onClick={() => setShowUrgentBanner(false)} 
            className="text-amber-400 hover:text-amber-600 transition-colors"
            aria-label="Dispensar alerta"
          >
            ✕
          </button>
        </div>
      )}

      {/* Notifications Area */}
      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="ml-auto text-red-500 hover:text-red-700">✕</button>
        </div>
      )}
      
      {successMsg && (
        <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
          <CheckCircle className="w-5 h-5 shrink-0" />
          <span>{successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="ml-auto text-green-500 hover:text-green-700">✕</button>
        </div>
      )}

      {/* Consolidated Top Controls & Status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        
        {/* Card 1: Main Status Hub (Spans 2 columns) */}
        <Card className="border-l-4 border-l-blue-500 md:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500 uppercase tracking-wider flex items-center gap-2">
              <Database className="w-4 h-4" />
              Status da Base e Versionamento
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row items-center gap-6">
              
              {/* Statistic Section */}
              <div className="flex flex-col items-center sm:items-start min-w-[120px] text-center sm:text-left">
                <p className="text-3xl font-bold text-slate-900">{statusData?.totalNCMs.toLocaleString()}</p>
                <p className="text-xs text-slate-500 mt-1 font-medium">NCMs Ativos</p>
              </div>

              {/* Consolidated Info Sub-card */}
              <div className="flex-1 w-full bg-slate-50 rounded-lg border border-slate-100 p-4 flex flex-col sm:flex-row gap-4 justify-between items-center sm:items-start">
                  
                  {/* Version Info Group */}
                  <div className="flex flex-col gap-1 w-full sm:w-auto">
                      <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Versão da Tabela</span>
                      <div className="flex items-center gap-4 mt-1">
                          <div>
                              <p className="text-xs text-slate-500 mb-0.5">Instalada</p>
                              <p className="text-sm font-mono font-bold text-slate-800">{statusData?.version}</p>
                          </div>
                          
                          <div className="h-8 w-px bg-slate-200"></div>

                          <div>
                              <p className="text-xs text-slate-500 mb-0.5">Disponível</p>
                              <div className="flex items-center gap-2">
                                  <p className={cn("text-sm font-mono font-bold", !statusData?.isUpToDate ? "text-blue-600" : "text-slate-600")}>
                                      {statusData?.latestVersion || '---'}
                                  </p>
                                  {!statusData?.isUpToDate && statusData?.latestVersion && (
                                      <Badge variant="warning" className="text-[10px] px-1.5 h-4">Nova</Badge>
                                  )}
                              </div>
                          </div>
                      </div>
                  </div>

                  {/* Sync Info Group */}
                  <div className="flex flex-col gap-1 w-full sm:w-auto sm:text-right border-t sm:border-t-0 sm:border-l border-slate-200 pt-3 sm:pt-0 sm:pl-6">
                      <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Última Atualização</span>
                      <div className="flex items-center sm:justify-end gap-2 mt-1">
                        <Clock className="w-4 h-4 text-slate-400" />
                        <span className="text-sm font-medium text-slate-700">
                             {statusData?.lastSync ? formatDate(statusData.lastSync) : 'Pendente'}
                        </span>
                      </div>
                      {statusData?.nextScheduledSync && (
                          <p className="text-[10px] text-slate-400 mt-0.5">
                              Próxima verificação: {new Date(statusData.nextScheduledSync).toLocaleDateString('pt-BR')}
                          </p>
                      )}
                  </div>

              </div>

            </div>
          </CardContent>
        </Card>

        {/* Card 2: Operations Center (Spans 1 column) */}
        <Card className={cn("border-l-4", !isTokenValid ? "border-l-red-500" : "border-l-purple-500")}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500 uppercase tracking-wider flex items-center gap-2">
              <Layers className="w-4 h-4" />
              Operações
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
             <Button 
                onClick={handleSync} 
                disabled={syncing || !isTokenValid} 
                isLoading={syncing}
                size="sm" 
                className="w-full justify-start"
              >
                <RefreshCcw className="w-4 h-4 mr-2" />
                {syncing ? 'Sincronizando...' : 'Sincronizar Agora'}
              </Button>
              
              <Button 
                variant="outline" 
                size="sm" 
                className="w-full group justify-start" 
                onClick={handleDownload}
                disabled={!isTokenValid || downloading}
                isLoading={downloading}
              >
                <Download className="w-4 h-4 mr-2 group-hover:text-emerald-600 transition-colors" />
                {downloading ? "Gerando Arquivo..." : "Baixar Base CSV"}
              </Button>

              {!isTokenValid && (
                  <div className="mt-1 pt-2 border-t border-red-50 text-center">
                    <button 
                        onClick={() => {
                            setActiveSettingsTab('api');
                            setShowSettings(true);
                        }}
                        className="text-xs font-semibold text-red-600 hover:text-red-800 hover:underline flex items-center justify-center gap-1 transition-colors w-full"
                    >
                        <Settings className="w-3 h-3" />
                        Corrigir Token
                    </button>
                  </div>
              )}
          </CardContent>
        </Card>
      </div>

      {/* Expiration Monitoring Section */}
      {expirationData && (expirationData.expiredCount > 0 || expirationData.expiringSoonCount > 0) && (
        <Card className={cn("border-2", expirationData.expiredCount > 0 ? "border-red-100" : "border-amber-100")}>
          <CardHeader className="flex flex-row items-center justify-between pb-2 bg-slate-50/50 rounded-t-xl border-b border-slate-100">
            <div className="flex items-center gap-2">
              <AlertTriangle className={cn("w-5 h-5", expirationData.expiredCount > 0 ? "text-red-500" : "text-amber-500")} />
              <CardTitle className="text-slate-800">Monitoramento de Validade NCM</CardTitle>
            </div>
            <div className="flex gap-2">
              <Badge variant="destructive" className="px-3 py-1">
                {expirationData.expiredCount} Expirados
              </Badge>
              <Badge variant="warning" className="px-3 py-1">
                 {expirationData.expiringSoonCount} A Vencer
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
             <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-slate-500 font-medium border-b border-slate-100">
                  <tr>
                    <th className="px-4 py-3">Código NCM</th>
                    <th className="px-4 py-3">Descrição</th>
                    <th className="px-4 py-3">Validade</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expirationData.items.map((item) => (
                    <tr key={item.code} className="hover:bg-slate-50 transition-colors">
                      <td 
                        className="px-4 py-3 font-mono text-blue-600 hover:text-blue-800 hover:underline cursor-pointer transition-colors"
                        onClick={() => handleOpenDetails(item.code)}
                        title="Ver detalhes do NCM"
                      >
                        {item.code}
                      </td>
                      <td className="px-4 py-3 text-slate-600 max-w-md truncate" title={item.description}>{item.description}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {new Date(item.expirationDate).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="px-4 py-3">
                        {item.status === 'EXPIRED' ? (
                          <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-1 rounded">Vencido</span>
                        ) : (
                          <span className="text-xs font-bold text-amber-600 bg-amber-50 px-2 py-1 rounded">Vence em breve</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Button 
                            variant="outline" 
                            size="sm" 
                            className="h-8 text-xs border-slate-200"
                            onClick={() => handleArchiveNCM(item.code)}
                            isLoading={processingNCM === item.code}
                            disabled={!!processingNCM}
                          >
                            <Archive className="w-3 h-3 mr-1" /> Arquivar
                          </Button>
                          <Button 
                            variant="primary" 
                            size="sm" 
                            className="h-8 text-xs bg-blue-600 hover:bg-blue-700"
                            onClick={() => handleUpdateNCM(item.code)}
                            isLoading={processingNCM === item.code}
                            disabled={!!processingNCM}
                          >
                            <ArrowUpCircle className="w-3 h-3 mr-1" /> Atualizar
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* History Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-slate-500" />
            <CardTitle>Histórico de Operações</CardTitle>
          </div>
          <Badge variant="outline" className="text-xs font-normal">
            Sincronizações e Auditoria
          </Badge>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
             <div className="text-center py-12 text-slate-500">
                <p>Nenhum histórico de sincronização encontrado.</p>
             </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-500 font-medium">
                  <tr>
                    <th className="px-4 py-3 rounded-tl-lg">Data/Hora</th>
                    <th className="px-4 py-3">Origem</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Registros</th>
                    <th className="px-4 py-3 text-right">Duração</th>
                    <th className="px-4 py-3">Detalhes</th>
                    <th className="px-4 py-3 rounded-tr-lg text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 text-slate-900 font-medium">
                        {formatDate(item.timestamp)}
                      </td>
                      <td className="px-4 py-3">
                        {item.triggeredBy === 'SCHEDULED' && (
                           <Badge variant="default" className="bg-blue-100 text-blue-700 border-blue-200">
                             <Clock className="w-3 h-3 mr-1" /> Agendado
                           </Badge>
                        )}
                        {item.triggeredBy === 'MANUAL' && (
                           <Badge variant="default" className="bg-indigo-100 text-indigo-700 border-indigo-200">
                             <User className="w-3 h-3 mr-1" /> Manual
                           </Badge>
                        )}
                        {item.triggeredBy === 'SYSTEM_AUDIT' && (
                           <Badge variant="outline" className="bg-slate-100 text-slate-600 border-slate-200">
                             <Cpu className="w-3 h-3 mr-1" /> Sistema
                           </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {item.status === 'SUCCESS' ? (
                          <div className="flex items-center gap-1.5 text-green-700 text-xs font-medium">
                            <CheckCircle className="w-4 h-4" /> Sucesso
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-red-700 text-xs font-medium">
                            <AlertCircle className="w-4 h-4" /> Falha
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {item.recordsProcessed.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {(item.durationMs / 1000).toFixed(2)}s
                      </td>
                      <td className="px-4 py-3 text-slate-500 max-w-xs truncate" title={item.details}>
                        {item.details}
                      </td>
                      <td className="px-4 py-3 text-right">
                         {(item.status === 'FAILURE' || item.triggeredBy === 'MANUAL') && (
                           <Button 
                             size="sm" 
                             variant="ghost" 
                             className="h-8 w-8 p-0 text-slate-500 hover:text-blue-600"
                             title={!isTokenValid ? "Token inválido" : "Refazer sincronização"}
                             onClick={() => handleRetrySync(item)}
                             disabled={syncing || !isTokenValid}
                           >
                              <RefreshCcw className={cn("w-4 h-4", syncing ? "animate-spin" : "")} />
                           </Button>
                         )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default IBPTManager;