import React, { useState, useEffect, useRef } from 'react';
import { useTheme } from '../../theme';
import { Icon } from '../../components/ui/Icon';
import { CopyBtn } from '../../components/ui/CopyBtn';
import { sb } from '../../lib/supabase';

// Ecrãs de MFA (TOTP) obrigatório. Seguem o layout do LoginScreen, mas usam o
// tema do perfil (modo claro/escuro + acento), que já está carregado nesta fase.

const STYLES = `
  @keyframes gradientShift {
    0%   { background-position: 0% 50%; }
    50%  { background-position: 100% 50%; }
    100% { background-position: 0% 50%; }
  }
  @keyframes logoFade {
    from { opacity: 0; transform: translateY(-10px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes cardIn {
    from { opacity: 0; transform: translateY(18px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes spin {
    to { transform: rotate(360deg); }
  }
`;

const CODE_LEN = 6;

const mfaErrorMsg = (error) => {
  switch (error?.code) {
    case 'mfa_verification_failed':
      return "Código incorreto ou expirado. Introduz o código que aparece agora na app de autenticação.";
    case 'mfa_challenge_expired':
      return "O pedido de verificação expirou. Introduz o código atual e tenta de novo.";
    case 'mfa_ip_address_mismatch':
      return "A tua ligação mudou durante a configuração. Recomeça a configuração.";
    case 'over_request_rate_limit':
      return "Demasiadas tentativas. Aguarda alguns minutos e tenta de novo.";
    default:
      return error?.name === 'AuthRetryableFetchError'
        ? "Sem ligação ao servidor. Verifica a ligação e tenta de novo."
        : "Não foi possível validar o código. Tenta novamente.";
  }
};

// ── Layout partilhado ─────────────────────────────────────────────────────────
const AuthShell = ({ title, subtitle, children }) => {
  const C = useTheme();
  return (
    <>
      <style>{STYLES}</style>
      <div style={{
        minHeight:"100vh",
        background:`linear-gradient(-45deg, ${C.grey50}, ${C.tealXL}, ${C.grey50}, ${C.tealXL})`,
        backgroundSize:"400% 400%",
        animation:"gradientShift 18s ease infinite",
        display:"flex", alignItems:"center", justifyContent:"center",
        padding:20,
      }}>
        <div style={{width:"100%", maxWidth:400}}>

          {/* Logo */}
          <div style={{textAlign:"center", marginBottom:32, animation:"logoFade .45s cubic-bezier(.22,.61,.36,1) both"}}>
            <div style={{
              width:56, height:56, borderRadius:16, background:C.tealD,
              display:"flex", alignItems:"center", justifyContent:"center",
              margin:"0 auto 16px",
            }}>
              <svg width="32" height="32" viewBox="0 0 50 50" fill="none">
                <path d="M8 42 C8 42 8 8 8 8 C8 4 12 4 12 4 C12 4 28 4 28 4 C42 4 42 18 34 22 C42 26 44 42 30 42 Z" fill={C.sidebarFg}/>
              </svg>
            </div>
            <div style={{fontSize:26, fontWeight:700, color:C.grey800, letterSpacing:".5px"}}>RBO</div>
            <div style={{fontSize:13, color:C.sidebarFg, marginTop:4}}>Rilop BackOffice</div>
          </div>

          {/* Card */}
          <div style={{
            background:C.white, borderRadius:16,
            padding:"28px 28px 24px", border:`1px solid ${C.grey200}`,
            boxShadow: C.isDark ? "none" : "0 8px 30px rgba(0,0,0,.06)",
            animation:"cardIn .55s .08s cubic-bezier(.22,.61,.36,1) both",
          }}>
            <h2 style={{fontSize:18, fontWeight:600, color:C.grey800, marginBottom:subtitle?8:22}}>{title}</h2>
            {subtitle && <p style={{fontSize:13.5, color:C.grey600, lineHeight:1.55, marginBottom:20}}>{subtitle}</p>}
            {children}
          </div>

          <div style={{textAlign:"center", marginTop:18}}>
            <SignOutLink/>
          </div>
        </div>
      </div>
    </>
  );
};

const SignOutLink = () => {
  const C = useTheme();
  return (
    <button onClick={()=>sb.auth.signOut()}
      style={{background:"none", border:"none", cursor:"pointer", color:C.grey600, fontSize:13,
              display:"inline-flex", alignItems:"center", gap:6, padding:"6px 10px", borderRadius:7,
              fontFamily:"'DM Sans',sans-serif"}}
      onMouseEnter={e=>e.currentTarget.style.background=C.grey100}
      onMouseLeave={e=>e.currentTarget.style.background="none"}>
      <Icon name="logout" size={14} color={C.grey600}/> Terminar sessão
    </button>
  );
};

const ErrorBox = ({ children }) => {
  const C = useTheme();
  return (
    <div role="alert" style={{marginTop:14, background:`${C.red}18`, border:`1px solid ${C.red}44`, borderRadius:8, padding:"10px 14px", fontSize:13, color:C.red, display:"flex", gap:8, alignItems:"flex-start", lineHeight:1.45}}>
      <span style={{flexShrink:0, marginTop:1}}><Icon name="alert" size={14} color={C.red}/></span>{children}
    </div>
  );
};

