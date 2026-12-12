import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
// A database of its own, made before anything opens one.
process.env.MUSEO_DATA_DIR=mkdtempSync(join(tmpdir(),'museo-accounts-'));
const store=await import('./exhibition.ts');
const accounts=await import('./accounts.ts');
const {place,initialLayout}=await import('../museum/exhibition.ts');
const {collection}=await import('../museum/collection.ts');
const {referenceIds}=await import('../museum/galleryDesign.ts');
const room={id:'room-before',name:'舊展廳',floor:1 as const,template:referenceIds[0]};
import type {Work} from '../museum/collection.ts';
import type {Account} from './accounts.ts';

const picture=Buffer.from('not really a picture');
const work=(id:string):Work=>({id,title:'作品 '+id,kind:'flat',english:'',artist:'',date:'',medium:'',description:'',
  museum:'',exhibition:'',image:'/api/works/'+id,original:'/api/works/'+id+'?original=1',aspect:1});
const shipped=Object.keys(collection)[0];

// What was there before accounts: one upload, one edit to a shipped work, a curated layout.
store.storeWork('',work('before'),picture,picture,'image/jpeg');
store.updateWork('',shipped,{note:'舊的筆記'});
const old=store.readExhibition('first-gallery');
store.saveExhibition('first-gallery',old.revision,{...old.layout,rooms:[room]});

test('passwords are hashed, and only the right one checks out',async()=>{
  const hash=await accounts.hashPassword('correct horse');
  assert.ok(!hash.includes('correct horse'));
  assert.equal(await accounts.checkPassword('correct horse',hash),true);
  assert.equal(await accounts.checkPassword('correct hors',hash),false);
});

test('sign-up says what is wrong before anything is stored',()=>{
  assert.match(accounts.signupProblem('','a@b.co','12345678')!,/名字/);
  assert.match(accounts.signupProblem('阿明','not-an-email','12345678')!,/電子郵件/);
  assert.match(accounts.signupProblem('阿明','a@b.co','1234567')!,/至少 8/);
  assert.equal(accounts.signupProblem('阿明',' A@B.co ','12345678'),null);
});

let first:Account, second:Account;
test('the first account takes over the museum that was there, a later one starts fresh',async()=>{
  first=await accounts.createAccount('阿明','Ming@Example.com','password-one') as Account;
  second=await accounts.createAccount('小華','hua@example.com','password-two') as Account;
  assert.equal(first.email,'ming@example.com');
  const mine=store.readExhibition(first.id);
  assert.ok(mine.collection.before,'the old upload is theirs');
  assert.equal(mine.collection[shipped].note,'舊的筆記');
  assert.deepEqual(mine.layout.rooms.map(r=>r.id),['room-before'],'and the old layout');
  const theirs=store.readExhibition(second.id);
  assert.equal(theirs.collection.before,undefined);
  assert.equal(theirs.collection[shipped].note,collection[shipped].note);
  assert.deepEqual(theirs.layout.rooms,initialLayout.rooms);
});

test('an email is taken once, whatever its case',async()=>{
  assert.equal(await accounts.createAccount('別人','MING@example.com','password-three'),'taken');
});

test('one account cannot read, change or claim another account\'s works',()=>{
  store.storeWork(second.id,work('hers'),picture,picture,'image/png');
  assert.equal(store.readAsset(first.id,'hers',false),undefined);
  assert.ok(store.readAsset(second.id,'hers',false));
  assert.equal(store.updateWork(first.id,'hers',{title:'改掉'}),null);
  assert.equal(store.storeWork(first.id,work('hers'),picture,picture,'image/png'),null,'re-using an id is refused');
  assert.equal(store.readWork(second.id,'hers')?.title,'作品 hers');
  store.updateWork(second.id,shipped,{note:'她的筆記'});
  assert.equal(store.readWork(first.id,shipped)?.note,'舊的筆記');
});

test('saving one museum leaves the other alone',()=>{
  const a=store.readExhibition(first.id), b=store.readExhibition(second.id);
  const hung={...b.layout,rooms:[{...room,id:'room-hers'}],placements:[place('hers','room-hers-a')]};
  assert.ok(store.saveExhibition(second.id,b.revision,hung));
  assert.deepEqual(store.readExhibition(first.id).layout,a.layout);
  assert.equal(store.saveExhibition(second.id,b.revision,hung),null,'a stale revision is refused');
});

test('signing in needs the right password, and a session finds its account until it ends',async()=>{
  assert.equal(await accounts.signIn('ming@example.com','wrong'),null);
  assert.equal(await accounts.signIn('nobody@example.com','password-one'),null);
  const me=await accounts.signIn(' MING@example.com','password-one');
  assert.equal(me?.id,first.id);
  const {token}=accounts.startSession(first.id);
  assert.equal(accounts.accountForSession(token)?.id,first.id);
  assert.equal(accounts.accountForSession(token+'x'),null);
  assert.equal(accounts.accountForSession(token,Date.now()+31*864e5),null,'it expires');
  accounts.endSession(token);
  assert.equal(accounts.accountForSession(token),null);
});

test('too many wrong passwords and that address waits',()=>{
  const t=Date.now();
  for(let i=0;i<8;i++)accounts.noteFailure('slow@example.com',t);
  assert.equal(accounts.throttled('slow@example.com',t),true);
  assert.equal(accounts.throttled('slow@example.com',t+16*60*1000),false);
});

test('settings: a new name, a new email and a new password, each checked',async()=>{
  const me=await accounts.createAccount('設定','settings@example.com','password-old') as Account;
  accounts.renameAccount(me.id,'  改過的名字 ');
  assert.equal((await accounts.signIn('settings@example.com','password-old'))?.name,'改過的名字');
  assert.equal(await accounts.changeEmail(me.id,'new@example.com','wrong'),'wrong-password');
  assert.equal(await accounts.changeEmail(me.id,'hua@example.com','password-old'),'taken');
  assert.equal(await accounts.changeEmail(me.id,' New@Example.com','password-old'),'ok');
  assert.equal(await accounts.signIn('settings@example.com','password-old'),null);
  const here=accounts.startSession(me.id), there=accounts.startSession(me.id);
  assert.equal(accounts.sessionCount(me.id),2);
  assert.equal(await accounts.changePassword(me.id,'wrong','password-new',here.token),'wrong-password');
  assert.equal(await accounts.changePassword(me.id,'password-old','password-new',here.token),'ok');
  assert.equal(accounts.accountForSession(here.token)?.id,me.id,'this device stays signed in');
  assert.equal(accounts.accountForSession(there.token),null,'the other is signed out');
  assert.equal((await accounts.signIn('new@example.com','password-new'))?.id,me.id);
});

test('deleting an account takes its museum with it and nobody else\'s',async()=>{
  const me=await accounts.createAccount('要走','leaving@example.com','password-bye') as Account;
  store.storeWork(me.id,work('leaving'),picture,picture,'image/png');
  store.readExhibition(me.id);
  const {token}=accounts.startSession(me.id);
  assert.equal(await accounts.deleteAccount(me.id,'wrong'),'wrong-password');
  assert.equal(await accounts.deleteAccount(me.id,'password-bye'),'ok');
  assert.equal(accounts.accountForSession(token),null);
  assert.equal(store.readAsset(me.id,'leaving',false),undefined);
  assert.equal(await accounts.signIn('leaving@example.com','password-bye'),null);
  assert.ok(store.readAsset(second.id,'hers',false),'another museum is untouched');
});
