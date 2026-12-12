'use client';
// The account's own page. Built from Quill's `settings` block — one card per
// concern, the primary save at the bottom right of each — with the closing
// card in the destructive tint and an `alert-dialog` before anything is lost.
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import SiteHeader from './SiteHeader';
import {Button} from '@/components/ui/button';
import {Card,CardContent,CardDescription,CardFooter,CardHeader,CardTitle} from '@/components/ui/card';
import {Field,FieldDescription,FieldGroup,FieldLabel} from '@/components/ui/field';
import {Input} from '@/components/ui/input';
import {Alert,AlertDescription} from '@/components/ui/alert';
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle,AlertDialogTrigger} from '@/components/ui/alert-dialog';
import {Breadcrumb,BreadcrumbItem,BreadcrumbLink,BreadcrumbList,BreadcrumbPage,BreadcrumbSeparator} from '@/components/ui/breadcrumb';
import {Icon} from '@/components/ui/icon';

type Outcome={ok:boolean;text:string}|null;
/** One form's round trip: its JSON to `url`, and what to say afterwards. */
function useSend(){
  const [busy,setBusy]=useState(false);
  const [outcome,setOutcome]=useState<Outcome>(null);
  async function send(url:string,method:string,body:object,done:string){
    setBusy(true);setOutcome(null);
    try{
      const response=await fetch(url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      const data=await response.json().catch(()=>({}));
      const ok=response.ok;
      setOutcome({ok,text:ok?done:(data.error||'無法連線，請再試一次。')});
      return ok?data:null;
    }catch{setOutcome({ok:false,text:'無法連線，請再試一次。'});return null;}
    finally{setBusy(false);}
  }
  return {busy,outcome,send,say:setOutcome};
}
function Said({outcome}:{outcome:Outcome}){
  if(!outcome)return null;
  return outcome.ok
    ?<p role="status" className="m-0 flex items-center gap-1.5 text-sm text-success"><Icon name="check_circle"/>{outcome.text}</p>
    :<Alert variant="destructive"><Icon name="error"/><AlertDescription>{outcome.text}</AlertDescription></Alert>;
}
const values=(e:React.FormEvent<HTMLFormElement>)=>Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>;

export default function AccountSettings({name,email,since,devices,works,rooms}:{
  name:string;email:string;since:number;devices:number;works:number;rooms:number;
}){
  const router=useRouter();
  const profile=useSend(), address=useSend(), secret=useSend(), others=useSend(), leave=useSend();
  const [shownEmail,setShownEmail]=useState(email);
  const [otherDevices,setOtherDevices]=useState(Math.max(0,devices-1));
  const [deleting,setDeleting]=useState(false);
  const [confirm,setConfirm]=useState('');

  return <div className="quill museo-page min-h-screen text-foreground">
    <SiteHeader current="account"/>
    <main className="mx-auto flex w-full max-w-measure flex-col gap-6 px-6 py-8">
      <div className="flex flex-col gap-3">
        <Breadcrumb><BreadcrumbList>
          <BreadcrumbItem><BreadcrumbLink href="/">My Museo</BreadcrumbLink></BreadcrumbItem>
          <BreadcrumbSeparator/>
          <BreadcrumbItem><BreadcrumbPage>帳號設定</BreadcrumbPage></BreadcrumbItem>
        </BreadcrumbList></Breadcrumb>
        <h1 className="fraunces-text m-0 font-heading text-3xl">帳號設定</h1>
        <p className="m-0 text-sm text-muted-foreground">
          {since?`${new Date(since).toLocaleDateString('zh-TW',{year:'numeric',month:'long',day:'numeric'})}建立 · `:''}
          收藏了 {works} 件自己上傳的作品，布置了 {rooms} 間展廳。</p>
      </div>

      <Card>
        <form className="contents" onSubmit={async e=>{e.preventDefault();
          if(await profile.send('/api/account','PATCH',values(e),'名字已更新。'))router.refresh();}}>
          <CardHeader>
            <CardTitle className="font-heading text-xl">個人資料</CardTitle>
            <CardDescription>名字會顯示在網站上方和選單裡。</CardDescription>
          </CardHeader>
          <CardContent><FieldGroup>
            <Field>
              <FieldLabel htmlFor="settings-name">名字</FieldLabel>
              <Input id="settings-name" name="name" defaultValue={name} required maxLength={40} autoComplete="name"/>
            </Field>
            <Said outcome={profile.outcome}/>
          </FieldGroup></CardContent>
          <CardFooter className="justify-end"><Button type="submit" disabled={profile.busy}>儲存名字</Button></CardFooter>
        </form>
      </Card>

      <Card>
        <form className="contents" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;
          const data=await address.send('/api/account/email','PUT',values(e),'電子郵件已更新，下次請用新的地址登入。');
          if(data){setShownEmail(data.email);form.reset();router.refresh();}}}>
          <CardHeader>
            <CardTitle className="font-heading text-xl">電子郵件</CardTitle>
            <CardDescription>目前用 <span className="font-medium text-foreground">{shownEmail}</span> 登入。</CardDescription>
          </CardHeader>
          <CardContent><FieldGroup>
            <Field>
              <FieldLabel htmlFor="settings-email">新的電子郵件</FieldLabel>
              <Input id="settings-email" name="email" type="email" required maxLength={254} autoComplete="email"/>
            </Field>
            <Field>
              <FieldLabel htmlFor="settings-email-password">目前的密碼</FieldLabel>
              <Input id="settings-email-password" name="password" type="password" required autoComplete="current-password"/>
              <FieldDescription>換登入地址前，先確認是你本人。</FieldDescription>
            </Field>
            <Said outcome={address.outcome}/>
          </FieldGroup></CardContent>
          <CardFooter className="justify-end"><Button type="submit" disabled={address.busy}>更換電子郵件</Button></CardFooter>
        </form>
      </Card>

      <Card>
        <form className="contents" onSubmit={async e=>{e.preventDefault();const form=e.currentTarget;const v=values(e);
          if(v.next!==v.again){secret.say({ok:false,text:'兩次輸入的新密碼不一樣。'});return;}
          if(await secret.send('/api/account/password','PUT',{current:v.current,next:v.next},'密碼已更新，其他裝置都已登出。')){form.reset();setOtherDevices(0);}}}>
          <CardHeader>
            <CardTitle className="font-heading text-xl">密碼</CardTitle>
            <CardDescription>換密碼後，除了這台裝置，其他地方都要重新登入。</CardDescription>
          </CardHeader>
          <CardContent><FieldGroup>
            <Field>
              <FieldLabel htmlFor="settings-current">目前的密碼</FieldLabel>
              <Input id="settings-current" name="current" type="password" required autoComplete="current-password"/>
            </Field>
            <Field>
              <FieldLabel htmlFor="settings-next">新密碼</FieldLabel>
              <Input id="settings-next" name="next" type="password" required minLength={8} maxLength={200} autoComplete="new-password"/>
              <FieldDescription>至少 8 個字元。</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="settings-again">再輸入一次新密碼</FieldLabel>
              <Input id="settings-again" name="again" type="password" required minLength={8} maxLength={200} autoComplete="new-password"/>
            </Field>
            <Said outcome={secret.outcome}/>
          </FieldGroup></CardContent>
          <CardFooter className="justify-end"><Button type="submit" disabled={secret.busy}>更換密碼</Button></CardFooter>
        </form>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="font-heading text-xl">登入中的裝置</CardTitle>
          <CardDescription>{otherDevices?`除了這台，還有 ${otherDevices} 個裝置或瀏覽器登入著。`:'只有這台裝置登入著。'}
            如果在別人的電腦登入過，可以從這裡讓它們登出。</CardDescription>
        </CardHeader>
        {others.outcome&&<CardContent><Said outcome={others.outcome}/></CardContent>}
        <CardFooter className="justify-end">
          <Button variant="outline" disabled={others.busy||!otherDevices} onClick={async()=>{
            if(await others.send('/api/account/sessions','DELETE',{},'其他裝置都已登出。'))setOtherDevices(0);}}>
            <Icon name="logout"/>登出其他裝置</Button>
        </CardFooter>
      </Card>

      <Card className="ring-destructive/20">
        <CardHeader>
          <CardTitle className="font-heading text-xl text-destructive">刪除帳號</CardTitle>
          <CardDescription>帳號和整座博物館會一起刪除：你上傳的作品與照片、寫的筆記、所有展廳和導覽。刪除後無法復原。</CardDescription>
        </CardHeader>
        <CardFooter className="justify-end">
          <AlertDialog open={deleting} onOpenChange={open=>{setDeleting(open);if(!open)setConfirm('');}}>
            <AlertDialogTrigger render={<Button variant="destructive"/>}><Icon name="delete"/>刪除帳號</AlertDialogTrigger>
            <AlertDialogContent>
              <form className="contents" onSubmit={async e=>{e.preventDefault();
                if(await leave.send('/api/account','DELETE',{password:confirm},'帳號已刪除。'))location.assign('/signup');}}>
                <AlertDialogHeader>
                  <AlertDialogTitle>刪除帳號和整座博物館？</AlertDialogTitle>
                  <AlertDialogDescription>
                    {works?`你上傳的 ${works} 件作品和照片`:'你的收藏筆記'}、{rooms} 間展廳和導覽都會永久刪除，沒有辦法救回來。輸入密碼確認。
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <Field>
                  <FieldLabel htmlFor="settings-delete-password">密碼</FieldLabel>
                  <Input id="settings-delete-password" type="password" value={confirm} onChange={e=>setConfirm(e.target.value)}
                    required autoComplete="current-password"/>
                </Field>
                <Said outcome={leave.outcome}/>
                <AlertDialogFooter>
                  <AlertDialogCancel type="button">保留帳號</AlertDialogCancel>
                  <AlertDialogAction type="submit" variant="destructive" disabled={!confirm||leave.busy}>永久刪除</AlertDialogAction>
                </AlertDialogFooter>
              </form>
            </AlertDialogContent>
          </AlertDialog>
        </CardFooter>
      </Card>
    </main>
  </div>;
}