const PrimaryBtn = ({ onClick, disabled, loading, children, loadingLabel }) => {
  const C = useTheme();
  const [hover, setHover] = useState(false);
  return (
    <button
      onClick={onClick} disabled={disabled}
      onMouseEnter={()=>setHover(true)} onMouseLeave={()=>setHover(false)}
      style={{
        width:"100%", marginTop:18,
        background: disabled ? `${C.teal}88` : hover ? C.tealL : C.teal,
        color:"#ffffff", border:"none", borderRadius:9,
        padding:"11px", fontSize:15, fontWeight:600,
        cursor: disabled ? "not-allowed" : "pointer",
        transition:"background .2s, box-shadow .2s",
        fontFamily:"'DM Sans',sans-serif",
        display:"flex", alignItems:"center", justifyContent:"center", gap:8,
        boxShadow: !disabled && hover ? `0 4px 20px ${C.teal}40` : "none",
      }}>
      {loading ? (
        <>
          <span style={{width:14, height:14, border:"2px solid #ffffff44", borderTopColor:"#ffffff", borderRadius:"50%", animation:"spin .7s linear infinite", display:"inline-block", flexShrink:0}}/>
          {loadingLabel}
        </>
      ) : children}
    </button>
  );
};

// Campo do código: só dígitos, máx. 6, Enter submete.
const CodeInput = ({ value, onChange, onSubmit, disabled, inputRef }) => {
  const C = useTheme();
  return (
    <div>
      <label htmlFor="mfa-code" style={{fontSize:12, fontWeight:600, color:C.sidebarFg, textTransform:"uppercase", letterSpacing:".5px", display:"block", marginBottom:6}}>
        Código de 6 dígitos
      </label>
      <input
        id="mfa-code" ref={inputRef}
        type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code"
        maxLength={CODE_LEN} autoFocus disabled={disabled}
        value={value}
        onChange={e=>onChange(e.target.value.replace(/\D/g, '').slice(0, CODE_LEN))}
        onKeyDown={e=>{ if (e.key === 'Enter' && value.length === CODE_LEN && !disabled) onSubmit(); }}
        placeholder="000000"
        style={{
          width:"100%", background:C.grey50,
          border:`1.5px solid ${C.grey200}`, borderRadius:9,
          padding:"10px 14px", fontSize:22, color:C.grey800,
          letterSpacing:"8px", textAlign:"center",
          fontFamily:"'DM Mono','SFMono-Regular',Consolas,monospace",
          outline:"none", boxSizing:"border-box",
          transition:"border-color .2s, box-shadow .2s",
        }}
        onFocus={e=>{ e.target.style.borderColor=C.teal; e.target.style.boxShadow=`0 0 0 3px ${C.teal}22`; }}
        onBlur={e=>{  e.target.style.borderColor=C.grey200; e.target.style.boxShadow="none"; }}
      />
    </div>
  );
};

// Lógica comum de submissão de código.
const useCodeSubmit = (factorId, onFactorMissing) => {
  const [code,    setCode]    = useState("");
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState(null);
  const inputRef = useRef(null);

  const submit = async () => {
    if (!factorId || code.length !== CODE_LEN || loading) return;
    setLoading(true); setError(null);
    // challengeAndVerify cria um desafio novo a cada tentativa (evita desafios expirados).
    // Em caso de sucesso emite MFA_CHALLENGE_VERIFIED e o App avança sozinho.
    let error;
    try {
      ({ error } = await sb.auth.mfa.challengeAndVerify({ factorId, code }));
    } catch (e) {
      error = e;
    }
    if (error) {
      if (error.code === 'mfa_factor_not_found') { onFactorMissing?.(); return; }
      setError(error);
      setCode("");
      setLoading(false);
      setTimeout(()=>inputRef.current?.focus(), 0);
    }
  };

  const reset = () => { setCode(""); setError(null); setLoading(false); };

  return { code, setCode, loading, error, submit, reset, inputRef };
};

