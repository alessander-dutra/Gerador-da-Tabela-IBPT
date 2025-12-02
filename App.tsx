import React from 'react';
import IBPTManager from './components/IBPTManager';
import { ShieldCheck } from 'lucide-react';

const App: React.FC = () => {
  return (
    <div className="min-h-screen flex flex-col">
      {/* Header / Navigation Simulation */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-blue-600 p-1.5 rounded-lg">
              <ShieldCheck className="w-6 h-6 text-white" />
            </div>
            <span className="text-xl font-bold text-slate-900 tracking-tight">SimplERP</span>
          </div>
          <div className="text-sm text-slate-500">
            Administrative Dashboard
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 bg-slate-50 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-slate-900">Integração IBPT</h1>
            <p className="mt-2 text-slate-600">
              Gerencie a sincronização automática e manual da tabela de tributação (NCM) via API De Olho Na Nota.
            </p>
          </div>
          
          <IBPTManager />
        </div>
      </main>
      
      <footer className="bg-white border-t border-slate-200 py-6">
        <div className="max-w-7xl mx-auto px-4 text-center text-sm text-slate-400">
          &copy; {new Date().getFullYear()} SimplERP System. All rights reserved.
        </div>
      </footer>
    </div>
  );
};

export default App;