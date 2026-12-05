import type { Metadata } from 'next';
import AtriumPreview from './AtriumPreview';

export const metadata: Metadata = { title: '花瓣拱廳｜My Museo' };

export default function AtriumPage() {
  return <AtriumPreview />;
}
