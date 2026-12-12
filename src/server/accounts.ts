// Accounts: each one owns one museum. Email and password, kept on this
// machine — no outside sign-in service and no keys to manage. Passwords are
// stored only as scrypt hashes; sessions only as SHA-256 hashes of their
// tokens.
import {createHash,randomBytes,randomUUID,scrypt,timingSafeEqual} from 'node:crypto';
import {claimUnowned,database} from './exhibition.ts';

export type Account={id:string;email:string;name:string};

export const nameMax=40, passwordMin=8, passwordMax=200, emailMax=254;
const emailPattern=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const normalEmail=(email:string)=>email.trim().toLowerCase();

/** What is wrong with a sign-up, in words for the form, or null. */
export function signupProblem(name:string,email:string,password:string):string|null{
  if(!name.trim())return '請填寫名字。';
  if(name.trim().length>nameMax)return `名字最多 ${nameMax} 個字。`;
  const e=normalEmail(email);
  if(!emailPattern.test(e)||e.length>emailMax)return '請填寫有效的電子郵件。';
  if(password.length<passwordMin)return `密碼至少 ${passwordMin} 個字元。`;
  if(password.length>passwordMax)return `密碼最多 ${passwordMax} 個字元。`;
  return null;
}

const cost={N:16384,r:8,p:1,maxmem:64*1024*1024};
function derive(password:string,salt:Buffer,o=cost):Promise<Buffer>{
  return new Promise((done,fail)=>scrypt(password.normalize('NFKC'),salt,64,o,(e,key)=>e?fail(e):done(key)));
}
export async function hashPassword(password:string){
  const salt=randomBytes(16);
  const key=await derive(password,salt);
  return ['scrypt',cost.N,cost.r,cost.p,salt.toString('base64'),key.toString('base64')].join('$');
}
export async function checkPassword(password:string,stored:string){
  const [scheme,N,r,p,salt,key]=stored.split('$');
  if(scheme!=='scrypt'||!salt||!key)return false;
  const expected=Buffer.from(key,'base64');
  const actual=await derive(password,Buffer.from(salt,'base64'),{N:Number(N),r:Number(r),p:Number(p),maxmem:cost.maxmem});
  return actual.length===expected.length&&timingSafeEqual(actual,expected);
}
// Checked against when the email is unknown, so a wrong address takes as long
// as a wrong password and does not say which accounts exist.
let decoy:Promise<string>|undefined;

/**
 * A new account, or 'taken' when the email already has one. The very first
 * account also takes over whatever the museum held before accounts existed.
 */
export async function createAccount(name:string,email:string,password:string):Promise<Account|'taken'>{
  const account={id:randomUUID(),email:normalEmail(email),name:name.trim()};
  const hash=await hashPassword(password);
  const db=database();
  db.exec('BEGIN IMMEDIATE');
  try{
    if(db.prepare('SELECT 1 FROM users WHERE email=?').get(account.email)){db.exec('ROLLBACK');return 'taken';}
    const first=!db.prepare('SELECT 1 FROM users LIMIT 1').get();
    db.prepare('INSERT INTO users (id,email,name,password,created) VALUES (?,?,?,?,?)')
      .run(account.id,account.email,account.name,hash,Date.now());
    if(first)claimUnowned(account.id);
    db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error;}
  return account;
}

export async function signIn(email:string,password:string):Promise<Account|null>{
  const row=database().prepare('SELECT id,email,name,password FROM users WHERE email=?').get(normalEmail(email));
  if(!row){
    await checkPassword(password,await (decoy??=hashPassword(randomUUID())));
    return null;
  }
  if(!await checkPassword(password,String(row.password)))return null;
  return {id:String(row.id),email:String(row.email),name:String(row.name)};
}

