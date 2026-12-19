// Platform boundary shared by the PWA and Android WebView. Never infer or silently
// change a group server from an invite; the user explicitly configures it.
export const androidBridge=()=>typeof globalThis.TTPTTMAndroid==='object'?globalThis.TTPTTMAndroid:null;
export function normalizeServer(value){
  const text=String(value||'').trim();if(!text)return '';
  let u;try{u=new URL(text);}catch{throw Error('Enter a complete HTTPS server URL.');}
  if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/'||u.hostname==='appassets.androidplatform.net')throw Error('Use an HTTPS server origin only, such as https://expenses.example.com.');
  return u.origin;
}
export function apiURL(path,origin='',native=false){
  if(!/^(health|groups(?:\/[a-f0-9]{64})?)$/.test(path))throw Error('Invalid sharing API path.');
  if(!native)return `./api/${path}`;
  const server=normalizeServer(origin);if(!server)throw Error('Set your HTTPS sharing server under Settings first. Local expenses still work offline.');
  return `${server}/api/${path}`;
}
export function inviteToken(raw,expectedOrigin,native=false){
  const text=String(raw||'').trim();if(/^[a-f0-9]{64}$/.test(text))return text;
  let url;try{url=new URL(text);}catch{throw Error('Invalid invite link or access code.');}
  const token=url.hash.match(/^#join=([a-f0-9]{64})$/)?.[1];if(!token||url.username||url.password)throw Error('Invalid invite link or access code.');
  if(native){const server=normalizeServer(expectedOrigin);if(!server)throw Error('Set the invite’s HTTPS server under Settings first.');if(url.origin!==server)throw Error('This invite is from a different server. Check the server in Settings before joining.');}
  else if(url.origin!==expectedOrigin)throw Error('This invite belongs to a different TTPTTM server. Open the original invite link.');
  return token;
}
