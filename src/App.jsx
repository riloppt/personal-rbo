import React, { useState, useEffect, useCallback, useRef } from 'react';
import { sb } from './lib/supabase';
import { ThemeCtx, buildTheme } from './theme';
import { getGlobalStyle } from './theme/globalStyle';
import { Sidebar } from './components/layout/Sidebar';
import { BottomNav } from './components/layout/BottomNav';
import { Loading } from './components/ui/Loading';
import { LoginScreen } from './pages/auth/LoginScreen';
import { AccessDenied } from './pages/auth/AccessDenied';
import { MfaEnrollScreen, MfaVerifyScreen, MfaErrorScreen } from './pages/auth/MfaScreens';
import { Dashboard } from './pages/Dashboard';
import { Contratos } from './pages/Contratos';
import { ClientesPage } from './pages/Clientes';
import { Definicoes } from './pages/Definicoes';
import { Tickets } from './pages/Tickets';
import { Equipamentos } from './pages/Equipamentos';
import { Assistencias } from './pages/Assistencias';
import { checkPermission } from './lib/permissions';

const checkMobile = () => {
  const w = window.visualViewport?.width ?? window.innerWidth;
  return w < 768;
};

export const navItems = [
  { id: 'dashboard',    label: 'Dashboard',    icon: 'dashboard'  },
  { id: 'clientes',     label: 'Clientes',     icon: 'clients'    },
  { id: 'contratos',    label: 'Contratos',    icon: 'contracts'  },
  { id: 'tickets',      label: 'Tickets',      icon: 'wrench'     },
  { id: 'equipamentos', label: 'Equipamentos', icon: 'cpu'        },
  { id: 'definicoes',   label: 'Definições',   icon: 'settings'   },
];