// Too many wrong passwords for one address in a while, and it waits.
const failures=new Map<string,{count:number;since:number}>();
const window=15*60*1000, allowed=8;
export function throttled(email:string,now=Date.now()){
  const f=failures.get(normalEmail(email));
  return !!f&&now-f.since<window&&f.count>=allowed;
}
export function noteFailure(email:string,now=Date.now()){
  const key=normalEmail(email), f=failures.get(key);
  failures.set(key,f&&now-f.since<window?{count:f.count+1,since:f.since}:{count:1,since:now});
}
export const clearFailures=(email:string)=>failures.delete(normalEmail(email));

export const sessionCookie='museo_session';
export const sessionDays=30;
const digest=(token:string)=>createHash('sha256').update(token).digest('hex');

export function startSession(userId:string,now=Date.now()){
  const token=randomBytes(32).toString('base64url');
  const expires=now+sessionDays*864e5;
  const db=database();
  db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);
  db.prepare('INSERT INTO sessions (token,user_id,expires) VALUES (?,?,?)').run(digest(token),userId,expires);
  return {token,expires:new Date(expires)};
}
export function accountForSession(token:string|undefined,now=Date.now()):Account|null{
  if(!token)return null;
  const row=database().prepare(`SELECT u.id,u.email,u.name FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token=? AND s.expires>?`).get(digest(token),now);
  return row?{id:String(row.id),email:String(row.email),name:String(row.name)}:null;
}
export function endSession(token:string|undefined){
  if(token)database().prepare('DELETE FROM sessions WHERE token=?').run(digest(token));
}

// ------------------------------------------------------------ account settings

export function renameAccount(id:string,name:string){
  database().prepare('UPDATE users SET name=? WHERE id=?').run(name.trim(),id);
}
async function passwordMatches(id:string,password:string){
  const row=database().prepare('SELECT password FROM users WHERE id=?').get(id);
  return !!row&&await checkPassword(password,String(row.password));
}
/** A new sign-in address, confirmed with the current password. */
export async function changeEmail(id:string,email:string,password:string):Promise<'ok'|'wrong-password'|'taken'>{
  if(!await passwordMatches(id,password))return 'wrong-password';
  const e=normalEmail(email), db=database();
  const owner=db.prepare('SELECT id FROM users WHERE email=?').get(e);
  if(owner&&String(owner.id)!==id)return 'taken';
  db.prepare('UPDATE users SET email=? WHERE id=?').run(e,id);
  return 'ok';
}
/**
 * A new password. Every other session ends with the old one, so a device that
 * knew it is signed out; the one making the change stays signed in.
 */
export async function changePassword(id:string,current:string,next:string,keepToken?:string):Promise<'ok'|'wrong-password'>{
  if(!await passwordMatches(id,current))return 'wrong-password';
  database().prepare('UPDATE users SET password=? WHERE id=?').run(await hashPassword(next),id);
  endOtherSessions(id,keepToken);
  return 'ok';
}
export function endOtherSessions(id:string,keepToken?:string){
  return Number(database().prepare('DELETE FROM sessions WHERE user_id=? AND token<>?')
    .run(id,keepToken?digest(keepToken):'').changes);
}
export function sessionCount(id:string,now=Date.now()){
  return Number(database().prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id=? AND expires>?').get(id,now)!.n);
}
export function accountSince(id:string){
  return Number(database().prepare('SELECT created FROM users WHERE id=?').get(id)?.created??0);
}
/** The account and its whole museum, gone. Confirmed with the password. */
export async function deleteAccount(id:string,password:string):Promise<'ok'|'wrong-password'>{
  if(!await passwordMatches(id,password))return 'wrong-password';
  const db=database();
  db.exec('BEGIN IMMEDIATE');
  try{
    db.prepare('DELETE FROM music WHERE owner=?').run(id);
    db.prepare('DELETE FROM journal_pages WHERE owner=?').run(id);
    db.prepare('DELETE FROM exhibit_media WHERE owner=?').run(id);
    db.prepare('DELETE FROM works WHERE owner=?').run(id);
    db.prepare('DELETE FROM work_overrides WHERE owner=?').run(id);
    db.prepare('DELETE FROM exhibitions WHERE id=?').run(id);
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
    db.prepare('DELETE FROM users WHERE id=?').run(id);
    db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error;}
  return 'ok';
}
