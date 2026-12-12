'use client';
// Sign in and sign up, one card. Built from Quill's `login` and `signup`
// blocks: a card with title and description, labelled fields, the ink primary
// action full width in the footer, and the way to the other form beneath it.
// The blocks' remember-me and forgot-password are left out: a session always
// lasts 30 days, and there is no mail service here to send a reset link.
import {useState} from 'react';
import Logo from './Logo';
import {Button} from '@/components/ui/button';
import {Card,CardContent,CardDescription,CardFooter,CardHeader,CardTitle} from '@/components/ui/card';
import {Field,FieldDescription,FieldGroup,FieldLabel} from '@/components/ui/field';
import {Input} from '@/components/ui/input';
import {Alert,AlertDescription} from '@/components/ui/alert';
import {Icon} from '@/components/ui/icon';

export default function AccountForm({mode,next}:{mode:'login'|'signup';next:string}){
  const signup=mode==='signup';
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const other=(signup?'/login':'/signup')+(next!=='/'?'?next='+encodeURIComponent(next):'');

  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    setBusy(true);setError('');
    try{
      const response=await fetch(signup?'/api/auth/signup':'/api/auth/login',{method:'POST',
        headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(form))});
      const data=await response.json().catch(()=>({}));
      if(!response.ok){setError(data.error||'無法連線，請再試一次。');return;}
      location.assign(next);
    }catch{setError('無法連線，請再試一次。');}
    finally{setBusy(false);}
  }

  return <div className="quill museo-page grid min-h-screen place-items-center px-6 py-12 text-foreground">
    <div className="flex w-full max-w-card flex-col items-center gap-6">
      <a href="/" className="flex items-center gap-2.5 font-brand text-3xl leading-none text-foreground no-underline">
        <Logo style={{width:'.83em',height:'.83em',transform:'translateY(-.11em)'}}/><span>My Museo</span>
      </a>
      <Card className="w-full">
        <form onSubmit={submit} className="contents">
          <CardHeader>
            <CardTitle className="font-heading text-xl">{signup?'建立你的博物館':'登入'}</CardTitle>
            <CardDescription>{signup?'每個帳號都有一座自己的博物館：收藏、展廳和布展都只屬於你。':'歡迎回來，輸入帳號就能回到你的博物館。'}</CardDescription>
          </CardHeader>
          <CardContent>
            <FieldGroup>
              {error&&<Alert variant="destructive"><Icon name="error"/><AlertDescription>{error}</AlertDescription></Alert>}
              {signup&&<Field>
                <FieldLabel htmlFor="account-name">名字</FieldLabel>
                <Input id="account-name" name="name" required maxLength={40} autoComplete="name"/>
                <FieldDescription>會顯示在網站上方，例如「某某的博物館」。</FieldDescription>
              </Field>}
              <Field>
                <FieldLabel htmlFor="account-email">電子郵件</FieldLabel>
                <Input id="account-email" name="email" type="email" required maxLength={254} autoComplete="email" placeholder="you@example.com"/>
              </Field>
              <Field>
                <FieldLabel htmlFor="account-password">密碼</FieldLabel>
                <Input id="account-password" name="password" type="password" required minLength={signup?8:undefined} maxLength={200}
                  autoComplete={signup?'new-password':'current-password'}/>
                {signup&&<FieldDescription>至少 8 個字元。</FieldDescription>}
              </Field>
            </FieldGroup>
          </CardContent>
          <CardFooter className="flex-col gap-3">
            <Button type="submit" className="w-full" disabled={busy}>{busy?(signup?'建立中…':'登入中…'):(signup?'建立帳號':'登入')}</Button>
            <p className="m-0 text-center text-sm text-muted-foreground">
              {signup?'已經有帳號了？':'還沒有帳號？'}{' '}
              <a href={other} className="text-link underline underline-offset-4">{signup?'登入':'建立一座博物館'}</a>
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  </div>;
}