export default function App() {
  const [page,        setPage]        = useState("dashboard");
  const [pageParams,  setPageParams]  = useState(null);   // filtro inicial passado via navigate(id, params)
  const [sideOpen,    setSideOpen]    = useState(false);
  const [darkMode,    setDarkMode]    = useState(true); // default até o perfil carregar
  const [accent,      setAccent]      = useState('teal');
  const [isMobile,    setIsMobile]    = useState(checkMobile);
  const [session,     setSession]     = useState(null);
  const [profile,     setProfile]     = useState(null);   // rbo_profiles row
  const [permissions, setPermissions] = useState([]);      // rbo_permissions rows
  const [authLoading, setAuthLoading] = useState(true);
  // Estado MFA, associado ao utilizador a que se refere (nunca reaproveita o estado de outra sessão).
  // status: 'loading' | 'enroll' | 'verify' | 'ok' | 'error'
  const [mfa,         setMfa]         = useState({ userId: null, status: 'loading', factorId: null });
  const initialLoadDone = useRef(false);

  const theme = buildTheme(accent, darkMode);

  // ── Auth ──────────────────────────────────────────────────────────────────
  // MFA TOTP obrigatório: sessão aal2 → ok; fator verificado → pedir código; sem fator → configurar.
  // listFactors lê o utilizador no servidor, por isso reflete fatores removidos no painel do Supabase.
  const checkMfa = useCallback(async (userId) => {
    const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel === 'aal2') { setMfa({ userId, status: 'ok', factorId: null }); return; }
    const { data, error } = await sb.auth.mfa.listFactors();
    if (error) { setMfa({ userId, status: 'error', factorId: null }); return; }
    const verified = (data?.all || []).find(f => f.factor_type === 'totp' && f.status === 'verified');
    setMfa(verified
      ? { userId, status: 'verify', factorId: verified.id }
      : { userId, status: 'enroll', factorId: null });
  }, []);

  const loadProfile = useCallback(async (userId) => {
    if (!initialLoadDone.current) setAuthLoading(true);
    const [{ data }, { data: perms }] = await Promise.all([
      sb.from("rbo_profiles").select("*").eq("id", userId).single(),
      sb.from("rbo_permissions").select("*"),
      checkMfa(userId).catch(() => setMfa({ userId, status: 'error', factorId: null })),
    ]);
    setProfile(data || null);
    setPermissions(perms || []);
    if (data) {
      setDarkMode(data.dark_mode ?? true);
      setAccent(data.accent || 'teal');
    }
    setAuthLoading(false);
    initialLoadDone.current = true;
  }, [checkMfa]);

  useEffect(() => {
    sb.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) loadProfile(session.user.id);
      else setAuthLoading(false);
    });
    const { data: { subscription } } = sb.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED') { setSession(session); return; }
      if (event === 'MFA_CHALLENGE_VERIFIED') {
        // Sessão promovida a aal2: só é preciso reavaliar o MFA, não o perfil.
        setSession(session);
        if (session) checkMfa(session.user.id).catch(() => setMfa({ userId: session.user.id, status: 'error', factorId: null }));
        return;
      }
      setSession(session);
      if (session) loadProfile(session.user.id);
      else { setProfile(null); setMfa({ userId: null, status: 'loading', factorId: null }); setAuthLoading(false); }
    });
    return () => subscription.unsubscribe();
  }, [loadProfile, checkMfa]);

  // Garante meta viewport + desativa service worker (evita cache desatualizada)
  useEffect(()=>{
    let meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'viewport';
      document.head.appendChild(meta);
    }
    meta.content = 'width=device-width, initial-scale=1, viewport-fit=cover';
    setIsMobile(checkMobile());
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations()
        .then(regs => regs.forEach(r => r.unregister()));
    }
  },[]);

  useEffect(()=>{
    const fn = ()=>setIsMobile(checkMobile());
    window.addEventListener("resize", fn);
    window.visualViewport?.addEventListener("resize", fn);
    return ()=>{
      window.removeEventListener("resize", fn);
      window.visualViewport?.removeEventListener("resize", fn);
    };
  },[]);

  useEffect(()=>{ if(isMobile) setSideOpen(false); },[isMobile]);

  const currentUserId = session?.user?.id || null;
  const hasPermission = useCallback(chave => checkPermission(profile, permissions, chave), [profile, permissions]);
  const recheckMfa = useCallback(() => {
    if (!currentUserId) return;
    setMfa({ userId: currentUserId, status: 'loading', factorId: null });
    checkMfa(currentUserId).catch(() => setMfa({ userId: currentUserId, status: 'error', factorId: null }));
  }, [currentUserId, checkMfa]);
  const visibleNavItems = navItems.filter(item => item.id !== 'definicoes' || hasPermission('access_definicoes'));

  const navigate = (id, params = null) => { setPage(id); setPageParams(params); if(isMobile) setSideOpen(false); };

  useEffect(() => {
    if (page === 'definicoes' && profile && !hasPermission('access_definicoes')) setPage('dashboard');
  }, [page, profile, hasPermission]);

  const toggleDark = async () => {
    const next = !darkMode;
    setDarkMode(next);
    if (currentUserId) {
      await sb.from("rbo_profiles").update({ dark_mode: next }).eq("id", currentUserId);
    }
  };

  const changeAccent = async (newAccent) => {
    setAccent(newAccent);
    if (currentUserId) {
      await sb.from("rbo_profiles").update({ accent: newAccent }).eq("id", currentUserId);
    }
  };

  const pages = {
    dashboard:  <Dashboard navigate={navigate}/>,
    contratos:  <Contratos initialFilter={pageParams}/>,
    clientes:   <ClientesPage/>,
    equipamentos: <Equipamentos navigate={navigate}/>,
    tickets:    <Tickets currentUserId={currentUserId} initialFilter={pageParams}/>,
    assistencias: <Assistencias navigate={navigate}/>,
    definicoes: <Definicoes currentUserId={currentUserId} profile={profile} accent={accent} onAccentChange={changeAccent}/>,
  };

  // Auth guards: sessão → perfil ativo → MFA (o último antes de mostrar a app)
  const spinner = (
    <div style={{minHeight:"100vh",background:"#0a1818",display:"flex",alignItems:"center",justifyContent:"center"}}>
      <style>{"@keyframes spin{to{transform:rotate(360deg);}}"}</style>
      <svg width={32} height={32} viewBox="0 0 24 24" fill="none" stroke="#1a7a7a" strokeWidth="2" strokeLinecap="round" style={{animation:"spin .8s linear infinite"}}>
        <circle cx="12" cy="12" r="10" strokeOpacity=".2"/><path d="M12 2a10 10 0 0 1 10 10"/>
      </svg>
    </div>
  );
  const authScreen = content => <ThemeCtx.Provider value={theme}><style>{getGlobalStyle(theme)}</style>{content}</ThemeCtx.Provider>;

  if (authLoading) return spinner;
  if (!session) return authScreen(<LoginScreen/>);
  if (!profile || !profile.ativo) return authScreen(<AccessDenied email={session.user.email}/>);

  const mfaStatus = mfa.userId === session.user.id ? mfa.status : 'loading';
  if (mfaStatus === 'error')  return authScreen(<MfaErrorScreen onRetry={recheckMfa}/>);
  if (mfaStatus === 'enroll') return authScreen(<MfaEnrollScreen email={session.user.email} onRecheck={recheckMfa}/>);
  if (mfaStatus === 'verify') return authScreen(<MfaVerifyScreen factorId={mfa.factorId} onRecheck={recheckMfa}/>);
  if (mfaStatus !== 'ok')     return spinner;

  return (
    <ThemeCtx.Provider value={theme}>
      <style>{getGlobalStyle(theme)}</style>

      <div style={{display:"flex",minHeight:"100vh",background:theme.grey50}}>

        {/* ── Desktop Sidebar ── */}
        {!isMobile && (
          <Sidebar
            sideOpen={sideOpen}
            setSideOpen={setSideOpen}
            page={page}
            navigate={navigate}
            darkMode={darkMode}
            toggleDark={toggleDark}
            profile={profile}
            navItems={visibleNavItems}
          />
        )}

        {/* ── Main content ── */}
        <div style={{flex:1,display:"flex",flexDirection:"column",minWidth:0}}>
          {/* Mobile: top bar simples com título da página */}
          {isMobile && (
            <div style={{position:"sticky",top:0,background:theme.tealD,padding:"0 16px",height:52,display:"flex",alignItems:"center",justifyContent:"space-between",zIndex:50,flexShrink:0}}>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <div style={{width:28,height:28,borderRadius:8,background:"#ffffff",display:"flex",alignItems:"center",justifyContent:"center"}}>
                  <svg width="16" height="16" viewBox="0 0 50 50" fill="none">
                    <path d="M8 42 C8 42 8 8 8 8 C8 4 12 4 12 4 C12 4 28 4 28 4 C42 4 42 18 34 22 C42 26 44 42 30 42 Z" fill={theme.tealD}/>
                  </svg>
                </div>
                <span style={{color:"#ffffff",fontWeight:700,fontSize:15}}>RBO</span>
              </div>
              <span style={{color:theme.sidebarFg,fontSize:13,fontWeight:500}}>
                {navItems.find(n=>n.id===page)?.label||(page==="assistencias"?"Assistências":"")}
              </span>
            </div>
          )}

          <main style={{
            flex:1,
            padding: isMobile ? "14px 12px" : "28px 32px",
            paddingBottom: isMobile ? "calc(62px + env(safe-area-inset-bottom, 0px) + 12px)" : undefined,
            maxWidth:"100%",
            overflow:"hidden",
          }}>
            {pages[page]}
          </main>
        </div>
      </div>

      {/* ── Mobile Bottom Navigation ── */}
      {isMobile && (
        <BottomNav
          page={page}
          onNavigate={navigate}
          darkMode={darkMode}
          onToggleDark={toggleDark}
          navItems={visibleNavItems}
        />
      )}
    </ThemeCtx.Provider>
  );
}
