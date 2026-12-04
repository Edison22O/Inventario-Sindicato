import { useState, useEffect } from 'react';
import { ShieldCheck, Sparkles, Monitor, Clock, Calendar, Radio, Layers } from 'lucide-react';
import { authService } from '@/services/authService';
import api from '@/shared/services/api';
import { useWebSocket } from '@/shared/context/WebSocketContext';
import { getImageUrl } from '@/shared/utils/getImageUrl';

const Home = () => {
  const userRole = authService.getUserRole();
  const userName = authService.getUserName();
  const wsState = useWebSocket();

  const [orgName, setOrgName] = useState('Sindicato de Choferes Profesionales del Cantón Espejo');
  const [logoUrl, setLogoUrl] = useState('/logo.png');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const fetchOrgData = async () => {
      try {
        const response = await api.get('/system-settings/');
        if (response.data) {
          if (response.data.organization_name) setOrgName(response.data.organization_name);
          if (response.data.logo) setLogoUrl(getImageUrl(response.data.logo) || response.data.logo);
        }
      } catch (error) {
        console.error('Error fetching org data', error);
      }
    };
    fetchOrgData();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const getGreeting = () => {
    const hour = now.getHours();
    if (hour < 12) return 'Buenos días';
    if (hour < 19) return 'Buenas tardes';
    return 'Buenas noches';
  };

  const formattedDate = now.toLocaleDateString('es-EC', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const formattedTime = now.toLocaleTimeString('es-EC', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const pillars = [
    {
      icon: Monitor,
      title: 'Control de Equipos',
      description: 'Registro organizado de activos tecnológicos por departamento, categoría y proveedor.',
      iconBox: 'bg-emerald-600',
    },
    {
      icon: Layers,
      title: 'Trazabilidad Completa',
      description: 'Seguimiento continuo de estados, mantenimientos preventivos, correctivos y bajas.',
      iconBox: 'bg-amber-500',
    },
    {
      icon: Radio,
      title: 'Sincronización en Vivo',
      description: 'Actualizaciones instantáneas en toda la plataforma mediante conexión en tiempo real.',
      iconBox: 'bg-emerald-800',
    },
  ];

  return (
    <div className="relative min-h-full flex flex-col justify-center overflow-hidden bg-slate-50 px-4 sm:px-8 py-10">
      {/* Subtle Dotted Pattern Background (sin gradientes) */}
      <div
        className="absolute inset-0 opacity-[0.04] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(#065f46 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />

      <div className="relative z-10 max-w-5xl mx-auto w-full space-y-8">
        {/* Main Welcome Card */}
        <div className="relative overflow-hidden rounded-[2rem] bg-white border border-slate-200/80 shadow-[0_20px_50px_-15px_rgba(6,78,59,0.1)]">
          {/* Top Solid Emerald Banner Accent */}
          <div className="h-2.5 w-full bg-emerald-700" />

          <div className="p-8 sm:p-12 md:p-14">
            <div className="flex flex-col lg:flex-row items-center lg:items-start gap-8 lg:gap-12">
              {/* Institutional Logo Frame */}
              <div className="shrink-0">
                <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-[1.75rem] bg-emerald-50/50 border border-emerald-200/70 shadow-sm p-3 flex items-center justify-center">
                  <img
                    src={logoUrl}
                    alt="Logo Institucional"
                    className="w-full h-full object-contain"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                </div>
              </div>

              {/* Greeting & Organization Info */}
              <div className="flex-1 text-center lg:text-left">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold uppercase tracking-wider mb-4">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>Sistema de Inventario Institucional</span>
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight">
                  {getGreeting()},{' '}
                  <span className="text-emerald-700">
                    {userName || 'Bienvenido'}
                  </span>
                </h1>

                <p className="mt-3 text-base sm:text-lg text-slate-600 font-medium max-w-2xl mx-auto lg:mx-0 leading-relaxed">
                  Bienvenido a la plataforma de gestión de{' '}
                  <span className="text-emerald-800 font-bold">{orgName}</span>.
                </p>

                {/* Status & Metadata Pills */}
                <div className="mt-6 flex flex-wrap items-center justify-center lg:justify-start gap-3">
                  {userRole && (
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-slate-100 border border-slate-200 text-slate-700 text-xs sm:text-sm font-semibold">
                      <ShieldCheck className="w-4 h-4 text-emerald-700" />
                      <span>Perfil: {userRole}</span>
                    </div>
                  )}

                  <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-slate-100 border border-slate-200 text-slate-700 text-xs sm:text-sm font-semibold capitalize">
                    <Calendar className="w-4 h-4 text-emerald-700" />
                    <span>{formattedDate}</span>
                  </div>

                  <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-slate-100 border border-slate-200 text-slate-700 text-xs sm:text-sm font-semibold tabular-nums">
                    <Clock className="w-4 h-4 text-amber-600" />
                    <span>{formattedTime}</span>
                  </div>

                  <div
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl border text-xs sm:text-sm font-semibold ${
                      wsState.isConnected
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : wsState.isConnecting
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        wsState.isConnected
                          ? 'bg-emerald-500 animate-pulse'
                          : wsState.isConnecting
                          ? 'bg-amber-500 animate-ping'
                          : 'bg-red-500'
                      }`}
                    />
                    <span>
                      {wsState.isConnected
                        ? 'Conexión en tiempo real activa'
                        : wsState.isConnecting
                        ? 'Conectando servidor...'
                        : 'Sin conexión en tiempo real'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Informational System Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {pillars.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="group relative bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm hover:shadow-md transition-all duration-300"
              >
                <div
                  className={`w-12 h-12 rounded-2xl ${pillar.iconBox} flex items-center justify-center text-white shadow-sm mb-4 group-hover:scale-105 transition-transform duration-300`}
                >
                  <Icon className="w-6 h-6" />
                </div>
                <h2 className="text-lg font-bold text-slate-900 mb-1.5">
                  {pillar.title}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {pillar.description}
                </p>
              </div>
            );
          })}
        </div>

        {/* Subtle Navigation Hint */}
        <div className="text-center pt-1">
          <p className="text-xs sm:text-sm font-medium text-slate-400 tracking-wide">
            Utiliza el menú lateral izquierdo para acceder a todas las secciones del inventario.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Home;