// ── Configuração obrigatória (sem fator registado) ────────────────────────────
export const MfaEnrollScreen = ({ email, onRecheck }) => {
  const C = useTheme();
  const [factor,    setFactor]    = useState(null);   // { id, qr, secret }
  const [enrollErr, setEnrollErr] = useState(null);
  const [attempt,   setAttempt]   = useState(0);
  const started   = useRef(-1);
  const recheckRef = useRef(onRecheck);
  recheckRef.current = onRecheck;

  useEffect(() => {
    // Um enroll por tentativa: evita fatores duplicados (ex.: efeitos a correr 2x em StrictMode).
    if (started.current === attempt) return;
    started.current = attempt;
    (async () => {
      setFactor(null); setEnrollErr(null);
      try {
        // Limpa fatores TOTP não verificados de tentativas anteriores abandonadas.
        const { data: list, error: listErr } = await sb.auth.mfa.listFactors();
        if (listErr) { setEnrollErr(listErr); return; }
        const all = list?.all || [];
        if (all.some(f => f.factor_type === 'totp' && f.status === 'verified')) { recheckRef.current(); return; }
        for (const f of all.filter(f => f.factor_type === 'totp' && f.status !== 'verified')) {
          await sb.auth.mfa.unenroll({ factorId: f.id });
        }
        const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', issuer: 'RBO', friendlyName: email });
        if (error) { setEnrollErr(error); return; }
        setFactor({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
      } catch (e) {
        setEnrollErr(e);
      }
    })();
  }, [attempt, email]);

  const restartRef = useRef(null);
  const { code, setCode, loading, error, submit, reset, inputRef } = useCodeSubmit(factor?.id, () => restartRef.current());
  const restart = () => { reset(); setAttempt(a => a + 1); };
  restartRef.current = restart;
  const needsRestart = error?.code === 'mfa_ip_address_mismatch';

  return (
    <AuthShell
      title="Configurar autenticação em dois passos"
      subtitle="O acesso ao RBO exige uma app de autenticação (Google Authenticator, Microsoft Authenticator, 1Password…). Lê o QR code com a app e introduz o código gerado.">
      {enrollErr ? (
        <>
          <ErrorBox>Não foi possível iniciar a configuração. {enrollErr.name === 'AuthRetryableFetchError' ? "Verifica a ligação." : ""}</ErrorBox>
          <PrimaryBtn onClick={restart}>Tentar novamente</PrimaryBtn>
        </>
      ) : !factor ? (
        <div style={{display:"flex", justifyContent:"center", padding:"40px 0"}}>
          <span style={{width:24, height:24, border:`2px solid ${C.teal}33`, borderTopColor:C.teal, borderRadius:"50%", animation:"spin .7s linear infinite", display:"inline-block"}}/>
        </div>
      ) : (
        <>
          <div style={{display:"flex", justifyContent:"center", marginBottom:16}}>
            {/* Fundo branco fixo para o QR ser legível também em modo escuro */}
            <div style={{background:"#ffffff", padding:10, borderRadius:12, border:`1px solid ${C.grey200}`}}>
              <img src={factor.qr} alt="QR code para a app de autenticação" width={180} height={180} style={{display:"block"}}/>
            </div>
          </div>

          <div style={{marginBottom:18}}>
            <div style={{fontSize:12, color:C.grey600, marginBottom:6}}>Não consegues ler o QR code? Introduz esta chave na app:</div>
            <div style={{display:"flex", alignItems:"center", gap:6, background:C.grey50, border:`1px solid ${C.grey200}`, borderRadius:8, padding:"8px 10px"}}>
              <code style={{flex:1, fontSize:13, color:C.grey800, wordBreak:"break-all", letterSpacing:"1px", fontFamily:"'DM Mono','SFMono-Regular',Consolas,monospace"}}>
                {factor.secret.match(/.{1,4}/g).join(' ')}
              </code>
              <CopyBtn value={factor.secret}/>
            </div>
          </div>

          <CodeInput value={code} onChange={setCode} onSubmit={submit} disabled={loading} inputRef={inputRef}/>
          {error && <ErrorBox>{mfaErrorMsg(error)}</ErrorBox>}
          {needsRestart
            ? <PrimaryBtn onClick={restart}>Recomeçar configuração</PrimaryBtn>
            : <PrimaryBtn onClick={submit} disabled={loading || code.length !== CODE_LEN} loading={loading} loadingLabel="A confirmar...">Confirmar e entrar</PrimaryBtn>}
        </>
      )}
    </AuthShell>
  );
};

// ── Verificação (fator registado, sessão só com password) ─────────────────────
export const MfaVerifyScreen = ({ factorId, onRecheck }) => {
  const { code, setCode, loading, error, submit, inputRef } = useCodeSubmit(factorId, onRecheck);
  return (
    <AuthShell
      title="Verificação em dois passos"
      subtitle="Introduz o código de 6 dígitos da tua app de autenticação.">
      <CodeInput value={code} onChange={setCode} onSubmit={submit} disabled={loading} inputRef={inputRef}/>
      {error && <ErrorBox>{mfaErrorMsg(error)}</ErrorBox>}
      <PrimaryBtn onClick={submit} disabled={loading || code.length !== CODE_LEN} loading={loading} loadingLabel="A verificar...">Verificar</PrimaryBtn>
    </AuthShell>
  );
};

// ── Falha ao obter o estado MFA (ex.: sem rede) ───────────────────────────────
export const MfaErrorScreen = ({ onRetry }) => (
  <AuthShell title="Não foi possível verificar a sessão">
    <ErrorBox>Ocorreu um erro ao verificar a autenticação em dois passos. Verifica a ligação e tenta de novo.</ErrorBox>
    <PrimaryBtn onClick={onRetry}>Tentar novamente</PrimaryBtn>
  </AuthShell>
);
