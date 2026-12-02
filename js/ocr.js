'use strict';

const OCRService = (() => {
  const API_BASE='http://127.0.0.1:8896';
  let healthCache=null;
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function fetchWithRetry(url,options={},attempts=3){
    let lastError=null;
    for(let i=0;i<attempts;i++){
      try{return await fetch(url,options);}catch(error){lastError=error;if(error?.name==='AbortError')throw error;if(i<attempts-1)await sleep(500*(i+1));}
    }
    throw lastError||new Error('Motore del Dossier non disponibile');
  }


  // Il motore riconosce il formato dall'estensione del nome. Un referto
  // scaricato dall'archivio arriva come Blob senza nome: gli si ridà il nome
  // originale, oppure un nome ricavato dal tipo o dai primi byte del file.
  const EST_DA_TIPO={'application/pdf':'.pdf','image/jpeg':'.jpg','image/jpg':'.jpg','image/pjpeg':'.jpg','image/png':'.png','image/bmp':'.bmp','image/x-ms-bmp':'.bmp','image/tiff':'.tif','image/webp':'.webp'};
  const EST_VALIDE=/\.(?:pdf|jpe?g|png|bmp|tiff?|webp)$/i;
  async function estensioneDaContenuto(blob){
    try{
      const b=new Uint8Array(await blob.slice(0,16).arrayBuffer());
      const s=String.fromCharCode(...b);
      if(s.startsWith('%PDF'))return '.pdf';
      if(b[0]===0xFF&&b[1]===0xD8)return '.jpg';
      if(b[0]===0x89&&s.slice(1,4)==='PNG')return '.png';
      if(s.startsWith('BM'))return '.bmp';
      if(s.startsWith('II*')||s.startsWith('MM\u0000*'))return '.tif';
      if(s.startsWith('RIFF')&&s.slice(8,12)==='WEBP')return '.webp';
    }catch(_){}
    return '';
  }
  async function conNome(file,nomeOriginale=''){
    if(!(file instanceof Blob))return file;
    const proprio=String(file.name||'');
    if(EST_VALIDE.test(proprio))return file;
    const originale=String(nomeOriginale||'');
    let nome=EST_VALIDE.test(originale)?originale:'';
    if(!nome){
      const est=EST_DA_TIPO[String(file.type||'').toLowerCase()]||await estensioneDaContenuto(file);
      if(!est)return file;
      const base=(originale||proprio||'documento').replace(/\.[a-z0-9]{1,5}$/i,'');
      nome=base+est;
    }
    const tipo=file.type&&file.type!=='application/octet-stream'?file.type:(Object.entries(EST_DA_TIPO).find(([,e])=>nome.toLowerCase().endsWith(e))?.[0]||(/\.jpe?g$/i.test(nome)?'image/jpeg':/\.tiff?$/i.test(nome)?'image/tiff':''));
    return new File([file],nome,{type:tipo,lastModified:file.lastModified||Date.now()});
  }

  async function health(force=false) {
    if (healthCache&&!force) return healthCache;
    try {
      const res=await fetch(`${API_BASE}/api/health`,{cache:'no-store'});
      const data=await res.json();
      healthCache=data; return data;
    } catch (error) {
      healthCache={ok:false,ocrAvailable:false,error:error.message}; return healthCache;
    }
  }

  async function analyzeFileLegacy(file,onProgress=()=>{},nomeOriginale='') {
    file=await conNome(file,nomeOriginale);
    onProgress({stage:'upload',progress:4,message:'Preparazione estrazione PDF nativa o OCR locale'});
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),45*60*1000);
    try {
      const res=await fetchWithRetry(`${API_BASE}/api/ocr`,{
        method:'POST',
        headers:{
          'Content-Type':'application/octet-stream',
          'X-File-Name':encodeURIComponent(file.name),
          'X-Mime-Type':file.type||'application/octet-stream'
        },
        body:file,
        signal:controller.signal
      });
      const data=await res.json().catch(()=>({ok:false,error:`Risposta OCR non valida (${res.status})`}));
      if (!res.ok||!data.ok) throw new Error(data.error||`OCR non riuscito (${res.status})`);
      onProgress({stage:'complete',progress:100,processedPages:data.processedPages||data.pageCount||0,totalPages:data.pageCount||data.processedPages||0,message:'Analisi del documento completata'});
      return data;
    } finally { clearTimeout(timeout); }
  }

  async function analyzeFile(file,onProgress=()=>{},nomeOriginale='',opzioni={}) {
    file=await conNome(file,nomeOriginale);
    const inizio=Date.now();
    onProgress({stage:'upload',progress:1,processedPages:0,totalPages:0,message:'Invio del documento al motore del Dossier'});
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),45*60*1000);
    try {
      let start;
      try {
        const res=await fetchWithRetry(`${API_BASE}/api/ocr/start`,{
          method:'POST',
          headers:{
            'Content-Type':'application/octet-stream',
            'X-File-Name':encodeURIComponent(file.name),
            'X-Mime-Type':file.type||'application/octet-stream',
            ...(opzioni.deep?{'X-Lettura':'approfondita'}:{})
          },
          body:file,
          signal:controller.signal
        });
        if (res.status===404) return analyzeFileLegacy(file,onProgress);
        start=await res.json().catch(()=>({ok:false,error:`Risposta OCR non valida (${res.status})`}));
        if(!res.ok||!start.ok||!start.jobId)throw new Error(start.error||`OCR non avviato (${res.status})`);
      } catch(error) {
        if(error?.name==='AbortError')throw error;
        const h=await health(true).catch(()=>null);
        if(h?.version&&h.version!=='6.0.4')return analyzeFileLegacy(file,onProgress);
        throw error;
      }

      const jobId=start.jobId;
      onProgress({stage:'queued',progress:Number(start.progress||2),processedPages:0,totalPages:0,message:start.message||'Analisi avviata'});
      for(;;){
        await sleep(300);
        const res=await fetchWithRetry(`${API_BASE}/api/ocr/status?id=${encodeURIComponent(jobId)}`,{cache:'no-store',signal:controller.signal});
        const data=await res.json().catch(()=>({ok:false,error:`Stato OCR non valido (${res.status})`}));
        if(!res.ok)throw new Error(data.error||`Stato OCR non disponibile (${res.status})`);
        onProgress({
          stage:data.stage||'analysis',
          progress:Number(data.progress||0),
          processedPages:Number(data.processedPages||0),
          totalPages:Number(data.totalPages||0),
          message:data.message||'Analisi in corso'
        });
        if(data.done){
          if(data.error||!data.ok)throw new Error(data.error||'OCR non riuscito');
          const result=data.result;
          if(!result?.ok)throw new Error(result?.error||'Risultato OCR non disponibile');
          registraTempo(result,(Date.now()-inizio)/1000,!!opzioni.deep);
          return result;
        }
      }
    } finally { clearTimeout(timeout); }
  }

  // Tempo medio di lettura per pagina scansionata su questo dispositivo: serve a stimare
  // quanto durera' la lettura approfondita.
  function registraTempo(result,secondi,approfondita){
    try{const pagine=Number(result?.ocrPages??Math.max(0,Number(result?.pageCount||0)-Number(result?.nativePages||0)));if(!(pagine>0)||!(secondi>0))return;
      const perPagina=secondi/pagine/(approfondita?2.7:1);const k='dossierSecondiPerPaginaOcr';const prima=Number(localStorage.getItem(k));
      localStorage.setItem(k,String(Number.isFinite(prima)&&prima>0?prima*0.6+perPagina*0.4:perPagina));}catch(_e){}
  }
  function stimaLetturaApprofondita(pagineOcr){
    let perPagina=Number(localStorage.getItem('dossierSecondiPerPaginaOcr'));
    if(!(perPagina>0)){const telefono=(()=>{try{return matchMedia('(pointer: coarse)').matches;}catch(_e){return false;}})();perPagina=telefono?40:15;}
    return Math.max(30,Math.round(Math.max(1,Number(pagineOcr)||1)*perPagina*2.7));
  }
  return {health,analyzeFile,stimaLetturaApprofondita};
})();
