import {aiConfigured,aiModel} from '@/server/ai';
export const dynamic='force-dynamic';
/** Whether the AI can be used at all, asked once by each page that offers it. */
export function GET(){
  return Response.json({configured:aiConfigured(),model:aiModel()},{headers:{'Cache-Control':'no-store'}});
}
