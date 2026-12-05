import type { Metadata } from 'next';
import './tailwind.css';
import './style.css';
import './pages.css';
export const metadata: Metadata = {title:'My Museo｜光與形之間',description:'走進個人數位博物館，自由參觀畫作與雕塑。'};
export default function Layout({children}:{children:React.ReactNode}) {
  return <html lang="zh-Hant">
    <head>
      <link rel="preload" href="/fonts/Fancy-FreeFont1_V1_1.ttf" as="font" type="font/ttf" crossOrigin="anonymous"/></head>
    <body>{children}</body>
  </html>;
}
