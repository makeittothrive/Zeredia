import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { T, s } from '../utils/theme.js';
import { FL } from '../components/UI.jsx';
import Logo from '../components/Logo.jsx';
import * as api from '../api/index.js';

export default function Login({ onLogin }) {
  const [un, setUn] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [ld, setLd] = useState(false);

  const go = async () => {
    if (!un || !pw) return;
    setLd(true); setErr('');
    try {
      const data = await api.login(un, pw);
      localStorage.setItem('zeredia_token', data.access);
      localStorage.setItem('zeredia_refresh', data.refresh);
      localStorage.setItem('zeredia_user', JSON.stringify(data.user));
      onLogin(data.user);
    } catch (e) {
      setErr(e.response?.data?.message || 'Invalid username or password.');
    } finally {
      setLd(false);
    }
  };

  return (
    <div style={{minHeight:"100vh",background:T.sbg,display:"flex",alignItems:"center",justifyContent:"center"}}>
      <div style={{width:"100%",maxWidth:420,padding:20}}>
        <div style={{textAlign:"center",marginBottom:36}}>
          <div style={{display:"flex",justifyContent:"center",marginBottom:14}}>
            <Logo w={160} variant="vertical" theme="dark" />
          </div>
          <div style={{fontSize:13,color:T.muted}}>Property Management System &middot; UAE</div>
        </div>

        <div style={{background:T.cbg,border:`1px solid ${T.bdr}`,borderRadius:16,padding:32}}>
          <div style={{fontSize:13,fontWeight:600,color:T.dim,marginBottom:22,textAlign:"center",letterSpacing:"0.1em"}}>SIGN IN</div>

          <FL label="Username">
            <input style={s.inp} value={un} onChange={e=>setUn(e.target.value)}
              placeholder="Enter username" onKeyDown={e=>e.key==="Enter"&&go()}/>
          </FL>

          <FL label="Password">
            <div style={{position:"relative"}}>
              <input style={{...s.inp,paddingRight:40}} type={show?"text":"password"}
                value={pw} onChange={e=>setPw(e.target.value)}
                placeholder="Enter password" onKeyDown={e=>e.key==="Enter"&&go()}/>
              <button onClick={()=>setShow(x=>!x)} style={{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",color:T.muted}}>
                {show ? <EyeOff size={15}/> : <Eye size={15}/>}
              </button>
            </div>
          </FL>

          {err && (
            <div style={{background:`${T.r}18`,border:`1px solid ${T.r}44`,borderRadius:8,padding:"8px 12px",marginBottom:14,fontSize:12,color:T.r}}>
              {err}
            </div>
          )}

          <button onClick={go} disabled={ld||!un||!pw} style={{
            ...s.btn,width:"100%",
            background:un&&pw?T.gold:"rgba(25,103,253,0.3)",
            color:un&&pw?"#2D1205":T.muted,
            padding:"12px",fontSize:14,letterSpacing:"0.08em"
          }}>
            {ld ? "Signing in…" : "SIGN IN"}
          </button>
        </div>
      </div>
    </div>
  );
}
