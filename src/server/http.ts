import {AiError} from './ai';

/** Writes only from this site's own pages: a cross-site form cannot post here. */
export function foreign(request:Request){
  const origin=request.headers.get('origin');
  return Boolean(origin&&URL.parse(origin)?.host!==request.headers.get('host'));
}
/** An AI failure as the pages expect it: a code to branch on, a sentence to show. */
export function failed(error:unknown){
  const e=error instanceof AiError?error:new AiError('failed','AI 處理失敗，請再試一次。');
  return Response.json({ok:false,code:e.code,error:e.message},{status:e.status});
}
