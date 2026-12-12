// A museum's own open picture of a work, for a visitor who would rather hang
// it than their photo (theirs is kept as the work's original either way).
// Only two sources, both free to reuse: the Met's open access, which is CC0,
// and Wikimedia Commons, whose files all carry a free licence or none at all.
// The credit line is worked out here from the source itself, never taken from
// the browser.

const headers = {'User-Agent': 'artwork-record-checker/1.0 (non-commercial study project)'};
const MET = /^https:\/\/images\.metmuseum\.org\/CRDImages\/[\w/.%-]+$/i;
const COMMONS = /^https:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\/([^?#]+)(\?width=\d+)?$/;
const MOST = 40 * 1024 * 1024;

/** Whether `url` is one of the open pictures this module will fetch. */
export function isOfficial(url: string): boolean {
  return MET.test(url) || COMMONS.test(url);
}

const plain = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();

/** "維基共享資源（拍攝者，授權）", from the file's own page. */
async function commonsCredit(file: string): Promise<string> {
  const api = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=extmetadata&titles='
    + encodeURIComponent('File:' + decodeURIComponent(file));
  try {
    const data = await (await fetch(api, {headers, signal: AbortSignal.timeout(15000)})).json();
    const page = Object.values(data?.query?.pages ?? {})[0] as {imageinfo?: {extmetadata?: Record<string, {value?: string}>}[]} | undefined;
    const meta = page?.imageinfo?.[0]?.extmetadata ?? {};
    const who = plain(meta.Artist?.value ?? '').slice(0, 80);
    const licence = plain(meta.LicenseShortName?.value ?? '');
    const parts = [who, licence].filter(Boolean).join('，');
    return '圖片來源：維基共享資源' + (parts ? `（${parts}）` : '');
  } catch {
    return '圖片來源：維基共享資源';
  }
}

/** The picture's bytes and the line that must go with it, or null when it cannot be had. */
export async function officialImage(url: string): Promise<{bytes: Buffer; credit: string} | null> {
  const commons = COMMONS.exec(url);
  if (!commons && !MET.test(url)) return null;
  try {
    const response = await fetch(url, {headers, redirect: 'follow', signal: AbortSignal.timeout(30000)});
    if (!response.ok || !/^image\/(jpeg|png|webp)/.test(response.headers.get('content-type') ?? '')) return null;
    if (Number(response.headers.get('content-length')) > MOST) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MOST || bytes.length < 2000) return null;
    const credit = commons ? await commonsCredit(commons[1]) : '圖片來源：大都會藝術博物館開放資料（CC0）';
    return {bytes, credit};
  } catch {
    return null;
  }
}
