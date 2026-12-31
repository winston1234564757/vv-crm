import {z} from 'zod';
import {lifeOwner} from '@/lib/life/api/owner';
import {ok,fail,errorResponse} from '@/lib/life/api/response';

const id=z.string().uuid();
const file=z.object({
  id,mime:z.enum(['image/jpeg','image/png','image/webp','audio/webm','audio/mp4','application/pdf']),
  payload:z.string().min(4).max(2097152).regex(/^[a-zA-Z0-9+/]+={0,2}$/),
}).strict();
function matches(mime:string,payload:string){
  const bytes=Buffer.from(payload,'base64');
  if(bytes.toString('base64')!==payload)return false;
  const header=bytes.subarray(0,12);
  switch(mime){
    case 'image/png':return header.toString('hex').startsWith('89504e470d0a1a0a');
    case 'image/jpeg':return header.toString('hex').startsWith('ffd8ff');
    case 'image/webp':return header.toString('ascii',0,4)==='RIFF'&&header.toString('ascii',8,12)==='WEBP';
    case 'audio/mp4':return header.toString('ascii',4,8)==='ftyp';
    case 'audio/webm':return header.toString('hex').startsWith('1a45dfa3');
    case 'application/pdf':return header.toString('ascii',0,5)==='%PDF-';
    default:return false;
  }
}
async function handle(request:Request){
  try{
    const {user,supabase}=await lifeOwner(request);
    const params=new URL(request.url).searchParams;
    const entry=id.parse(params.get('entry'));
    const table=()=>supabase.from('life_journal_media');
    if(request.method==='POST'){
      if(!request.headers.get('content-type')?.startsWith('application/json'))return fail('TYPE','Потрібен JSON.',415);
      if(Number(request.headers.get('content-length'))>2100000)return fail('SIZE','Файл завеликий.',413);
      const input=file.parse(await request.json().catch(()=>null));
      if(!matches(input.mime,input.payload))return fail('INVALID_FILE','Невідомий формат файлу.',400);
      const {error}=await table().insert({...input,user_id:user.id,entry_id:entry});
      if(error&&error.code!=='23505')throw error;
      if(error){
        const existing=await table().select('id').eq('user_id',user.id).eq('entry_id',entry).maybeSingle();
        if(existing.error||existing.data?.id!==input.id)return fail('CONFLICT','Цей запис уже має вкладення. Онови його.',409);
      }
      return ok({file:input});
    }
    if(request.method==='DELETE'){
      const {error}=await table().delete().eq('user_id',user.id).eq('entry_id',entry).eq('id',id.parse(params.get('id')));
      if(error)throw error;
    }
    const {data,error}=await table().select('id,mime,payload').eq('user_id',user.id).eq('entry_id',entry).maybeSingle();
    if(error)throw error;
    const response=ok({file:data});
    response.headers.set('Cache-Control','private, no-store');
    return response;
  }catch(e){return errorResponse(e);}
}
export {handle as GET,handle as POST,handle as DELETE};
