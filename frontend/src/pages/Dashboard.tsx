import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { LogOut, LayoutDashboard, UserCheck } from 'lucide-react';

export const Dashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col relative overflow-hidden select-none">
      {/* Background spotlights */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(124,58,237,0.12),transparent_50%)] pointer-events-none z-0" />
      
      <header className="border-b border-slate-800/80 bg-slate-900/40 backdrop-blur-md relative z-10 px-6 py-4 flex justify-between items-center">
        <div className="flex items-center gap-2">
          <LayoutDashboard className="h-6 w-6 text-violet-400" />
          <span className="text-xl font-bold bg-gradient-to-r from-violet-400 via-indigo-200 to-blue-400 bg-clip-text text-transparent">
            FinSmartAI
          </span>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-2 py-2 px-4 rounded-xl border border-slate-800 hover:border-red-500/30 hover:bg-red-500/10 text-slate-300 hover:text-red-400 font-medium transition-all"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      </header>

      <main className="flex-1 flex flex-col justify-center items-center p-6 relative z-10 text-center max-w-2xl mx-auto">
        <div className="p-4 bg-violet-600/10 border border-violet-500/20 rounded-full text-violet-400 mb-6">
          <UserCheck className="h-10 w-10" />
        </div>
        <h1 className="text-4xl font-extrabold bg-gradient-to-r from-slate-100 to-slate-400 bg-clip-text text-transparent tracking-tight mb-2">
          Welcome back, {user?.name || 'Investor'}!
        </h1>
        <p className="text-slate-400 mb-8 leading-relaxed">
          Your FinSmartAI secure multi-tenant identity session is active. This session is monitored under our zero-trust auditing system.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
          <div className="p-6 bg-slate-900/50 border border-slate-800 rounded-2xl text-left">
            <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-2">Account Status</h3>
            <p className="text-lg font-bold text-slate-200">Verified & Active</p>
          </div>
          <div className="p-6 bg-slate-900/50 border border-slate-800 rounded-2xl text-left">
            <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-2">Preferred Currency</h3>
            <p className="text-lg font-bold text-slate-200">{user?.preferences?.currency || 'USD'}</p>
          </div>
        </div>
      </main>
    </div>
  );
};
