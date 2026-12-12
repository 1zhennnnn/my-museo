// The VIVERSE visitor edition's page shell: the same styles, no account and no
// server. Only used when MUSEO_VIVERSE=1 (see next.config.mjs).
import type { Metadata } from 'next';
import './tailwind.css';
import './style.css';
import './pages.css';
import {AccountProvider} from '@/museum/account';
export const metadata: Metadata = {title:'My Museo',description:'走進個人數位博物館，自由參觀畫作與雕塑。'};
export default function Layout({children}:{children:React.ReactNode}) {
  return <html lang="zh-Hant">
    <body><AccountProvider account={null}>{children}</AccountProvider></body>
  </html>;
}
