// Paid AI — Gemini recognition and exhibition proposals, Tripo models — is
// the owner's own budget. On a public deployment MUSEO_PAID_AI_EMAILS lists
// the accounts allowed to spend it (comma-separated); every other account
// keeps what is free: the local picture match, the Wikidata check and the
// free models' introductions and answers. Unset, every account may, which is
// how the site runs on the owner's own machine.
const normalEmail=(email:string)=>email.trim().toLowerCase();

export function paidAllowed(account:{email:string}):boolean{
  const list=(process.env.MUSEO_PAID_AI_EMAILS||'').split(',').map(normalEmail).filter(Boolean);
  return !list.length||list.includes(normalEmail(account.email));
}

export const PAID_ONLY='這項功能會用到付費 AI，目前只開放給館主帳號。';
