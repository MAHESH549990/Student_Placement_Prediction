// In production, set VITE_API_BASE_URL to the deployed API URL, for example:
// https://your-backend.onrender.com/api
// During local development, Vite's proxy handles the relative /api path.
const API = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
export function token(){return localStorage.getItem('placement_token')||''}
export function saveSession(data){localStorage.setItem('placement_token',data.token);localStorage.setItem('placement_user',JSON.stringify(data.user))}
export function clearSession(){localStorage.removeItem('placement_token');localStorage.removeItem('placement_user')}
export async function api(path,options={}){const headers={...(options.body instanceof FormData?{}:{'Content-Type':'application/json'}),...(token()?{Authorization:`Bearer ${token()}`}:{}) ,...options.headers};const res=await fetch(`${API}${path}`,{...options,headers});const data=await res.json().catch(()=>({}));if(!res.ok){if(res.status===401&&token())clearSession();throw Error(data.error||'Request failed.')}return data}
export async function download(path,filename){const res=await fetch(`${API}${path}`,{headers:{Authorization:`Bearer ${token()}`}});if(!res.ok)throw Error('Report download failed.');const url=URL.createObjectURL(await res.blob());const a=document.createElement('a');a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url)}
