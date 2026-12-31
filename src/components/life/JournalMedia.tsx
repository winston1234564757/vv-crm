'use client';
import {useEffect,useRef,useState} from 'react';

type Media={id:string;mime:string;payload:string};
const limit=1572864;
const formats=['image/png','image/jpeg','image/webp','application/pdf','audio/webm','audio/mp4'];
export function JournalMedia({entry}:{entry:string}){
  const [saved,set]=useState<Media|null>();
  const [draft,choose]=useState<Media|null>(null);
  const [error,warn]=useState('');
  const [busy,wait]=useState(false);
  const [recording,record]=useState(false);
  const recorder=useRef<MediaRecorder|null>(null);
  const alive=useRef(true);
  const url='/api/life/media?entry='+entry;
  const current=draft??saved;
  useEffect(()=>{
    alive.current=true;
    return ()=>{
      alive.current=false;
      const r=recorder.current;
      if(r){if(r.state==='recording')r.stop();r.stream.getTracks().forEach(t=>t.stop());}
    };
  },[]);
  async function request(method:'GET'|'POST'|'DELETE'){
    wait(true);warn('');
    try{
      const response=await fetch(url+(method==='DELETE'?'&id='+saved?.id:''),{
        method,cache:'no-store',headers:{'Content-Type':'application/json'},body:method==='POST'?JSON.stringify(draft):undefined});
      if(!response.ok)throw Error();
      const result=await response.json();
      set(result.data.file);choose(null);
    }catch{warn('Не вдалося оновити вкладення. Спробуй ще раз.');}
    finally{wait(false);}
  }
  function pick(blob:Blob){
    const mime=blob.type.split(';')[0];
    if(!formats.includes(mime)||!blob.size||blob.size>limit){warn('Вибери фото, PDF або аудіо до 1,5 МіБ.');return;}
    warn('');wait(true);
    const reader=new FileReader();
    reader.onload=()=>choose({id:crypto.randomUUID(),mime,payload:String(reader.result).split(',')[1]});
    reader.onerror=()=>warn('Файл недоступний.');
    reader.onloadend=()=>wait(false);
    reader.readAsDataURL(blob);
  }
  async function capture(){
    wait(true);warn('');
    let stream:MediaStream|undefined;
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(!alive.current){stream.getTracks().forEach(t=>t.stop());return;}
      const mimeType=['audio/webm','audio/mp4'].find(t=>MediaRecorder.isTypeSupported(t));
      if(!mimeType)throw Error();
      const r=new MediaRecorder(stream,{mimeType,audioBitsPerSecond:64000});
      const parts:Blob[]=[];
      recorder.current=r;
      r.ondataavailable=e=>parts.push(e.data);
      const stop=()=>{if(r.state==='recording')r.stop();};
      r.onstop=()=>{
        clearTimeout(timer);document.removeEventListener('visibilitychange',stop);
        r.stream.getTracks().forEach(t=>t.stop());record(false);
        if(alive.current)pick(new Blob(parts,{type:mimeType}));
      };
      r.start();record(true);
      const timer=setTimeout(stop,90000);
      document.addEventListener('visibilitychange',stop,{once:true});
    }catch{stream?.getTracks().forEach(t=>t.stop());warn('Доступ до мікрофона або запис звуку недоступний.');}
    finally{wait(false);}
  }
  const data=current?'data:'+current.mime+';base64,'+current.payload:'';
  return <div className="grid min-w-0 gap-2">
    {saved===undefined?<button disabled={busy} onClick={()=>request('GET')}>Фото, голос або файл</button>:<>
      {current?<>
        {current.mime.startsWith('audio/')?<audio controls src={data} className="w-full"/>:
          current.mime.startsWith('image/')?<picture><img src={data} alt="Фото запису" className="max-h-72 max-w-full rounded-lg object-contain"/></picture>:
          <a download="document.pdf" href={data}>Завантажити PDF</a>}
        {draft?<><button disabled={busy} onClick={()=>request('POST')}>Зберегти вкладення</button>
          <button disabled={busy} onClick={()=>choose(null)}>Відкинути чернетку</button></>:
          <button disabled={busy} onClick={()=>{if(confirm('Видалити вкладення назавжди?'))request('DELETE');}}>Видалити вкладення</button>}
      </>:recording?<button onClick={()=>recorder.current?.stop()}>Зупинити запис</button>:<>
        <label>Фото або PDF до 1,5 МіБ<input type="file" disabled={busy} accept={formats.join(',')} onChange={e=>{const f=e.target.files?.[0];if(f)pick(f);e.target.value='';}}/></label>
        <button disabled={busy} onClick={capture}>Записати голос · до 90 с</button>
      </>}
    </>}
    {error&&<small role="alert">{error}</small>}
  </div>;
}
