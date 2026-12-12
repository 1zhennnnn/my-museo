import type { Metadata } from 'next';
import './tailwind.css';
import './style.css';
import './pages.css';
import {AccountProvider} from '@/museum/account';
import {currentAccount} from '@/server/session';
export const metadata: Metadata = {title:'My Museo',description:'走進個人數位博物館，自由參觀畫作與雕塑。'};
export default async function Layout({children}:{children:React.ReactNode}) {
  const account=await currentAccount();
  return <html lang="zh-Hant">
    <head>
      <link rel="preload" href="/fonts/Fancy-FreeFont1_V1_1.ttf" as="font" type="font/ttf" crossOrigin="anonymous"/></head>
    <body><AccountProvider account={account&&{name:account.name,email:account.email}}>{children}</AccountProvider></body>
  </html>;
}
