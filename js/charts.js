'use strict';

const HealthCharts = (() => {
  const esc=s=>String(s??'').replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  const fmt=n=>Number.isFinite(Number(n))?new Intl.NumberFormat('it-IT',{maximumFractionDigits:3}).format(Number(n)):'-';
  const dateLabel=iso=>iso?iso.split('-').reverse().join('/'):'Senza data';
  const knownIds=new Set((HealthExtractors.PARAMS||[]).map(p=>p.id));

  function cleanUnit(raw='') {
    let s=String(raw||'').replace(/[<>*≤≥]+/g,' ').replace(/μ/g,'µ').trim();
    if(/mmol[ie]?\s*\/\s*mol[ie]?\b/i.test(s))return 'mmol/mol';
    const candidates=[
      /(?:mg|g|ng|pg|µg|ug)\s*\/\s*(?:dl|ml|l)/i,/mmol\s*\/\s*l/i,/µ?mol\s*\/\s*l/i,
      /(?:m|µ)?ui\s*\/\s*(?:l|ml)/i,/miu\s*\/\s*l/i,/u[i]?\s*\/\s*l/i,/u\s*\/\s*l/i,
      /(?:x\s*)?10(?:\^|\.e)?\s*[36912]+\s*\/\s*(?:µl|ul|l)/i,/10\s*\^\s*[36912]+\s*\/\s*(?:µl|ul|l)/i,
      /mEq\s*\/\s*l/i,/ml\s*\/\s*min(?:\s*\/\s*1[,.]73\s*m2)?/i,/mg\s*\/\s*g/i,/ng\s*\/\s*l/i,
      /pg\s*\/\s*ml/i,/m[lL]\s*\/\s*min(?:\s*\/\s*1[,.]7(?:3)?\s*(?:m(?:2|²)|mq))?/i,/fL/i,/pg/i,/%/i,/mmHg/i,/kg\s*\/\s*m(?:2|²)/i,/kg/i,/cm/i
    ];
    for(const re of candidates){const m=s.match(re);if(m)return m[0].replace(/\s+/g,'');}
    return s.length<=24?s:'';
  }

  function canonicalUnit(raw='') {
    let u=cleanUnit(raw).toLowerCase().replace(/μ/g,'µ').replace(/\s+/g,'')
      .replace(/\/d[i1]$/,'/dl').replace(/\/m[i1]$/,'/ml').replace(/mg\/di$/,'mg/dl')
      .replace(/^ui\/l$/,'u/l').replace(/^u[i1]\/l$/,'u/l').replace(/^miu\/l$/,'mui/l')
      .replace(/^micro[il1]?u[il1]?\/ml$/,'mui/l').replace(/^µiu\/ml$/,'mui/l').replace(/^µui\/ml$/,'mui/l').replace(/^uui\/ml$/,'mui/l').replace(/^mui\/ml$/,'ui/ml')
      .replace(/×/g,'x');
    if(/^x?10(?:\^|\.e)?3\/(?:µl|ul)$/.test(u))return '10^9/l';
    if(/^x?10(?:\^|\.e)?9\/l$/.test(u))return '10^9/l';
    if(/^x?10(?:\^|\.e)?6\/(?:µl|ul)$/.test(u))return '10^12/l';
    if(/^x?10(?:\^|\.e)?12\/l$/.test(u))return '10^12/l';
    if(u==='ui/l')return 'u/l';
    if(/^ml\/min(?:\/1[,.]?7(?:3)?(?:m2|m²|mq))?$/.test(u.replace(/\s+/g,'')))return /1[,.]?7/.test(u)?'ml/min/1.73m2':'ml/min';
    return u;
  }

  function convert(parameterId,value,unitKey) {
    let v=Number(value); if(!Number.isFinite(v)||!unitKey)return null;
    const result={value:v,unitKey,unit:displayUnit(unitKey)};
    const set=(nv,key)=>({value:nv,unitKey:key,unit:displayUnit(key)});
    // 1 µg/L = 1 ng/mL
    if((parameterId==='vitamin_d'||parameterId==='vitamin_d_25oh')&&(unitKey==='µg/l'||unitKey==='ug/l'))return set(v,'ng/ml');
    if(parameterId==='glucose_blood'){
      if(unitKey==='mmol/l')return set(v*18.0182,'mg/dl');
      if(unitKey==='mg/dl')return set(v,'mg/dl');
    }
    if(['chol_total','hdl','ldl'].includes(parameterId)){
      if(unitKey==='mmol/l')return set(v*38.67,'mg/dl');
      if(unitKey==='mg/dl')return set(v,'mg/dl');
    }
    if(parameterId==='triglycerides'){
      if(unitKey==='mmol/l')return set(v*88.57,'mg/dl');
      if(unitKey==='mg/dl')return set(v,'mg/dl');
    }
    if(parameterId==='creatinine_blood'){
      if(['µmol/l','umol/l'].includes(unitKey))return set(v/88.4,'mg/dl');
      if(unitKey==='mg/dl')return set(v,'mg/dl');
    }
    if(parameterId==='uric_acid'){
      if(['µmol/l','umol/l'].includes(unitKey))return set(v/59.48,'mg/dl');
      if(unitKey==='mg/dl')return set(v,'mg/dl');
    }
    if(['bilirubin_total','bilirubin_direct','bilirubin_indirect'].includes(parameterId)){
      if(['µmol/l','umol/l'].includes(unitKey))return set(v/17.104,'mg/dl');
      if(unitKey==='mg/dl')return set(v,'mg/dl');
    }
    if(parameterId==='calcium'){
      if(unitKey==='mmol/l')return set(v*4.008,'mg/dl');
      if(unitKey==='mg/dl')return set(v,'mg/dl');
    }
    if(parameterId==='iron'){
      if(['µmol/l','umol/l'].includes(unitKey))return set(v*5.585,'µg/dl');
      if(['µg/dl','ug/dl'].includes(unitKey))return set(v,'µg/dl');
    }
    if(parameterId==='hemoglobin'){
      if(unitKey==='g/l')return set(v/10,'g/dl');
      if(unitKey==='g/dl')return set(v,'g/dl');
    }
    if(parameterId==='ft4'){
      if(unitKey==='ng/l')return set(v/10,'ng/dl');
      if(unitKey==='pmol/l')return set(v/12.87,'ng/dl');
      if(unitKey==='ng/dl')return set(v,'ng/dl');
    }
    if(parameterId==='ft3'){
      if(unitKey==='ng/l')return set(v,'pg/ml');
      if(unitKey==='pmol/l')return set(v/1.536,'pg/ml');
      if(unitKey==='pg/ml')return set(v,'pg/ml');
    }
    if(parameterId==='tsh' && ['mui/l','µui/ml','uui/ml','miu/l'].includes(unitKey))return set(v,'mui/l');
    if(['ast','alt','ggt','alp','lipase'].includes(parameterId) && ['u/l','ui/l'].includes(unitKey))return set(v,'u/l');
    // FIX27: unità clinicamente equivalenti devono alimentare una sola serie.
    // NT-proBNP: 1 ng/L = 1 pg/mL. Sodio e potassio sono monovalenti, quindi
    // mmol/L e mEq/L hanno lo stesso valore numerico.
    if(parameterId==='nt_probnp' && ['ng/l','pg/ml'].includes(unitKey))return set(v,'pg/ml');
    if(['sodium','potassium'].includes(parameterId) && ['meq/l','mmol/l'].includes(unitKey))return set(v,'mmol/l');
    if(['wbc','platelets','neutrophils_abs','lymphocytes_abs','monocytes_abs','eosinophils_abs','basophils_abs'].includes(parameterId) && unitKey==='10^9/l')return set(v,'10^9/l');
    if(parameterId==='rbc' && unitKey==='10^12/l')return set(v,'10^12/l');
    return result;
  }


  function convertReferenceRange(parameterId,range,sourceUnit,targetUnit,targetLabel) {
    if(!range)return range||null;
    const parsed=parseReference(range.raw||'');
    if(!parsed)return range;
    const cv=value=>{
      if(!Number.isFinite(value))return null;
      const out=convert(parameterId,value,sourceUnit);
      return out&&out.unitKey===targetUnit?Number(out.value):null;
    };
    const lower=cv(parsed.lower),upper=cv(parsed.upper);
    if(parsed.lower!==undefined&&!Number.isFinite(lower))return range;
    if(parsed.upper!==undefined&&!Number.isFinite(upper))return range;
    let raw='';
    if(Number.isFinite(lower)&&Number.isFinite(upper))raw=`${fmt(lower)} - ${fmt(upper)} ${targetLabel||displayUnit(targetUnit)}`;
    else if(Number.isFinite(upper))raw=`< ${fmt(upper)} ${targetLabel||displayUnit(targetUnit)}`;
    else if(Number.isFinite(lower))raw=`> ${fmt(lower)} ${targetLabel||displayUnit(targetUnit)}`;
    if(!raw)return range;
    const out={...range,semanticRaw:range.semanticRaw||range.raw||'',raw,low:lower,high:upper};delete out.min;delete out.max;
    if(Number.isFinite(lower))out.min=lower;if(Number.isFinite(upper))out.max=upper;
    return out;
  }

  function displayUnit(key='') {
    const map={'mg/dl':'mg/dL','g/dl':'g/dL','ng/dl':'ng/dL','pg/ml':'pg/mL','ng/ml':'ng/mL','µg/l':'µg/L','ug/l':'µg/L','µg/dl':'µg/dL','mmol/l':'mmol/L','µmol/l':'µmol/L','umol/l':'µmol/L','mui/l':'mUI/L','u/l':'U/L','10^9/l':'10⁹/L','10^12/l':'10¹²/L','cells/µl':'cellule/µL','fl':'fL','pg':'pg','%':'%','meq/l':'mEq/L','mg/g':'mg/g','ng/l':'ng/L','mmhg':'mmHg','kg/m2':'kg/m²','kg':'kg','ml/min':'mL/min','ml/min/1.73m2':'mL/min/1,73 m²'};
    return map[key]||key;
  }


  const CHART_VIRTUAL_PARAMS={
    urine_rbc:{id:'urine_rbc',name:'Eritrociti urinari',sample:'Urine'},
    urine_wbc:{id:'urine_wbc',name:'Leucociti urinari',sample:'Urine'},
    urine_glucose:{id:'urine_glucose',name:'Glucosio urinario',sample:'Urine'},
    urine_creatinine:{id:'urine_creatinine',name:'Creatinina urinaria',sample:'Urine'},
    urine_hemoglobin:{id:'urine_hemoglobin',name:'Emoglobina urinaria',sample:'Urine'},
    // La vitamina D 25-OH e la 1,25-OH sono analiti diversi e non devono
    // essere fusi soltanto perché il parser storico assegnava lo stesso id.
    vitamin_d_25oh:{id:'vitamin_d_25oh',name:'Vitamina D 25-OH',sample:'Sangue'},
    vitamin_d_125oh:{id:'vitamin_d_125oh',name:'Vitamina D 1,25-OH',sample:'Sangue'}
  };
  const DIFFERENTIAL_PCT_TO_ABS={neutrophils_pct:'neutrophils_abs',lymphocytes_pct:'lymphocytes_abs',monocytes_pct:'monocytes_abs',eosinophils_pct:'eosinophils_abs',basophils_pct:'basophils_abs'};
  const DIFFERENTIAL_ABS_TO_PCT={neutrophils_abs:'neutrophils_pct',lymphocytes_abs:'lymphocytes_pct',monocytes_abs:'monocytes_pct',eosinophils_abs:'eosinophils_pct',basophils_abs:'basophils_pct'};
  const DIFFERENTIAL_NAMES={
    neutrophils_pct:'Neutrofili %',lymphocytes_pct:'Linfociti %',monocytes_pct:'Monociti %',eosinophils_pct:'Eosinofili %',basophils_pct:'Basofili %',
    neutrophils_abs:'Neutrofili assoluti',lymphocytes_abs:'Linfociti assoluti',monocytes_abs:'Monociti assoluti',eosinophils_abs:'Eosinofili assoluti',basophils_abs:'Basofili assoluti'
  };
  const BLOOD_COUNT_IDS=new Set(['rbc','wbc','platelets','neutrophils_abs','lymphocytes_abs','monocytes_abs','eosinophils_abs','basophils_abs']);
  const PERCENT_COUNT_IDS=new Set(['neutrophils_pct','lymphocytes_pct','monocytes_pct','eosinophils_pct','basophils_pct']);

  function evidenceText(value={},raw={},doc={}) {
    return `${value.parameterName||''} ${raw.parameterName||raw.test||''} ${value.sample||raw.sample||''} ${value.labSection||raw.labSection||''} ${value.sourceLine||raw.sourceLine||''} ${doc.documentKind||''} ${doc.category||''}`.toLowerCase().replace(/μ/g,'µ').replace(/[–—]/g,'-');
  }

  function countSourceValue(parameterId,current,source='') {
    if(!BLOOD_COUNT_IDS.has(parameterId)&&!PERCENT_COUNT_IDS.has(parameterId)&&!['urine_rbc','urine_wbc'].includes(parameterId))return Number(current);
    const patterns={
      rbc:/(?:globuli\s+rossi|eritrociti|rbc)\D{0,28}([-+]?\d+(?:[.,]\d+)?)/i,
      urine_rbc:/(?:globuli\s+rossi|eritrociti|rbc)\D{0,28}([-+]?\d+(?:[.,]\d+)?)/i,
      wbc:/(?:globuli\s+bianchi|leucociti|wbc)\D{0,28}([-+]?\d+(?:[.,]\d+)?)/i,
      urine_wbc:/(?:globuli\s+bianchi|leucociti|wbc)\D{0,28}([-+]?\d+(?:[.,]\d+)?)/i,
      platelets:/(?:piastrine|plt)\D{0,28}([-+]?\d+(?:[.,]\d+)?)/i,
      neutrophils_pct:/(?:neutrofili|granulociti\s+neutrofili)\D{0,28}([-+]?\d+(?:[.,]\d+)?)/i,
      neutrophils_abs:/(?:neutrofili|granulociti\s+neutrofili)\D{0,28}([-+]?\d+(?:[.,]\d+)?)/i,
      lymphocytes_pct:/(?:linfociti)\D{0,28}([-+]?\d+(?:[.,]\d+)?)/i,
      lymphocytes_abs:/(?:linfociti)\D{0,28}([-+]?\d+(?:[.,]\d+)?)/i,
      monocytes_pct:/(?:monociti)\D{0,28}([-+]?\d+(?:[.,]\d+)?)/i,
      monocytes_abs:/(?:monociti)\D{0,28}([-+]?\d+(?:[.,]\d+)?)/i,
      eosinophils_pct:/(?:eosinofili|granulociti\s+eosinofili)\D{0,28}([-+]?\d+(?:[.,]\d+)?)/i,
      eosinophils_abs:/(?:eosinofili|granulociti\s+eosinofili)\D{0,28}([-+]?\d+(?:[.,]\d+)?)/i,
      basophils_pct:/(?:basofili|granulociti\s+basofili)\D{0,28}([-+]?\d+(?:[.,]\d+)?)/i,
      basophils_abs:/(?:basofili|granulociti\s+basofili)\D{0,28}([-+]?\d+(?:[.,]\d+)?)/i
    };
    const match=String(source||'').match(patterns[parameterId]);
    if(!match)return Number(current);
    const value=Number(String(match[1]).replace(',','.'));
    return Number.isFinite(value)?value:Number(current);
  }

  function hasPowerUnit(source='',power=9,perMicro=false) {
    const s=String(source||'').toLowerCase().replace(/μ/g,'µ').replace(/[¹]/g,'1').replace(/[²]/g,'2').replace(/[³]/g,'3').replace(/[⁶]/g,'6').replace(/[⁹]/g,'9');
    if(perMicro)return new RegExp(`10[^0-9]{0,5}${power}[^0-9]{0,7}[a-z?0-9µ]{0,3}l\\b`,'i').test(s);
    return new RegExp(`10[^0-9]{0,5}${power}[^0-9]{0,7}[a-z?0-9µ]{0,3}l\\b`,'i').test(s);
  }

  function urineCellContext(value={},raw={},doc={}) {
    const local=`${value.sample||raw.sample||''} ${value.labSection||raw.labSection||''} ${value.sourceLine||raw.sourceLine||''} ${value.unit||''} ${raw.unit||''}`.toLowerCase().replace(/μ/g,'µ');
    return /(?:urine?|urinari|sedimento)/i.test(local)||/cellul[ae]?\s*\/\s*(?:µ|u|micro)?\s*l\b|\/\s*campo\b|per\s+campo\b|\/\s*hpf\b|(?:ery|leu)\s*\/\s*(?:µ|u)?l\b/i.test(local)||/fino\s+a\s*\d/i.test(local);
  }


  function urinePageContext(value={},raw={},doc={}) {
    if(urineCellContext(value,raw,doc))return true;
    const page=Number(value.pageNumber||raw.pageNumber||0);if(!page||!Array.isArray(doc.labValues))return false;
    return doc.labValues.some(x=>Number(x?.pageNumber||0)===page && (/^urine_/i.test(String(x?.parameterId||''))||/esame\s+urine|sedimento|urinari/i.test(String(x?.labSection||'')+' '+String(x?.sample||''))));
  }


  function urineGlucoseContext(value={},raw={},doc={}) {
    const local=`${value.sample||raw.sample||''} ${value.labSection||raw.labSection||''} ${value.sourceLine||raw.sourceLine||''}`;
    const ref=parseReference(value.range?.raw||raw.range?.raw||'');
    // Intervallo da glicemia (es. 70 - 99): e' glucosio nel sangue, qualunque sezione.
    if(Number.isFinite(ref?.lower)&&ref.lower>=40)return false;
    if(/urine?|urinari|esame\s+urine/i.test(local))return true;
    return urinePageContext(value,raw,doc)&&Number.isFinite(ref?.upper)&&ref.upper<=20;
  }

  function normalizeChartIdentity(value={},raw={},doc={}) {
    let id=String(value.parameterId||'');let name=String(value.parameterName||raw.parameterName||raw.test||'');
    const source=evidenceText(value,raw,doc);const urine=urineCellContext(value,raw,doc);
    if(id==='creatinine_urine'){id='urine_creatinine';name='Creatinina urinaria';}
    if(id==='rbc'&&urine){id='urine_rbc';name='Eritrociti urinari';}
    else if(id==='wbc'&&urine){id='urine_wbc';name='Leucociti urinari';}
    else if(id==='glucose_blood'&&urineGlucoseContext(value,raw,doc)&&!/siero|plasma|sangue/i.test(String(value.sourceLine||raw.sourceLine||''))){id='urine_glucose';name='Glucosio urinario';}
    else if(id==='creatinine_blood'&&/creatinin[^\n]{0,18}urine|urine[^\n]{0,18}creatinin/i.test(String(value.sourceLine||raw.sourceLine||'')+' '+String(value.sample||raw.sample||''))){id='urine_creatinine';name='Creatinina urinaria';}
    else if(id==='vitamin_d'){
      const vd=source.replace(/\s+/g,' ');
      if(/(?:1\s*[,.-]\s*25|1\s+25)\s*(?:-?\s*oh|idrossi)/i.test(vd)){id='vitamin_d_125oh';name='Vitamina D 1,25-OH';}
      // la vitamina D dosata di routine e' la 25-OH: senza indicazione della 1,25 si usa quella serie
      else {id='vitamin_d_25oh';name='Vitamina D 25-OH';}
    }
    const unitEvidence=`${value.unit||raw.unit||''} ${value.sourceLine||raw.sourceLine||''}`;
    // "10%9/L" e' 10^9/L letto male, non una percentuale
    const hasPercent=/%/.test(unitEvidence.replace(/10\s*[%°^*]\s*(?:3|6|9|12)\s*\//g,' '))&&!hasPowerUnit(unitEvidence,6,true)&&!hasPowerUnit(unitEvidence,12,false);
    const hasAbsolute=hasPowerUnit(unitEvidence,9,false)||hasPowerUnit(unitEvidence,3,true)||/10\s*[\^°'‘’%]?\s*9\s*\/\s*l/i.test(unitEvidence);
    if(DIFFERENTIAL_PCT_TO_ABS[id]&&hasAbsolute){id=DIFFERENTIAL_PCT_TO_ABS[id];name=DIFFERENTIAL_NAMES[id];}
    else if(DIFFERENTIAL_ABS_TO_PCT[id]&&hasPercent&&!hasAbsolute){id=DIFFERENTIAL_ABS_TO_PCT[id];name=DIFFERENTIAL_NAMES[id];}
    if(DIFFERENTIAL_NAMES[id])name=DIFFERENTIAL_NAMES[id];
    if(id==='rbc')name='Globuli rossi';if(id==='wbc')name='Globuli bianchi';if(id==='platelets')name='Piastrine';
    return {...value,parameterId:id,parameterName:name,_chartSource:source};
  }

  function plausibleCountValue(id,value) {
    const v=Number(value);if(!Number.isFinite(v))return false;
    if(id==='rbc')return v>=1.5&&v<=9;
    if(id==='wbc')return v>=0.1&&v<=100;
    if(id==='platelets')return v>=5&&v<=2000;
    if(PERCENT_COUNT_IDS.has(id))return v>=0&&v<=100;
    if(BLOOD_COUNT_IDS.has(id))return v>=0&&v<=100;
    if(id==='urine_rbc'||id==='urine_wbc')return v>=0&&v<=500000;
    return true;
  }

  function expectedGraphUnits(id='') {
    const parameter=(HealthExtractors.PARAMS||[]).find(p=>p.id===id);if(!parameter)return new Set();
    const out=new Set();
    for(const rawUnit of parameter.units||[]){
      const key=canonicalUnit(rawUnit);if(!key)continue;
      const converted=convert(id,1,key);out.add(converted?.unitKey||key);
    }
    return out;
  }

  function normalizedChartUnit(value={},raw={},doc={}) {
    const id=value.parameterId;const sourceLine=String(value.sourceLine||raw.sourceLine||'');const source=`${value.unit||raw.unit||''} ${sourceLine}`;
    let key=canonicalUnit(value.unit||raw.unit||'');
    // Conte per campo microscopico e conte per µL non sono confrontabili: serie separate.
    if(id==='urine_rbc'||id==='urine_wbc')return /\/\s*campo|per\s+campo|x\s*campo|\/\s*hpf|\bhpf\b/i.test(`${value.unit||raw.unit||''}`)||(!String(value.unit||raw.unit||'').trim()&&/\/\s*campo|\bhpf\b/i.test(sourceLine))?{key:'/campo',label:'/campo'}:{key:'cells/µl',label:'cellule/µL'};
    if(id==='urine_glucose'){const k=canonicalUnit(value.unit||raw.unit||sourceLine);return k==='mg/dl'?{key:'mg/dl',label:'mg/dL'}:null;}
    if(id==='urine_hemoglobin'){const k=canonicalUnit(value.unit||raw.unit||sourceLine);return k==='mg/dl'?{key:'mg/dl',label:'mg/dL'}:/ery|eri/i.test(String(value.unit||raw.unit||''))?{key:'ery/µl',label:'ery/µL'}:null;}
    if(id==='urine_creatinine'){const k=canonicalUnit(value.unit||raw.unit||sourceLine);return k==='mg/dl'?{key:'mg/dl',label:'mg/dL'}:null;}
    if(PERCENT_COUNT_IDS.has(id))return {key:'%',label:'%'};
    if(id==='urine_ph'||id==='urine_specific_gravity')return {key:'adim',label:'senza unità'};
    if(id==='rbc'){
      if(key==='10^12/l'||hasPowerUnit(source,12,false)||hasPowerUnit(source,6,true))return {key:'10^12/l',label:'10¹²/L'};
      return null;
    }
    if(id==='wbc'||id==='platelets'||DIFFERENTIAL_ABS_TO_PCT[id]){
      if(key==='10^9/l'||hasPowerUnit(source,9,false)||hasPowerUnit(source,3,true))return {key:'10^9/l',label:'10⁹/L'};
      return null;
    }
    const allowed=expectedGraphUnits(id);
    if(allowed.size){
      const converted=convert(id,Number(value.value)||1,key);const convertedKey=converted?.unitKey||key;
      if(allowed.has(convertedKey))return {key,label:displayUnit(key)};
      const sourceKey=canonicalUnit(sourceLine);const sourceConverted=convert(id,Number(value.value)||1,sourceKey);const sourceConvertedKey=sourceConverted?.unitKey||sourceKey;
      if(sourceKey&&allowed.has(sourceConvertedKey))return {key:sourceKey,label:displayUnit(sourceKey)};
      // Unita' non stampata accanto al valore: se l'esame ha una sola unita' possibile e il
      // valore e' coerente con l'intervallo del laboratorio, si usa quella.
      if(!key&&allowed.size===1&&doc?.documentMode==='lab'&&!(sourceKey&&allowed.has(sourceKey))){
        const only=[...allowed][0];const ref=parseReference(value.range?.raw||raw.range?.raw||'');const n=Number(value.value);
        if(ref&&Number.isFinite(n)&&((Number.isFinite(ref.upper)&&n<=ref.upper*10&&n>=(Number.isFinite(ref.lower)?ref.lower/10:0))))return {key:only,label:displayUnit(only)};
      }
      return null;
    }
    return key?{key,label:displayUnit(key)}:null;
  }

  function plausibleParameterLabel(value={},raw={}) {
    const label=String(value.parameterName||raw.parameterName||raw.name||'').replace(/\s+/g,' ').trim();
    if(!label)return false;
    if(label.length>78)return false;
    const words=label.split(/\s+/).filter(Boolean);
    if(words.length>8)return false;
    const lower=label.toLowerCase();
    const methodOrCondition=[
      /gruppo\s+etnico/,/afro[-\s]?americano/,/moltiplic(?:are|ato|azione)/,/risultato\s+per/,
      /fattore\s+(?:di\s+)?correzione/,/formula\s+(?:di|per)/,/metodo\s+(?:di|utilizzato|analitico)/,
      /in\s+gravidanza/,/classe\s+di\s+rischio/,/rischio\s+(?:basso|medio|alto|cardiovascolare)/,
      /valori?\s+decisionali?/,/soglia\s+(?:decisionale|diagnostica)/,/nota\s+(?:metodologica|tecnica)/,
      /appartenente\s+a/,/se\s+il\s+paziente/,/per\s+il\s+calcolo/
    ];
    if(methodOrCondition.some(re=>re.test(lower)))return false;
    if(/^[<>]=?\s*\d/.test(label))return false;
    return true;
  }

  function isEligibleDocument(d={}) {
    if(['lab','mixed'].includes(d.documentMode) || d.category==='Esami di laboratorio')return true;
    return d.complexClinicalContainer===true && Array.isArray(d.labValues) && d.labValues.length>0;
  }

  // FIX27 - validazione automatica del valore usato dal grafico.
  // Non corregge un singolo parametro: applica gli stessi controlli a tutte
  // le serie numeriche ricavate dai referti.
  const RESULT_UNIT_RE=/(?:mg|g|ng|pg|µg|ug|mmol|µmol|umol|mEq|mUI|µUI|UI|U)\s*\/\s*(?:dL|mL|L)|(?:x|\*)?\s*10\s*(?:\^|\.e)?\s*(?:3|6|9|12)\s*\/\s*(?:µL|uL|L)|cellul[ae]?\s*\/\s*(?:µL|uL|mL)|(?:ery|leu|eri)\s*\/\s*(?:µL|uL)|\/\s*campo\b|\/\s*(?:µL|uL)\b|mmoli?\s*\/\s*mol[ei]?\b|%|\bfL\b|\bpg\b|mmHg|kg\s*\/\s*m(?:2|²)|mL\s*\/\s*min/ig;
  const QUALITATIVE_RESULT_RE=/\b(?:assente|assenza|negativ[oa]|non\s+rilevat[oa])\b/i;
  // "terapia" conta solo se non e' il range terapeutico scritto nel riferimento (es. INR)
  const NON_LAB_SOURCE_RE=/\b(?:fiala|compress[ae]|capsul[ae]|flacone|sacca|somministr|infusione|terapia(?!\s+(?:anticoagulante|tao|con\s+anticoagulanti))|posologia|sodio\s+bicarb|dose\s+giornaliera|scala\s+del\s+dolore|\bnrs\b|coefficiente|moltiplicare\s+il\s+risultato|unit[aà]\s+di\s+misura\s+modificat)\b/i;
  const OCR_HEADER_MERGE_RE=/esame\s+esito.*unit[aà].*valori?.*riferimento/i;
  const OCR_MIXED_HEMOGRAM_RE=/(?:neutrofil|linfocit|monocit|eosinofil|basofil).{0,60}piastrin|piastrin.{0,60}(?:neutrofil|linfocit|monocit|eosinofil|basofil)/i;
  const LONGITUDINAL_EXCLUSION_RE=/(?:prelievo[^0-9\r\n]{0,10}\d{1,3}\s*(?:min|['"]{1,2})|curva\s+(?:glicemica|da\s+carico)|ogtt)/i;

  function numberTokens(text=''){
    const normalized=String(text||'').replace(/\b[OoUu](?=[,.]\d)/g,'0');
    return [...normalized.matchAll(/(?<![A-Za-z0-9])[-+]?\d+(?:[.,]\d+)?(?![A-Za-z0-9])/g)].map(m=>({raw:m[0],value:Number(m[0].replace(',','.')),index:m.index||0,end:(m.index||0)+m[0].length})).filter(x=>Number.isFinite(x.value));
  }

  function repairDuplicatedRaw(value={}){
    const raw=String(value.rawValue??'').trim();
    const nums=numberTokens(raw);
    if(nums.length<2)return null;
    const first=nums[0].value;
    if(nums.every(x=>Math.abs(x.value-first)<1e-12) && /\s/.test(raw))return first;
    return null;
  }


  // Ricava il risultato misurato dalla posizione del numero rispetto alla sua
  // unità. È una regola generale: evita che il parser usi per errore tempi di
  // prelievo, esponenti dell'unità o limiti di riferimento come valore Y.
  function sourceUnitRegex(unitKey=''){
    const k=String(unitKey||'').toLowerCase();
    if(k==='mg/dl')return /m(?:g|a|o)\s*(?:\/|\\|i|l)?\s*d\s*[l1i]/ig;
    if(k==='g/dl')return /(?<!m)g\s*(?:\/|\\|i|l)?\s*d\s*[l1i]/ig;
    if(k==='ng/dl')return /ng\s*(?:\/|\\|i|l)?\s*d\s*[l1i]/ig;
    if(k==='µg/dl'||k==='ug/dl')return /(?:µg|ug)\s*(?:\/|\\|i|l)?\s*d\s*[l1i]/ig;
    if(k==='ng/ml')return /ng\s*(?:\/|\\|i|l)?\s*m\s*[l1i]/ig;
    if(k==='pg/ml')return /pg\s*(?:\/|\\|i|l)?\s*m\s*[l1i]/ig;
    if(k==='mmol/l')return /mm[oa]l?\s*(?:\/|\\|i|l)?\s*l/ig;
    if(k==='meq/l')return /m(?:e|ed)q?\s*(?:\/|\\|i|l)?\s*l/ig;
    if(k==='µmol/l'||k==='umol/l')return /(?:µmol|umol)\s*(?:\/|\\|i|l)?\s*l/ig;
    if(k==='mui/l')return /m(?:ui|iu)\s*(?:\/|\\|i|l)?\s*l/ig;
    if(k==='u/l')return /(?:ui|u)\s*(?:\/|\\|i|l)?\s*l/ig;
    if(k==='10^9/l')return /(?:x|\*)?\s*10\s*(?:\^|[°%/.e]*)\s*(?:3|9)\s*(?:\/|\\|i|l)?\s*[a-z?0-9µ]{0,3}l/ig;
    if(k==='10^12/l')return /(?:x|\*)?\s*10\s*(?:\^|[°%/.e]*)\s*(?:6|12)\s*(?:\/|\\|i|l)?\s*[a-z?0-9µ]{0,3}l/ig;
    if(k==='%')return /%/g;
    if(k==='fl')return /\bfl\b/ig;
    if(k==='pg')return /\bpg\b/ig;
    if(k==='mmhg')return /mm\s*hg/ig;
    if(k==='kg/m2')return /kg\s*\/\s*m(?:2|²)/ig;
    if(k==='ng/l')return /ng\s*(?:\/|\\|i|l)?\s*l/ig;
    if(k==='ml/min'||k==='ml/min/1.73m2')return /m[lL]\s*\/\s*min(?:\s*\/\s*1[,.]7(?:3)?\s*(?:m(?:2|²)|mq))?/ig;
    return null;
  }

  function measuredValueFromSource(source='',unitKey=''){
    const text=String(source||'').replace(/μ/g,'µ');
    const re=sourceUnitRegex(unitKey);if(!re)return null;
    const units=[...text.matchAll(re)];re.lastIndex=0;if(!units.length)return null;
    const nums=numberTokens(text);let best=null;
    for(const u of units){
      const ui=u.index||0;
      const candidates=nums.filter(n=>n.end<=ui && ui-n.end<=34);
      if(!candidates.length)continue;
      const n=candidates[candidates.length-1];
      // Se il numero appartiene all'esponente della stessa unità, usa il
      // numero clinico immediatamente precedente.
      let chosen=n;
      const between=text.slice(n.end,ui);
      if(/^[\s.x×*^°%/\\-]*$/.test(between) && /10\s*(?:\^|[°%/.e]*)\s*(?:3|6|9|12)/i.test(text.slice(Math.max(0,ui-12),ui+12))){
        const prev=candidates.length>1?candidates[candidates.length-2]:null;if(prev)chosen=prev;
      }
      const distance=ui-chosen.end;
      if(!best||distance<best.distance)best={value:chosen.value,distance};
    }
    return best&&Number.isFinite(best.value)?best.value:null;
  }

  // Numeri scritti in una riga del referto, con le letture possibili (virgola decimale,
  // punto delle migliaia): "1.600" vale 1,6 oppure 1600.
  function lineNumbers(line=''){
    const out=new Set();
    for(const m of String(line||'').matchAll(/\d+(?:[.,]\d+)*/g)){const t=m[0];
      out.add(Number(t.replace(',','.')));
      if(/^\d{1,3}(?:[.,]\d{3})+$/.test(t))out.add(Number(t.replace(/[.,]/g,'')));
      if(/^\d+,\d+$/.test(t)||/^\d+\.\d+$/.test(t))out.add(Number(t.replace(',','.')));}
    return [...out].filter(Number.isFinite);
  }
  // esami che in 48 ore non possono cambiare piu' di cosi' (rapporto tra i due valori)
  const STABLE_JUMP={calcium:1.6,custom_calcio_ionizzato:1.6,sodium:1.3,potassium:2,chloride:1.3,hemoglobin:1.8,hematocrit:1.8,rbc:1.8,mcv:1.3,mch:1.3,mchc:1.3,albumin:1.8,protein_total:1.8,creatinine_blood:2.5,urea:3,magnesium:2,phosphorus:2.5,cholesterol_total:1.8,chol_total:1.8,hdl:1.8,ldl:1.8,tsh:3,ft4:2.5};
  function pointProof(value,line,raw={},v={},d={}){
    if(raw?.valueRepairedFromUnit||raw?.valueRepairedDecimal||raw?.valueRepairedFromReference||raw?.editedByUser||v?.editedByUser)return {ok:true};
    const n=Number(value);if(!Number.isFinite(n))return {ok:false,why:'valore non numerico'};
    if(!String(line||'').trim()){
      // riga del referto perduta: vale solo se il valore e' stato ritrovato su una pagina del file
      const pl=String(v.pageLineMatch||raw.pageLineMatch||'');
      if(Number(v.pageNumber||raw.pageNumber)>0&&(raw.sourceLineLost||v.sourceLineLost)&&pl&&lineNumbers(pl).some(x=>Math.abs(x-n)<=1e-9*Math.max(1,Math.abs(n))))return {ok:true};
      if(raw.sourceLineLost||v.sourceLineLost)return {ok:false,why:'riga del referto perduta e valore non ritrovato accanto al nome dell\'esame'};
      return {ok:!d.complexClinicalContainer&&!(raw.sourceLineLost||v.sourceLineLost),why:'riga del referto assente'};
    }
    const nums=lineNumbers(line);
    if(nums.some(x=>Math.abs(x-n)<=1e-9*Math.max(1,Math.abs(n))))return {ok:true};
    return {ok:false,why:`${n} non compare nella riga`};
  }

  function referenceGuidedRepair(numeric,value={},unitKey='',source='') {
    let n=Number(numeric);if(!Number.isFinite(n))return n;
    const ref=parseReference(value.range?.raw||'');const raw=String(value.rawValue??'').trim();
    if(/^[1-9]\d{0,2}\.\d{3}$/.test(raw)&&Number.isFinite(ref?.upper)&&/[>*]/.test(String(source||''))&&n<=ref.upper){const alt=Number(raw.replace('.',''));if(Number.isFinite(alt)&&alt>ref.upper&&alt<=ref.upper*20)n=alt;}
    if(unitKey==='%'&&n>100&&Number.isFinite(ref?.upper)&&ref.upper<=100){const alt=n/10;const lo=Number.isFinite(ref?.lower)?ref.lower:0;if(alt>=Math.max(0,lo*.7)&&alt<=Math.max(100,ref.upper*1.3))n=alt;}
    return n;
  }

  // "Assente/negativo" scartano la riga solo se sono il risultato; dopo il
  // valore misurato sono il riferimento (es. "Glucosio 250 mg/dL assente").
  function qualitativeResultLine(sourceLine='',numeric=NaN){
    const text=String(sourceLine||'');const q=text.search(QUALITATIVE_RESULT_RE);
    if(q<0)return false;
    if(!Number.isFinite(numeric))return true;
    const hit=numberTokens(text).find(n=>Math.abs(n.value-numeric)<=Math.max(1e-9,Math.abs(numeric)*1e-9));
    return !hit||hit.index>q;
  }
  function sourceSupportsResult(value={},numeric=Number(value.value)){
    const source=String(value.sourceLine||'').replace(/μ/g,'µ');
    if(!source||!Number.isFinite(Number(numeric)))return null;
    const units=[...source.matchAll(RESULT_UNIT_RE)];RESULT_UNIT_RE.lastIndex=0;
    // anche l'unita' scritta nel referto per questa riga (es. mm/h, UI/mL, mg/L)
    const ownUnit=String(value.unit||'').replace(/μ/g,'µ').trim().split(/\s+/)[0]||'';
    if(ownUnit&&ownUnit.length<=14&&/[a-zµ%]/i.test(ownUnit)){const esc=ownUnit.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');for(const m of source.matchAll(new RegExp(esc,'ig')))units.push(m);}
    if(!units.length)return null;
    const nums=numberTokens(source);
    for(const n of nums){
      if(Math.abs(n.value-Number(numeric))>Math.max(1e-6,Math.abs(Number(numeric))*1e-6))continue;
      const unit=units.find(u=>(u.index||0)>=n.end && (u.index||0)-n.end<=18);
      if(unit)return true;
    }
    return false;
  }

  function graphSourceQuality(value={},numeric=Number(value.value)){
    const source=String(value.sourceLine||'');
    if(NON_LAB_SOURCE_RE.test(source)||OCR_HEADER_MERGE_RE.test(source)||OCR_MIXED_HEMOGRAM_RE.test(source))return -10;
    if(qualitativeResultLine(source,Number(numeric)))return -10;
    const support=sourceSupportsResult(value,numeric);
    let score=support===true?6:support===false?-6:0;
    if(value.range?.raw)score+=2;
    if(Number(value.confidence||0)>=85)score+=1;
    return score;
  }

  function median(values=[]){const a=values.filter(Number.isFinite).sort((x,y)=>x-y);if(!a.length)return null;const m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2;}

  function filterWeakOutliers(rows=[]){
    const groups=new Map();
    for(const r of rows){const key=`${r.parameterId}|${r.unitKey}`;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
    const out=[];
    for(const group of groups.values()){
      const strong=group.filter(r=>Number(r._graphSourceQuality)>=1).map(r=>Number(r.value)).filter(v=>Number.isFinite(v)&&v>0);
      const med=median(strong);
      for(const r of group){
        const v=Number(r.value),q=Number(r._graphSourceQuality||0);
        if(q<=-8)continue;
        // Un punto senza riscontro numerico vicino all'unità può restare solo
        // se non altera in modo macroscopico una serie sostenuta da altri referti.
        // Un valore segnalato fuori norma dal laboratorio non e' un errore di lettura:
        // e' proprio il dato che il grafico deve mostrare (es. leucociti urinari 65 con limite 20).
        const flaggedByLab=r.statusSource==='report'&&/alto|basso|alterat/i.test(String(r.status||''));
        if(!flaggedByLab&&r._graphSourceSupported!==true&&Number.isFinite(med)&&med>0&&strong.length>=3&&((v<=0)||(v>med*4||v<med/4)))continue;
        out.push(r);
      }
    }
    return out;
  }

  function suppressWeakDuplicateRows(rows=[]){
    const buckets=new Map();
    for(const r of rows){const key=[r.documentId,r.clinicalDate,r.parameterId,r.unitKey,r.pageNumber||''].join('|');if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(r);}
    const out=[];
    for(const group of buckets.values()){
      const hasStrong=group.some(r=>Number(r._graphSourceQuality)>=4);
      for(const r of group){
        if(hasStrong&&Number(r._graphSourceQuality)<0)continue;
        out.push(r);
      }
    }
    return out;
  }

  // Un risultato "censurato" (es. "< 0,5") non e' un valore misurabile e non va
  // nel grafico. Il segno < o > deve pero' stare davanti al RISULTATO, non al
  // valore di riferimento (es. "65 cellule/uL <= 20"): prima la regola guardava
  // qualunque < o > della riga e scartava anche i risultati validi.
  function censoredResult(value={},raw={},sourceLine='',numeric=Number(value.value)){
    const rawValue=String(value.rawValue??raw.rawValue??'').trim();
    if(/^[<>≤≥]/.test(rawValue))return true;
    const text=String(sourceLine||'').replace(/≤/g,'<=').replace(/≥/g,'>=');
    if(!/[<>]/.test(text))return false;
    const target=Number(numeric);
    const hit=Number.isFinite(target)?numberTokens(text).find(n=>Math.abs(n.value-target)<=Math.max(1e-9,Math.abs(target)*1e-9)):null;
    if(hit)return /[<>]=?\s*$/.test(text.slice(Math.max(0,hit.index-4),hit.index));
    // Valore non ritrovato nella riga: resta la cautela precedente.
    return /(?:^|\s)[<>]=?\s*\d/.test(text)&&!/(?:mg|g|ng|pg|µg|ug|mmol|µmol|umol|mEq|mUI|µUI|UI|U|mL\s*\/\s*min)\s*\//i.test(text);
  }

  // Emoglobina glicata: i laboratori la riportano in % (NGSP) o in mmol/mol
  // (IFCC), spesso tutte e due. Le due letture sono lo stesso esame: un solo
  // grafico, con la scelta dell'unita'. Nella vista di un'unita' compaiono
  // anche le rilevazioni scritte nell'altra, convertite con l'equazione
  // ufficiale IFCC-NGSP (NGSP% = 0,09148 x IFCC + 2,152) e segnate come convertite.
  const HBA1C_SOURCE_IDS=new Set(['hba1c_percent','hba1c_mmol']);
  const HBA1C_ID='hba1c';
  const HBA1C_NAME='Emoglobina glicata (HbA1c)';
  const pctToMmol=v=>Math.round((Number(v)-2.152)/0.09148);
  const mmolToPct=v=>Math.round((0.09148*Number(v)+2.152)*10)/10;
  const UNIT_CONVERSIONS={[HBA1C_ID]:{'%':{'mmol/mol':pctToMmol},'mmol/mol':{'%':mmolToPct}}};
  // Chiave dell'esame: nomi diversi dello stesso esame danno la stessa chiave
  // (ordine delle parole, metodo, materiale, "ricerca", "quantitativo/qualitativo" non contano).
  const EXAM_SYNONYMS=[
    [/virus\s+epatite\s+b\b.*\b(?:genoma|dna)\b|\bhbv\s*-?\s*dna\b/,'hbv dna'],
    [/virus\s+epatite\s+c\b.*\b(?:genoma|rna)\b|\bhcv\s*-?\s*rna\b/,'hcv rna'],
    [/^(?:hbsag|hbs\s*ag|antigene\s+(?:hbs|australia))\b/,'hbsag'],
    [/^(?:ab\s+)?anti\s*-?\s*hbs(?:\s*ag)?\b|^hbsab\b/,'anti hbs'],
    [/^(?:ab\s+)?anti\s*-?\s*hbc\b(?!.*igm)/,'anti hbc'],
    [/^(?:ab\s+)?anti\s*-?\s*hcv\b/,'anti hcv'],
    [/(?:helicobacter|h\s+pylori)\b.*\bantigen|\bantigen\w*\b.*(?:helicobacter|h\s+pylori)/,'helicobacter pylori antigene'],
    [/\burinocoltura\b|\besame\s+colturale\s+(?:delle\s+)?urin|^(?:esito\s+)?esame\s+colturale$/,'urinocoltura'],
    [/^proteina\s+c\s+reattiva\b|^pcr\s+(?:hs|ultrasensibile)?$/,'proteina c reattiva'],
    [/^sangue\s+occulto\b/,'sangue occulto'],
  ];
  const EXAM_FILLER=new Set(['ricerca','tracciato','elettroforetico','esame','test','dosaggio','quantitativo','quantitativa','qualitativo','qualitativa','nelle','feci','sierico','sierica','siero','plasma','sangue','di','del','della','dei','delle','in','nel','su','e','met','metodo']);
  function examKey(name=''){
    const N=HealthExtractors.normalizeText||(x=>String(x).toLowerCase());
    let s=N(String(name||'')).replace(/\((?!striscia)[^)]*\)/g,' ').replace(/[^a-z0-9% ]+/g,' ').replace(/\s+/g,' ').trim();
    for(const [re,k] of EXAM_SYNONYMS)if(re.test(s))return k;
    s=s.replace(GENERIC_METHOD_RE,' ');
    const t=[...new Set(s.split(' ').filter(w=>w&&!EXAM_FILLER.has(w)))].sort();
    return t.join(' ');
  }
  function unifyParameters(rows=[]){
    const out=rows.map(r=>HBA1C_SOURCE_IDS.has(r.parameterId)?{...r,sourceParameterId:r.parameterId,parameterId:HBA1C_ID,parameterName:HBA1C_NAME}:r);
    // stesso esame con nomi diversi: una sola serie (vince il nome con piu' rilevazioni, a pari merito quello del catalogo)
    const byKey=new Map();
    for(const r of out){const k=examKey(r.parameterName);if(!k)continue;if(!byKey.has(k))byKey.set(k,new Map());const m=byKey.get(k);const e=m.get(r.parameterId)||{id:r.parameterId,name:r.parameterName,n:0,units:new Set()};e.n++;e.units.add(r.unitKey||'');m.set(r.parameterId,e);}
    const target=new Map();
    // si uniscono solo serie con almeno un'unita' in comune (stesso esame misurato allo stesso modo)
    for(const m of byKey.values()){if(m.size<2)continue;const best=[...m.values()].sort((a,b)=>b.n-a.n||(String(a.id).startsWith(GENERIC_PREFIX)?1:0)-(String(b.id).startsWith(GENERIC_PREFIX)?1:0))[0];for(const e of m.values())if(e.id!==best.id&&[...e.units].some(u=>best.units.has(u)))target.set(e.id,best);}
    return out.map(r=>{const t=target.get(r.parameterId);return t?{...r,sourceParameterId:r.parameterId,parameterId:t.id,parameterName:t.name}:r;});
  }
  function convertRangeWith(range,fn,unitLabel){
    if(!range)return null;
    const parsed=parseReference(range.raw||'');if(!parsed)return null;
    const lower=Number.isFinite(parsed.lower)?fn(parsed.lower):null,upper=Number.isFinite(parsed.upper)?fn(parsed.upper):null;
    let raw='';
    if(Number.isFinite(lower)&&Number.isFinite(upper))raw=`${fmt(lower)} - ${fmt(upper)} ${unitLabel}`;
    else if(Number.isFinite(upper))raw=`< ${fmt(upper)} ${unitLabel}`;
    else if(Number.isFinite(lower))raw=`> ${fmt(lower)} ${unitLabel}`;
    if(!raw)return null;
    const out={semanticRaw:range.semanticRaw||range.raw||'',raw,low:lower,high:upper};
    if(Number.isFinite(lower))out.min=lower;
    if(Number.isFinite(upper))out.max=upper;
    return out;
  }
  function labValueInOtherUnit(row={},unitKey='',expected=NaN){
    // Referto con entrambe le unita': si usa il valore scritto dal laboratorio,
    // se e' coerente con la conversione (tolleranza 0,3 % o 3 mmol/mol).
    const text=`${row.rawValue||''} | ${row.sourceLine||''}`;
    const re=unitKey==='%'?/(\d+(?:[.,]\d+)?)\s*%/g:unitKey==='mmol/mol'?/(\d+(?:[.,]\d+)?)\s*mmol\s*\/\s*mol/gi:null;
    if(!re)return null;
    const tol=unitKey==='%'?0.3:3;
    for(const m of text.matchAll(re)){const n=Number(m[1].replace(',','.'));if(Number.isFinite(n)&&(!Number.isFinite(expected)||Math.abs(n-expected)<=tol))return n;}
    return null;
  }
  function seriesFor(rows=[],parameterId='',unitKey=''){
    const own=rows.filter(r=>r.parameterId===parameterId&&r.unitKey===unitKey);
    const conv=UNIT_CONVERSIONS[parameterId];if(!conv)return own;
    const have=new Set(own.map(r=>`${r.documentId}|${r.clinicalDate||''}`));
    const extra=[];
    for(const r of rows){
      if(r.parameterId!==parameterId||r.unitKey===unitKey)continue;
      const fn=conv[r.unitKey]?.[unitKey];if(!fn)continue;
      const k=`${r.documentId}|${r.clinicalDate||''}`;if(have.has(k))continue;have.add(k);
      const fromLab=labValueInOtherUnit(r,unitKey,fn(r.value));
      const value=Number.isFinite(fromLab)?fromLab:fn(r.value);if(!Number.isFinite(value))continue;
      const label=displayUnit(unitKey);
      const range=convertRangeWith(r.range,fn,label);
      let status=r.status||'';
      if(range&&typeof HealthExtractors.statusFromRange==='function'){try{status=HealthExtractors.statusFromRange(value,range,'')||status;}catch{}}
      extra.push({...r,value,unitKey,unit:label,range,status,convertedFrom:Number.isFinite(fromLab)?null:{value:r.value,unit:r.unit}});
    }
    return [...own,...extra];
  }

  // Esami fuori catalogo: ogni valore numerico di un referto di laboratorio ha
  // il suo grafico, raggruppato per nome dell'esame (ripulito da metodo,
  // materiale e sigle) e per unita' di misura.
  const GENERIC_PREFIX='lab_';
  const GENERIC_JUNK_RE=/^(?:da\s*[-+]?\d|ore\b|fino\s+a\b|titolo\b|tutti\b|who\b|cmr\b|m\s*\^|grav|patologie\b|appartenente\b|attenzione\b|analisi\b|note?\b|commento|commenti\b|metodo\b|campione\b|valore\b|risultato\b|interpretazione\b|limite\b|cut\s*-?\s*off\b|fase\b|picco\b|medioluteinic|contracc|menopaus|gravidanz|post\s*-?menopaus|bambini\b|adulti\b|uomini\b|donne\b|maschi\b|femmine\b|eta\b|disbiosi\b|\(.*disbiosi)/;
  const GENERIC_METHOD_RE=/\b(?:icma|clia|ifma|hplc|eclia|feia|cap|cmia|elisa|ria|lc\s*-?\s*ms|siero|plasma|colorimetrico|enzimatico|immunologico|immunoturbidimetrico|turbidimetrico|chemiluminescenza|elettrochemiluminescenza|nefelometrico|nefelometria|tracciato\s+elettroforetico|elettroforesi\s+proteica|non\s+conformita(?:\s+e\s*\/?\s*o\s+osservazioni)?)\b/g;
  const GENERIC_SYNONYMS=[
    [/^(?:creatin\s*-?\s*fosfo\s*-?\s*chinasi|creatinfosfochinasi|creatinchinasi|cpk|ck)\b.*$/,'creatinchinasi','Creatinchinasi (CK)'],
    [/^proteina\s+c\s+reattiva\b.*$/,'proteina c reattiva','Proteina C reattiva (PCR)'],
    [/^(?:lattico\s+deidrogenasi|ldh)\b.*$/,'lattico deidrogenasi','Lattico deidrogenasi (LDH)'],
    [/^(?:fosfato\s+inorganico|fosforo|fosfatemia)\b.*$/,'fosforo','Fosforo'],
    [/^(?:folati|folato|acido\s+folico)\b.*$/,'folato','Folati'],
    [/^(?:cell(?:ule)?\.?\s+epiteliali\s+squamose)\b.*$/,'cellule epiteliali squamose','Cellule epiteliali squamose'],
    [/^(?:velocita\s+di\s+eritrosedimentazione|ves)\b.*$/,'ves','VES'],
    [/^(?:vol(?:ume)?\.?\s+piastrinico\s+medio|mpv)\b.*$/,'volume piastrinico medio','Volume piastrinico medio (MPV)'],
    [/^(?:proteine\s+totali)\b.*$/,'proteine totali','Proteine totali'],
    [/^rapporto\s+albumina\s*\/\s*globuline\b.*$/,'rapporto albumina globuline','Rapporto albumina/globuline'],
    [/^(?:attivita\s+protrombinica|pt\s+attivita)\b.*$/,'attivita protrombinica','Attività protrombinica'],
    [/^(?:pt\s+ratio|ratio\s+pt)\b.*$/,'pt ratio','PT ratio'],
    [/^attivita$/,'attivita protrombinica','Attività protrombinica'],
    [/^(?:sangue\s+occulto)\b.*$/,'sangue occulto','Sangue occulto nelle feci'],
    [/^(?:albumina\s*%?)$/,'albumina','Albumina'],
  ];
  function genericIdentity(rawName=''){
    const N=HealthExtractors.normalizeText||(x=>String(x).toLowerCase());
    let display=String(rawName||'').replace(/\s+/g,' ').trim();
    display=display.split(/\s+\.\s+/)[0].trim();
    display=display.replace(/\s+non\s+conformit[aà].*$/i,'').trim();
    display=display.replace(/\((?:met\.?|metodo)[^)]*\)/ig,' ').replace(/\s+/g,' ').trim();
    let key=N(display).replace(/[^a-z0-9%/ ]+/g,' ').replace(GENERIC_METHOD_RE,' ').replace(/\s+/g,' ').trim();
    // nome ripetuto ("Densita relativa Densita relativa")
    const half=key.split(' ');if(half.length%2===0){const h=half.length/2;if(half.slice(0,h).join(' ')===half.slice(h).join(' '))key=half.slice(0,h).join(' ');}
    key=key.replace(/\s*%$/,'').trim();
    // sigle tra parentesi e sigle finali non cambiano l'esame: "Prolattina (PRL)" = "Prolattina"
    {const k2=N(display).replace(/\([^)]*\)/g,' ').replace(/[^a-z0-9%/ ]+/g,' ').replace(GENERIC_METHOD_RE,' ').replace(/\s+/g,' ').replace(/\s*%$/,'').trim();if(k2.length>=3)key=k2;}
    // globuline: "Alfa 1 globuline" e "Globuline alfa 1" sono lo stesso esame
    let m=key.match(/^(?:globuline\s+)?(alfa|beta|gamma)\s*([12])?\s*(?:globuline)?$/);
    if(m&&/globulin/.test(key))return {key:`globuline ${m[1]}${m[2]?' '+m[2]:''}`,name:`Globuline ${m[1]}${m[2]?' '+m[2]:''}`};
    for(const [re,k,name] of GENERIC_SYNONYMS)if(re.test(key))return {key:k,name};
    const cleanDisplay=display.replace(/\s+(?:ICMA|CLIA|IFMA|HPLC|ECLIA|FEIA|CMIA|ELISA|Cap)\b/g,'').replace(/\s*%$/,'').replace(/\s+(?:siero|plasma|sangue|urine|feci)$/i,'').trim();
    return {key,name:cleanDisplay.charAt(0).toUpperCase()+cleanDisplay.slice(1)};
  }
  const GENERIC_UNIT_EQUIV={'eu/dl':['mg/dl','mg/dL'],'cellule/ul':['cellule/µl','cellule/µL'],'cellule/µl':['cellule/µl','cellule/µL'],'cell/µl':['cellule/µl','cellule/µL'],'/ul':['/µl','/µL'],'µg/l':['ng/ml','ng/mL'],'ug/l':['ng/ml','ng/mL'],'ng/ml':['ng/ml','ng/mL'],'ng/l':['pg/ml','pg/mL'],'pg/ml':['pg/ml','pg/mL'],'mg/l':['mg/l','mg/L'],'µg/ml':['mg/l','mg/L'],'mui/l':['mui/l','mUI/L'],'µui/ml':['mui/l','mUI/L'],'u/l':['u/l','U/L'],'ui/l':['u/l','U/L'],'mui/ml':['u/l','U/L'],'mm/h':['mm/h','mm/h'],'mm/ora':['mm/h','mm/h'],'mm/1h':['mm/h','mm/h']};
  function genericUnit(value={},raw={}){
    let u=String(value.unit||raw.unit||'').replace(/μ/g,'µ').replace(/\?(?=(?:g|l|mol)\b)/gi,'µ').trim();
    if(/^m\s*u\s*i\s*\/\s*ml\b|^mui\/ml\b/i.test(u))return {key:'mui/ml',label:'mUI/mL'};
    if(/^(?:(?:µ|micro)\s*u?i|u\s*ui|u\s*iu|µ\s*iu)\s*\/\s*ml\b/i.test(u))return {key:'mui/l',label:'mUI/L'};
    const cand=cleanUnit(u)||'';
    let key=canonicalUnit(cand||u);
    if(!cand){const first=u.split(/\s+/)[0]||'';key=/^[a-zµ%°/^.\d²³]+$/i.test(first)&&first.length<=14&&/[a-zµ%]/i.test(first)?canonicalUnit(first):'';}
    if(!key)return null;
    const eq=GENERIC_UNIT_EQUIV[key];if(eq)return {key:eq[0],label:eq[1]};
    return {key,label:displayUnit(key)||u};
  }
  function genericRow(v={},raw={},d={},sourceLine=''){
    if(raw?.graphEligible===false&&!/\d/.test(String(raw.rawValue??raw.value??'')))return {skip:'non numerico'};
    if(!(d.documentMode==='lab'||/esami\s+di\s+laboratorio/i.test(String(d.category||''))))return {skip:'documento non di soli esami'};
    const rawName=String(raw.parameterName||v.parameterName||raw.test||'').trim();
    const N=HealthExtractors.normalizeText||(x=>String(x).toLowerCase());
    const n=N(rawName);
    if(!n||GENERIC_JUNK_RE.test(n)||/formula\s+leucocitaria|emocromo\b|campione(?:\s+feci)?\s*\d*$/.test(n))return {skip:'riga di note o fasce'};
    if(typeof HealthExtractors.isContextualNonExamName==='function'&&HealthExtractors.isContextualNonExamName(rawName,sourceLine))return {skip:'riga di note o fasce'};
    const letters=(rawName.match(/[a-zà-ú]/gi)||[]).length;
    if(letters<3||letters/rawName.replace(/\s+/g,'').length<0.6)return {skip:'nome illeggibile'};
    const rawValue=String(v.rawValue??raw.rawValue??'').trim();
    // valore sotto o sopra soglia ("< 10"): resta nel grafico come punto vuoto alla soglia
    const censoredSign=raw?.censored||(/^[<>≤≥]/.test(rawValue)?rawValue[0].replace('≤','<').replace('≥','>'):'')||(censoredResult(v,raw,sourceLine,Number(v.value))?'<':'');
    const value=Number(v.value);if(!Number.isFinite(value))return {skip:'non numerico'};
    const id0=genericIdentity(rawName);if(!id0.key||id0.key.length<2)return {skip:'nome illeggibile'};
    let unit=genericUnit(v,raw);
    if(!unit){
      const hit=numberTokens(sourceLine).find(t=>Math.abs(t.value-value)<=Math.max(1e-9,Math.abs(value)*1e-9));
      if(hit){const after=sourceLine.slice(hit.end).replace(/^[\s*>]+/,'');const tok=(after.match(/^[a-zµ%°/^.\d²³]+/i)||[''])[0];if(tok&&/[\/%]|^(?:fl|pg|mmhg|ui|u|g|mg|ng|µg)$/i.test(tok)&&tok.length<=14&&!(tok==='%'&&/\b(?:inr|ratio|rapporto|indice)\b/.test(id0.key)))unit=genericUnit({unit:tok},{});}
    }
    const range=v.range||raw.range||null;const ref=parseReference(range?.raw||'');
    if(!unit){
      if(!(ref&&(Number.isFinite(ref.lower)||Number.isFinite(ref.upper)))&&!/\b(?:inr|ratio|rapporto|indice)\b/.test(id0.key))return {skip:'senza unita e senza riferimento'};
      unit={key:'adim',label:'senza unità'};
    }
    let status=v.status||raw.status||'';
    if(range&&typeof HealthExtractors.statusFromRange==='function'){try{status=HealthExtractors.statusFromRange(value,range,sourceLine)||status;}catch{}}
    const evidence={...v,value,sourceLine};
    // percentuale e valore assoluto dello stesso nome sono esami diversi (es. albumina g/dL e albumina % dell'elettroforesi)
    if(unit.key==='%'&&!/%|percent/.test(id0.key)){id0.key=`${id0.key} pct`;id0.name=`${id0.name} %`;}
    return {row:{...v,censored:censoredSign||'',parameterId:GENERIC_PREFIX+id0.key.replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,''),parameterName:id0.name,generic:true,value,range,status,unitKey:unit.key,unit:unit.label,documentId:d.id,clinicalDate:(raw?.sampleDate||v.sampleDate||d.clinicalDate),sampleTime:(raw?.sampleTime||v.sampleTime||''),documentDate:d.clinicalDate,dateUncertain:!!(raw?.sampleDateUncertain||v.sampleDateUncertain),needsReview:!!(raw?.needsReview||v.needsReview),reviewFlags:raw?.reviewFlags||v.reviewFlags||[],reviewKey:raw?.reviewKey||v.reviewKey||'',documentTitle:d.title,facility:d.facility||'',ocrConfidence:v.confidence||0,pageNumber:v.pageNumber||raw.pageNumber||null,sourceLine,_graphSourceQuality:graphSourceQuality(evidence,value),_graphSourceSupported:sourceSupportsResult(evidence,value)}};
  }

  function collect(documents=[],options={}) {
    const skip=typeof options.onSkip==='function'?options.onSkip:null;
    const rows=[]; const seen=new Set();
    for(const original of documents){
      if(!isEligibleDocument(original)){skip?.({doc:original,reason:'documento non di laboratorio'});continue;}
      // Stesse regole della lettura (esami delle urine, righe di interpretazione)
      // anche sui referti letti prima, senza modificarli.
      const d=typeof HealthExtractors.applyUrineAndBandRules==='function'&&Array.isArray(original?.labValues)?HealthExtractors.applyUrineAndBandRules({...original,labValues:original.labValues.map(v=>({...v})),qualitativeResults:(original.qualitativeResults||[]).map(q=>({...q})),technicalReviewRows:[...(original.technicalReviewRows||[])],tableRows:Array.isArray(original.tableRows)?original.tableRows.map(t=>({...t})):original.tableRows}):original;
      for(const raw of d.labValues||[]){
        if(raw?.graphEligible===false&&knownIds.has(HealthExtractors.canonicalizeLabValue(raw).parameterId)){skip?.({doc:d,raw,reason:'graphEligible false'});continue;}
        // identita' gia' decisa dalle regole di lettura (unita', riferimento, materiale): non si ricalcola
        let v=raw?.identityReason?{...raw}:HealthExtractors.canonicalizeLabValue(raw);
        if(CHART_VIRTUAL_PARAMS[raw?.parameterId]&&/^urine_/.test(raw.parameterId))v={...v,parameterId:raw.parameterId,parameterName:CHART_VIRTUAL_PARAMS[raw.parameterId].name,sample:'Urine'};
        // "Sangue" in mg/dL e' l'emoglobina nelle urine (striscia reattiva).
        if(/^custom/.test(String(v.parameterId||''))&&/^sangue$/.test((HealthExtractors.normalizeText||String)(String(raw.parameterName||'')).trim())&&/mg\s*\/\s*dl/i.test(`${raw.unit||''} ${raw.sourceLine||''}`))v={...v,parameterId:'urine_hemoglobin',parameterName:'Emoglobina urinaria',sample:'Urine'};
        // "Glicosuria" e' il glucosio nelle urine.
        if(/^custom/.test(String(v.parameterId||''))&&/^glicosuria\b/.test((HealthExtractors.normalizeText||String)(String(raw.parameterName||'')).trim()))v={...v,parameterId:'urine_glucose',parameterName:'Glucosio urinario',sample:'Urine'};
        // "Colesterolo" da solo e' il colesterolo totale.
        if(/^custom/.test(String(v.parameterId||''))&&!/\b(?:ldl|hdl)\b/i.test(String(raw.sourceLine||''))&&/^colesterolo(?:\s+totale)?$/.test((HealthExtractors.normalizeText||String)(String(raw.parameterName||'')).trim()))v=HealthExtractors.canonicalizeLabValue({...raw,parameterId:'chol_total',parameterName:'Colesterolo totale'});
        if(!Number.isFinite(Number(v.value))){skip?.({doc:d,raw,reason:'valore non numerico'});continue;}
        if(!plausibleParameterLabel(v,raw)){
          if(!knownIds.has(v.parameterId)&&!CHART_VIRTUAL_PARAMS[v.parameterId]){const g=genericRow(v,raw,d,String(v.sourceLine||raw.sourceLine||''));if(g.row){const key=[d.id,g.row.parameterId,g.row.unitKey,Number(g.row.value).toFixed(8),d.clinicalDate||'',g.row.pageNumber||''].join('|');if(!seen.has(key)){seen.add(key);rows.push(g.row);}continue;}}
          skip?.({doc:d,raw,reason:'nome non plausibile'});continue;
        }
        v=normalizeChartIdentity(v,raw,d);
        if(!knownIds.has(v.parameterId)&&!CHART_VIRTUAL_PARAMS[v.parameterId]){
          const g=genericRow(v,raw,d,String(v.sourceLine||raw.sourceLine||''));
          if(g.row){const key=[d.id,g.row.parameterId,g.row.unitKey,Number(g.row.value).toFixed(8),d.clinicalDate||'',g.row.pageNumber||''].join('|');if(seen.has(key)){skip?.({doc:d,raw,reason:'doppione'});continue;}seen.add(key);rows.push(g.row);}
          else skip?.({doc:d,raw,reason:'fuori catalogo: '+g.skip});
          continue;
        }
        const sourceLine=String(v.sourceLine||raw.sourceLine||'');
        if(NON_LAB_SOURCE_RE.test(sourceLine)||OCR_HEADER_MERGE_RE.test(sourceLine)||OCR_MIXED_HEMOGRAM_RE.test(sourceLine)||qualitativeResultLine(sourceLine,Number(v.value))||LONGITUDINAL_EXCLUSION_RE.test(sourceLine)){skip?.({doc:d,raw,reason:'riga sorgente esclusa'});continue;}
        let recoveredValue=countSourceValue(v.parameterId,v.value,sourceLine);
        const duplicated=repairDuplicatedRaw(v);
        if(Number.isFinite(duplicated))recoveredValue=duplicated;
        const unitInfo=normalizedChartUnit(v,raw,d);
        if(!unitInfo?.key){skip?.({doc:d,raw,reason:'unita non accettata'});continue;}
        const sourcedValue=measuredValueFromSource(sourceLine,unitInfo.key);
        if(Number.isFinite(sourcedValue))recoveredValue=sourcedValue;
        const censoredSign=raw?.censored||(censoredResult(v,raw,sourceLine,recoveredValue)?(/>/.test(String(raw?.rawValue||''))?'>':'<'):'');
        recoveredValue=referenceGuidedRepair(recoveredValue,v,unitInfo.key,sourceLine);
        // valore gia' corretto dalle regole di lettura (unita', virgola, riferimento): vale quello
        if(raw?.valueRepairedFromUnit||raw?.valueRepairedDecimal||raw?.valueRepairedFromReference)recoveredValue=Number(raw.value);
        // peso specifico scritto 1020 invece di 1,020
        if(v.parameterId==='urine_specific_gravity'&&recoveredValue>100&&recoveredValue<1100)recoveredValue=recoveredValue/1000;
        if(unitInfo.key==='%'&&(recoveredValue<0||recoveredValue>100)){skip?.({doc:d,raw,reason:'percentuale fuori 0-100'});continue;}
        // controllo finale: il punto deve essere un numero scritto nella riga del referto
        // (o un valore corretto e segnalato dalle regole di lettura)
        const proof=pointProof(recoveredValue,sourceLine,raw,v,d);
        if(!proof.ok){skip?.({doc:d,raw,reason:'punto non presente nel referto: '+proof.why});continue;}
        // esame non riconosciuto con certezza (unita' di un altro esame): resta nella scheda, non nel grafico
        if(raw?.identityMismatch){skip?.({doc:d,raw,reason:'identita incerta'});continue;}
        if(raw?.outOfScale){skip?.({doc:d,raw,reason:'valore impossibile per l esame'});continue;}
        if(d.complexClinicalContainer===true){
          // cartella clinica: senza data del prelievo il valore non entra nel grafico
          if(!raw?.sampleDate){skip?.({doc:d,raw,reason:'cartella: data del prelievo non trovata'});continue;}
          // testo libero (anamnesi, diario, parametri vitali): niente unita' ne' riferimento sulla riga
          if(sourceLine&&!/[a-zµ%]\s*\/\s*[a-zµ]|%|\bfl\b|\bpg\b|\d\s*[-–÷]\s*\d|fino\s*a|[<>≤≥]\s*\d/i.test(sourceLine)){skip?.({doc:d,raw,reason:'cartella: valore preso da testo libero'});continue;}
        }
        if(!plausibleCountValue(v.parameterId,recoveredValue)){skip?.({doc:d,raw,reason:'valore non plausibile'});continue;}
        const sourceEvidence={...v,value:recoveredValue,sourceLine,rawValue:Number.isFinite(duplicated)?String(duplicated):(v.rawValue??raw.rawValue)};
        const sourceSupported=sourceSupportsResult(sourceEvidence,recoveredValue);
        const sourceQuality=graphSourceQuality(sourceEvidence,recoveredValue);
        let converted={value:recoveredValue,unitKey:unitInfo.key,unit:unitInfo.label};
        if((v.parameterId==='vitamin_d_25oh'||v.parameterId==='vitamin_d')&&['µg/l','ug/l'].includes(unitInfo.key))converted={value:recoveredValue,unitKey:'ng/ml',unit:'ng/mL'};
        else if(v.parameterId==='vitamin_d_25oh'&&unitInfo.key==='ng/ml')converted={value:recoveredValue,unitKey:'ng/ml',unit:'ng/mL'};
        if(!CHART_VIRTUAL_PARAMS[v.parameterId]){
          const rawUnit=unitInfo.key;
          const standard=convert(v.parameterId,recoveredValue,rawUnit);
          if(!standard||!standard.unitKey){skip?.({doc:d,raw,reason:'conversione unita fallita'});continue;}
          converted=standard;
        }
        const key=[d.id,v.parameterId,converted.unitKey,Number(converted.value).toFixed(8),d.clinicalDate||'',v.pageNumber||''].join('|');
        if(seen.has(key)){skip?.({doc:d,raw,reason:'doppione'});continue;} seen.add(key);
        const sourceUnit=unitInfo.key;
        const convertedRange=CHART_VIRTUAL_PARAMS[v.parameterId]?(v.range||raw.range||null):convertReferenceRange(v.parameterId,v.range||raw.range||null,sourceUnit,converted.unitKey,converted.unit);
        let status=v.status||raw.status||'';
        if(raw?.statusFinal&&converted.unitKey===sourceUnit)status=raw.status;
        else if(typeof HealthExtractors.statusFromRange==='function'&&convertedRange&&Number.isFinite(Number(converted.value))){
          try{status=HealthExtractors.statusFromRange(Number(converted.value),convertedRange,sourceLine)||status;}catch{}
        }
        const row={...v,censored:censoredSign||'',value:converted.value,range:convertedRange,status,unitKey:converted.unitKey,unit:converted.unit,documentId:d.id,clinicalDate:(raw?.sampleDate||v.sampleDate||d.clinicalDate),sampleTime:(raw?.sampleTime||v.sampleTime||''),documentDate:d.clinicalDate,dateUncertain:!!(raw?.sampleDateUncertain||v.sampleDateUncertain),needsReview:!!(raw?.needsReview||v.needsReview),reviewFlags:raw?.reviewFlags||v.reviewFlags||[],reviewKey:raw?.reviewKey||v.reviewKey||'',documentTitle:d.title,facility:d.facility||'',ocrConfidence:v.confidence||0,pageNumber:v.pageNumber||raw.pageNumber||null,sourceLine};
        row._graphSourceQuality=sourceQuality;
        row._graphSourceSupported=sourceSupported;
        rows.push(row);
      }
    }
    // lo stesso risultato da due file uguali o da pagine ripetute conta una volta sola
    {const seenPoint=new Map();for(let i=rows.length-1;i>=0;i--){}const keep=[];
      const seenDay=new Map();
      for(const r of rows){const k=[r.parameterId,r.unitKey,Number(r.value).toFixed(6),r.clinicalDate||'',r.sampleTime||''].join('|');const prev=seenPoint.get(k);
        // tra documenti diversi l'orario non conta (copia dello stesso verbale con orari letti in modo diverso)
        const kd=[r.parameterId,r.unitKey,Number(r.value).toFixed(6),r.clinicalDate||''].join('|');const prevDay=seenDay.get(kd);
        if(!prev&&prevDay&&prevDay.documentId!==r.documentId){prevDay.otherSources=[...(prevDay.otherSources||[]),r.documentId];skip?.({docId:r.documentId,row:r,reason:'doppione tra documenti'});continue;}
        if(!prevDay)seenDay.set(kd,r);
        if(prev&&prev.documentId!==r.documentId){prev.otherSources=[...(prev.otherSources||[]),r.documentId];skip?.({docId:r.documentId,row:r,reason:'doppione tra documenti'});continue;}
        if(prev&&prev.documentId===r.documentId&&r.sampleTime){skip?.({docId:r.documentId,row:r,reason:'doppione nella cartella'});continue;}
        if(!prev)seenPoint.set(k,r);keep.push(r);}
      rows.length=0;rows.push(...keep);}
    // salto impossibile: stesso esame, meno di 48 ore, valore piu' che doppio o meno della meta'
    {const by=new Map();for(const r of rows){if(r.censored)continue;const k=`${r.parameterId}|${r.unitKey}`;if(!by.has(k))by.set(k,[]);by.get(k).push(r);}
      for(const list of by.values()){list.sort((a,b)=>pointTime(a)-pointTime(b));
        for(let i=1;i<list.length;i++){const a=list[i-1],b=list[i];const va=Number(a.value),vb=Number(b.value);if(!(va>0&&vb>0))continue;
          const dt=pointTime(b)-pointTime(a);if(!(dt>=0&&dt<48*3600e3))continue;const ratio=Math.max(va,vb)/Math.min(va,vb);
          const lim=STABLE_JUMP[String(a.parameterId).replace(/^lab_/,'')];if(!lim)continue;
          if(ratio>lim){for(const r of [a,b]){r.needsReview=true;r.jumpWarning=`valore ${ratio>=3?'molto ':''}diverso da un altro dello stesso esame a meno di 48 ore`;}}}}}
    if(skip){const kept=new Set(filterWeakOutliers(suppressWeakDuplicateRows(rows)));for(const r of rows)if(!kept.has(r))skip({docId:r.documentId,row:r,reason:'filtro anomalie/doppioni'});}
    return unifyParameters(filterWeakOutliers(suppressWeakDuplicateRows(rows)).map(r=>{const x={...r};delete x._graphSourceQuality;delete x._graphSourceSupported;return x;}));
  }

  function groupParameters(rows=[]) {
    const map=new Map();
    for(const r of rows){
      if(!map.has(r.parameterId))map.set(r.parameterId,{id:r.parameterId,name:r.parameterName,count:0,datedCount:0,unitMap:new Map()});
      const item=map.get(r.parameterId);item.count++;if(r.clinicalDate)item.datedCount++;
      const uk=r.unitKey;const unit=item.unitMap.get(uk)||{key:uk,label:r.unit,count:0};unit.count++;item.unitMap.set(uk,unit);
    }
    for(const item of map.values()){
      const conv=UNIT_CONVERSIONS[item.id];if(!conv)continue;
      // Ogni unita' mostra tutte le rilevazioni (alcune convertite): conteggi coerenti.
      for(const from of Object.keys(conv))for(const to of Object.keys(conv[from]))if(item.unitMap.has(from)&&!item.unitMap.has(to))item.unitMap.set(to,{key:to,label:displayUnit(to),count:0,own:0});
      for(const u of item.unitMap.values()){u.own=rows.filter(r=>r.parameterId===item.id&&r.unitKey===u.key).length;u.count=seriesFor(rows,item.id,u.key).length;}
      item.count=Math.max(...[...item.unitMap.values()].map(u=>u.count));
      item.datedCount=Math.min(item.datedCount,item.count);
    }
    return [...map.values()].filter(x=>x.datedCount>0).map(x=>({id:x.id,name:x.name,count:x.count,datedCount:x.datedCount,units:[...x.unitMap.values()].sort((a,b)=>b.count-a.count||(b.own||0)-(a.own||0)).map(u=>({key:u.key,label:u.label,count:u.count}))})).sort((a,b)=>a.name.localeCompare(b.name));
  }

  function parseReference(raw='') {
    const original=String(raw||'').trim();
    if(!original)return null;
    const text=original.replace(/,/g,'.').replace(/[–—]/g,'-').replace(/≤/g,'<=').replace(/≥/g,'>=').replace(/\s+/g,' ');
    let m=text.match(/(-?\d+(?:\.\d+)?)\s*(?:-|a|fino\s+a)\s*(-?\d+(?:\.\d+)?)/i);
    if(m){const lower=Number(m[1]),upper=Number(m[2]);if(Number.isFinite(lower)&&Number.isFinite(upper))return {raw:original,lower:Math.min(lower,upper),upper:Math.max(lower,upper),label:`Intervallo ${original}`};}
    m=text.match(/(?:<|<=|inferiore\s+a|fino\s+a)\s*(-?\d+(?:\.\d+)?)/i);
    if(m){const upper=Number(m[1]);if(Number.isFinite(upper))return {raw:original,upper,label:`Limite superiore ${original}`};}
    m=text.match(/(?:>|>=|superiore\s+a)\s*(-?\d+(?:\.\d+)?)/i);
    if(m){const lower=Number(m[1]);if(Number.isFinite(lower))return {raw:original,lower,label:`Limite inferiore ${original}`};}
    return {raw:original,label:`Riferimento ${original}`};
  }

  function referenceForSeries(series=[]) {
    const dated=[...series].filter(x=>x.clinicalDate&&x.range?.raw).sort((a,b)=>b.clinicalDate.localeCompare(a.clinicalDate));
    for(const item of dated){const parsed=parseReference(item.range.raw);if(parsed)return {...parsed,date:item.clinicalDate};}
    const any=series.find(x=>x.range?.raw);return any?parseReference(any.range.raw):null;
  }

  function tickDates(minX,maxX,maxTicks=18,exact=false) {
    const dayMs=86400000;
    if(exact&&(maxX-minX)<dayMs*2.5){
      // finestra di poche ore o giorni: tacche orarie
      const wanted=Math.max(2,Math.min(14,Number(maxTicks)||12));const spanH=(maxX-minX)/3600000;
      const step=[1,2,3,4,6,12,24].find(h=>spanH/h<=wanted)||24;const ticks=[];
      const t0=new Date(minX);t0.setMinutes(0,0,0);let t=t0.getTime();while(new Date(t).getHours()%step)t+=3600000;
      for(;t<=maxX;t+=step*3600000)if(t>=minX)ticks.push(t);
      return {ticks,mode:'hour',domainMin:minX,domainMax:maxX};
    }
    const spanDays=Math.max(1,(maxX-minX)/dayMs);
    const wanted=Math.max(2,Math.min(20,Number(maxTicks)||18));
    const ticks=[];let mode='day',domainMin=minX,domainMax=maxX;
    const minDate=new Date(minX),maxDate=new Date(maxX);
    const add=t=>{if(Number.isFinite(t)&&t>=domainMin-1&&t<=domainMax+1&&!ticks.some(x=>Math.abs(x-t)<3600000))ticks.push(t);};
    const niceStep=(raw,choices)=>choices.find(v=>v>=raw)||Math.ceil(raw);

    if(spanDays>=900){
      mode='year';
      const y0=minDate.getFullYear(),y1=maxDate.getFullYear();
      domainMin=new Date(y0,0,1,12,0,0).getTime();
      domainMax=new Date(y1+1,0,1,12,0,0).getTime();
      const years=Math.max(1,y1-y0+1);
      const step=niceStep(years/Math.max(1,wanted-1),[1,2,3,5,10,20,25,50]);
      for(let y=y0;y<=y1;y+=step)add(new Date(y,0,1,12,0,0).getTime());
      if(!ticks.length||new Date(ticks.at(-1)).getFullYear()!==y1)add(new Date(y1,0,1,12,0,0).getTime());
    }else if(spanDays>=75){
      mode='month';
      const monthIndex=d=>d.getFullYear()*12+d.getMonth();
      const m0=monthIndex(minDate),m1=monthIndex(maxDate);
      domainMin=new Date(Math.floor(m0/12),m0%12,1,12,0,0).getTime();
      const after=m1+1;domainMax=new Date(Math.floor(after/12),after%12,1,12,0,0).getTime();
      const months=Math.max(1,m1-m0+1);
      const step=niceStep(months/Math.max(1,wanted-1),[1,2,3,4,6,12,18,24]);
      for(let m=m0;m<=m1;m+=step)add(new Date(Math.floor(m/12),m%12,1,12,0,0).getTime());
      if(!ticks.length||new Date(ticks.at(-1)).getMonth()!==maxDate.getMonth()||new Date(ticks.at(-1)).getFullYear()!==maxDate.getFullYear())add(new Date(maxDate.getFullYear(),maxDate.getMonth(),1,12,0,0).getTime());
    }else{
      mode='day';
      const d0=new Date(minX);d0.setHours(12,0,0,0);
      const d1=new Date(maxX);d1.setHours(12,0,0,0);
      domainMin=d0.getTime();
      domainMax=d1.getTime();
      if(domainMax<=domainMin)domainMax=domainMin+dayMs;
      const ideal=spanDays/Math.max(1,wanted-1);
      const stepDays=niceStep(ideal,[1,2,3,4,5,7,10,14,21,30]);
      for(let t=domainMin;t<=domainMax+1;t+=stepDays*dayMs)add(t);
      if(!ticks.length||Math.abs(ticks.at(-1)-domainMax)>dayMs*.5)add(domainMax);
    }

    ticks.sort((a,b)=>a-b);
    if(exact){domainMin=minX;domainMax=maxX;for(let i=ticks.length-1;i>=0;i--)if(ticks[i]<minX||ticks[i]>maxX)ticks.splice(i,1);}
    const seen=new Set();
    const unique=ticks.filter(t=>{const label=tickLabel(t,mode);if(seen.has(label))return false;seen.add(label);return true;});
    return {ticks:unique.slice(0,wanted+2),mode,domainMin,domainMax};
  }

  function tickLabel(timestamp,mode='day') {
    const d=new Date(timestamp);
    if(mode==='hour')return new Intl.DateTimeFormat('it-IT',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(d).replace(',','');
    if(mode==='year')return String(d.getFullYear());
    if(mode==='month')return new Intl.DateTimeFormat('it-IT',{month:'short',year:'2-digit'}).format(d).replace('.','');
    return new Intl.DateTimeFormat('it-IT',{day:'2-digit',month:'2-digit',year:'2-digit'}).format(d);
  }

  function estimatedAxisTextWidth(text='') {
    return [...String(text)].reduce((w,ch)=>w+((ch===','||ch==='.')?3.6:(ch==='-'?4.4:6.25)),0);
  }

  function yAxisGeometry(labels=[],baseLeft=78) {
    const titleX=18,titleHalfWidth=6,desiredGap=14,tickInset=12;
    const maxTickWidth=Math.max(0,...labels.map(estimatedAxisTextWidth));
    const left=Math.max(baseLeft,Math.ceil(titleX+titleHalfWidth+desiredGap+maxTickWidth+tickInset));
    return {left,titleX};
  }

  // Su schermi stretti il grafico si disegna alla larghezza reale, cosi' testi e punti restano leggibili.
  function chartSize(compact=false){
    let w=960;try{const vw=Math.min(window.innerWidth||960,document.documentElement.clientWidth||960);if(vw<1000)w=Math.max(340,Math.min(960,Math.round(vw-40)));}catch(_e){}
    const narrow=w<960;return {width:w,height:narrow?Math.round(Math.max(300,Math.min(compact?330:410,w*0.82))):(compact?330:410),narrow};
  }
  let clipSeq=0;
  function pointTime(x={}){const t=/^\d{1,2}:\d{2}$/.test(String(x.sampleTime||''))?String(x.sampleTime).padStart(5,'0'):'12:00';const v=new Date(`${x.clinicalDate}T${t}:00`).getTime();return Number.isFinite(v)?v:new Date(`${x.clinicalDate}T12:00:00`).getTime();}
  // tacche dell'asse dei valori su numeri tondi (1, 2, 2,5, 5 x 10^n)
  function niceTicks(min,max,count=5){
    if(!(max>min)){const d=Math.abs(max)||1;min-=d*.1;max+=d*.1;}
    const raw=(max-min)/count,mag=Math.pow(10,Math.floor(Math.log10(raw))),f=raw/mag;
    const step=(f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*mag;
    const lo=Math.floor(min/step+1e-9)*step,hi=Math.ceil(max/step-1e-9)*step;const ticks=[];
    for(let v=lo;v<=hi+step*1e-6&&ticks.length<20;v+=step)ticks.push(Math.round(v/step)*step);
    return {min:lo,max:hi,ticks:ticks.map(v=>Number(v.toPrecision(12)))};
  }

  function svg(series=[],opts={}) {
    const size=chartSize(false),width=size.width,height=size.height;
    const valid=series.filter(x=>x.clinicalDate&&Number.isFinite(Number(x.value))).map(x=>({x,t:pointTime(x)})).sort((a,b)=>a.t-b.t).map(o=>o.x);
    if(!valid.length)return '<div class="notice">Non ci sono valori validi e datati per questo grafico.</div>';
    const dates=valid.map(pointTime);
    const vals=valid.map(x=>Number(x.value));
    const reference=referenceForSeries(valid);
    const referenceValues=[reference?.lower,reference?.upper].filter(Number.isFinite);
    const view=opts.view&&Number.isFinite(opts.view.from)&&Number.isFinite(opts.view.to)&&opts.view.to>opts.view.from?opts.view:null;
    let minX=Math.min(...dates),maxX=Math.max(...dates);if(minX===maxX){minX-=86400000*15;maxX+=86400000*15;}
    if(view){minX=view.from;maxX=view.to;}
    const timeAxis=tickDates(minX,maxX,size.narrow?Math.max(4,Math.round(width/80)):18,!!view);const plotMinX=timeAxis.domainMin??minX,plotMaxX=timeAxis.domainMax??maxX;
    const inWin=view?vals.filter((v,i)=>dates[i]>=plotMinX&&dates[i]<=plotMaxX):vals;const yVals=inWin.length?inWin:vals;
    let minY=Math.min(...yVals,...referenceValues),maxY=Math.max(...yVals,...referenceValues);const span=maxY-minY;const margin=(span||Math.max(1,Math.abs(maxY)*0.08))*0.18;minY-=margin;maxY+=margin;
    const nice=niceTicks(minY,maxY,5);minY=nice.min;maxY=nice.max;
    const yTickValues=nice.ticks.slice().reverse();
    const yTickLabels=yTickValues.map(fmt);
    const axisGeometry=yAxisGeometry(yTickLabels,78);
    const pad={l:axisGeometry.left,r:24,t:24,b:98};
    const x=t=>pad.l+(t-plotMinX)/(plotMaxX-plotMinX)*(width-pad.l-pad.r);const y=v=>pad.t+(maxY-v)/(maxY-minY)*(height-pad.t-pad.b);
    let grid='';for(let i=0;i<yTickValues.length;i++){const yy=y(yTickValues[i]);grid+=`<line x1="${pad.l}" y1="${yy}" x2="${width-pad.r}" y2="${yy}" class="chart-grid"/><text x="${pad.l-12}" y="${yy+4}" text-anchor="end" class="chart-axis-label chart-y-tick-label">${esc(yTickLabels[i])}</text>`;}
    const points=valid.map((d,i)=>`${x(dates[i])},${y(vals[i])}`).join(' ');
    const clipId=`chartclip${++clipSeq}`;
    const clip=`<clipPath id="${clipId}"><rect x="${pad.l-6}" y="${pad.t-6}" width="${width-pad.l-pad.r+12}" height="${height-pad.t-pad.b+12}"/></clipPath>`;
    const line=valid.length>1?`<polyline points="${points}" class="chart-line" clip-path="url(#${clipId})"/>`:'';
    const circles=valid.map((d,i)=>{const details=[`${dateLabel(d.clinicalDate)}: ${d.censored?d.censored+' ':''}${fmt(d.value)} ${d.unit||''}`,d.censored?(d.censored==='<'?'Sotto la soglia misurabile':'Sopra la soglia misurabile'):'',d.range?.raw?`Riferimento: ${d.range.raw}`:'',d.status?`Stato: ${d.status}`:'',d.documentTitle?`Referto: ${d.documentTitle}`:'',d.pageNumber?`Pagina: ${d.pageNumber}`:'',d.sampleTime?`Ora prelievo: ${d.sampleTime}`:'',d.needsReview?`Da verificare: ${[...(d.reviewFlags||[]).map(f=>f.text),d.jumpWarning||''].filter(Boolean).join('; ')}`:''].filter(Boolean).join(' · ');if(view&&(dates[i]<plotMinX||dates[i]>plotMaxX))return '';return `<g class="chart-point${d.needsReview?' chart-point-review':''}${d.censored?' chart-point-censored':''}" role="button" tabindex="0" data-doc-id="${esc(d.documentId)}" data-source-page="${esc(d.pageNumber||'')}" data-gkey="${esc(d._gkey||'')}" data-t="${dates[i]}" aria-label="${esc(details)}"><circle cx="${x(dates[i])}" cy="${y(vals[i])}" r="4"/><title>${esc(details)}</title></g>`;}).join('');
    const {ticks,mode}=timeAxis;
    const labels=ticks.map((t,i)=>`<g class="chart-x-tick tick-mod-${i%4}${i===ticks.length-1?' chart-x-tick-last':''}"><line x1="${x(t)}" y1="${height-pad.b}" x2="${x(t)}" y2="${height-pad.b+6}" class="chart-axis"/><text transform="translate(${x(t)-2} ${height-pad.b+18}) rotate(-40)" text-anchor="end" class="chart-axis-label chart-date-label">${esc(tickLabel(t,mode))}</text></g>`).join('');
    let refLines='';
    if(Number.isFinite(reference?.lower)&&reference.lower>=minY&&reference.lower<=maxY)refLines+=`<line x1="${pad.l}" y1="${y(reference.lower)}" x2="${width-pad.r}" y2="${y(reference.lower)}" class="chart-reference-line"/>`;
    if(Number.isFinite(reference?.upper)&&reference.upper!==reference.lower&&reference.upper>=minY&&reference.upper<=maxY)refLines+=`<line x1="${pad.l}" y1="${y(reference.upper)}" x2="${width-pad.r}" y2="${y(reference.upper)}" class="chart-reference-line"/>`;
    const legend=reference?`<div class="chart-reference-legend"><span class="chart-reference-key" aria-hidden="true"></span><div><strong>${esc(reference.label)}</strong>${reference.date?`<small>Valore di riferimento ricavato dal referto del ${esc(dateLabel(reference.date))}</small>`:''}</div></div>`:`<div class="chart-reference-legend muted"><div><strong>Valore di riferimento non disponibile</strong><small>Il referto non contiene un intervallo numerico interpretabile.</small></div></div>`;
    const fullMin=Math.min(...dates),fullMax=Math.max(...dates);
    return `<div class="chart-visual"><svg class="health-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Grafico andamento storico" data-x0="${plotMinX}" data-x1="${plotMaxX}" data-pl="${pad.l}" data-pr="${pad.r}" data-w="${width}" data-full0="${fullMin}" data-full1="${fullMax}">${clip}${grid}${refLines}<line x1="${pad.l}" y1="${height-pad.b}" x2="${width-pad.r}" y2="${height-pad.b}" class="chart-axis"/>${line}<g clip-path="url(#${clipId})">${circles}</g>${labels}<text x="${width/2}" y="${height-12}" text-anchor="middle" class="chart-axis-title">Data clinica</text><text transform="translate(${axisGeometry.titleX} ${height/2}) rotate(-90)" text-anchor="middle" class="chart-axis-title chart-y-axis-title">${esc(opts.unit||'Valore')}</text></svg></div>${legend}${valid.some(d=>d.needsReview)?'<p class="chart-review-legend"><span class="chart-review-dot"></span>Punto arancione tratteggiato: valore da verificare</p>':''}`;
  }


  // Grafico ingrandibile: pulsanti + / - / 100%, rotellina, due dita, trascinamento,
  // doppio clic su un punto per vedere tutte le rilevazioni di quel giorno.
  function touchUi(){try{return window.matchMedia('(pointer: coarse)').matches;}catch(_){return false;}}
  function attachZoom(host,series=[],opts={}){
    if(!host)return;
    const DAY=86400000,HOUR=3600000;
    host.innerHTML=`<div class="chart-zoom-bar" role="toolbar" aria-label="Ingrandimento del grafico"><button type="button" class="chart-zoom-btn" data-zoom="in" title="Ingrandisci" aria-label="Ingrandisci">+</button><button type="button" class="chart-zoom-btn" data-zoom="out" title="Riduci" aria-label="Riduci">−</button><button type="button" class="chart-zoom-btn chart-zoom-reset" data-zoom="reset" title="Torna alla vista completa">100%</button><span class="chart-zoom-hint">${touchUi()?'Due dita per ingrandire, un dito per spostarti, doppio tocco su un punto per vedere il suo giorno':'Rotellina per ingrandire, trascina per spostarti, doppio clic su un punto per vedere il suo giorno'}</span></div><div class="chart-zoom-area"></div><p class="chart-zoom-window" hidden></p>`;
    const area=host.querySelector('.chart-zoom-area'),info=host.querySelector('.chart-zoom-window');
    let view=null,raf=0;
    const geo=()=>{const el=area.querySelector('svg.health-chart');if(!el)return null;const d=el.dataset,r=el.getBoundingClientRect(),w=Number(d.w),pl=Number(d.pl),pr=Number(d.pr);const scale=r.width/w;return {x0:Number(d.x0),x1:Number(d.x1),f0:Number(d.full0),f1:Number(d.full1),left:r.left+pl*scale,width:(w-pl-pr)*scale};};
    const full=()=>{const g=geo();if(!g)return null;const pad=Math.max((g.f1-g.f0)*0.03,DAY);return {from:g.f0-pad,to:g.f1+pad};};
    let fullRange=null;
    const fmtT=t=>new Intl.DateTimeFormat('it-IT',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(t)).replace(',','');
    const render=()=>{raf=0;area.innerHTML=svg(series,{...opts,view});
      if(view){const n=series.filter(r=>{const t=pointTime(r);return r.clinicalDate&&t>=view.from&&t<=view.to;}).length;info.hidden=false;info.textContent=`Periodo visibile: dal ${fmtT(view.from)} al ${fmtT(view.to)} · ${n} rilevazion${n===1?'e':'i'}`;}
      else info.hidden=true;
      host.classList.toggle('chart-zoomed',!!view);opts.onRender?.(area);};
    const schedule=()=>{if(!raf)raf=requestAnimationFrame(render);};
    const setView=(from,to)=>{
      if(!fullRange)fullRange=full();if(!fullRange)return;
      const fullSpan=fullRange.to-fullRange.from;let span=Math.max(HOUR,to-from);
      if(span>=fullSpan*0.98){view=null;schedule();return;}
      if(from<fullRange.from){from=fullRange.from;}if(from+span>fullRange.to)from=fullRange.to-span;
      view={from,to:from+span};schedule();
    };
    const zoomAt=(factor,centerT)=>{const g=geo();if(!g)return;const c=Number.isFinite(centerT)?centerT:(g.x0+g.x1)/2;setView(c-(c-g.x0)*factor,c+(g.x1-c)*factor);};
    const timeAt=clientX=>{const g=geo();if(!g||g.width<=0)return NaN;return g.x0+(clientX-g.left)/g.width*(g.x1-g.x0);};
    host.querySelector('.chart-zoom-bar').addEventListener('click',e=>{const b=e.target.closest('[data-zoom]');if(!b)return;
      if(b.dataset.zoom==='in')zoomAt(0.5);else if(b.dataset.zoom==='out')zoomAt(2);else{view=null;schedule();}});
    area.addEventListener('wheel',e=>{if(!area.querySelector('svg.health-chart'))return;e.preventDefault();zoomAt(e.deltaY<0?0.8:1.25,timeAt(e.clientX));},{passive:false});
    const pts=new Map();let drag=null,pinch=null,moved=false;
    area.addEventListener('pointerdown',e=>{if(e.button>0)return;if(e.isPrimary){pts.clear();pinch=null;drag=null;}pts.set(e.pointerId,{x:e.clientX,y:e.clientY});moved=false;
      const g=geo();if(!g)return;
      if(pts.size===1)drag={x:e.clientX,x0:g.x0,x1:g.x1,w:g.width};
      if(pts.size===2){const [a,b]=[...pts.values()];pinch={d:Math.abs(a.x-b.x)||1,c:timeAt((a.x+b.x)/2),x0:g.x0,x1:g.x1};drag=null;}
    });
    area.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(pinch&&pts.size>=2){const [a,b]=[...pts.values()];const d=Math.abs(a.x-b.x)||1;const f=pinch.d/d;moved=true;setView(pinch.c-(pinch.c-pinch.x0)*f,pinch.c+(pinch.x1-pinch.c)*f);return;}
      if(drag&&view){const dx=e.clientX-drag.x;if(Math.abs(dx)>3){moved=true;try{area.setPointerCapture(e.pointerId);}catch(_){}}if(!moved)return;const dt=-dx/drag.w*(drag.x1-drag.x0);setView(drag.x0+dt,drag.x1+dt);}
    });
    const end=e=>{pts.delete(e.pointerId);if(pts.size<2)pinch=null;if(!pts.size)drag=null;};
    area.addEventListener('pointerup',end);area.addEventListener('pointercancel',end);area.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')end(e);});
    area.addEventListener('click',e=>{if(moved){e.preventDefault();e.stopPropagation();moved=false;return;}const p=e.target.closest('.chart-point');if(p&&opts.onPointClick)opts.onPointClick(p.dataset.gkey||'',p);},true);
    area.addEventListener('dblclick',e=>{const p=e.target.closest('.chart-point');let t=p?Number(p.dataset.t):timeAt(e.clientX);if(!Number.isFinite(t))return;e.preventDefault();
      if(p){const d=new Date(t);d.setHours(0,0,0,0);setView(d.getTime()-HOUR,d.getTime()+DAY+HOUR);}else zoomAt(0.5,t);});
    render();fullRange=full();
    return {reset(){view=null;render();},zoomIn(){zoomAt(0.5);},zoomOut(){zoomAt(2);},get view(){return view;}};
  }

  // Esami con risultato a parole: raccolta per esame e grafico a corsie
  // (Positivo / Presente in alto, Negativo / Assente in basso, altri risultati in mezzo).
  function collectQualitative(documents=[]){
    const groups=new Map();const seenQ=new Map();
    for(const original of documents){
      if(!original||original.deletedAt)continue;
      if(!isEligibleDocument(original)&&original.complexClinicalContainer!==true)continue;
      const d=typeof HealthExtractors.applyUrineAndBandRules==='function'?HealthExtractors.applyUrineAndBandRules({...original,labValues:(original.labValues||[]).map(v=>({...v})),qualitativeResults:original.qualitativeResults.map(q=>({...q})),technicalReviewRows:[...(original.technicalReviewRows||[])]}):original;
      for(const q of d.qualitativeResults||[]){
        const name0=String(q.test||'').trim();const date=q.sampleDate||d.clinicalDate;if(!name0||!date||!q.result||q.preAnalytic)continue;
        // note, commenti e codici non sono esami
        if(/^(?:note?|commenti?|osservazioni|cmr|metodo|interpretazione|non conformit)/i.test(name0))continue;
        // lo stesso risultato da due file uguali o da copie della stessa pagina conta una volta sola
        {const kq=`${name0.toLowerCase()}|${date}|${String(q.result).toLowerCase()}`;const pd=seenQ.get(kq);if(pd&&pd!==d.id)continue;seenQ.set(kq,d.id);}
        if(d.complexClinicalContainer===true&&!q.sampleDate)continue;
        // il numero del campione e' una serie dello stesso esame, non un esame diverso
        const camp=name0.match(/^(.*?)[\s,.(-]*campione\s*(\d+)\)?\s*$/i);const name=camp?camp[1].trim():name0;
        const ek=examKey(name)||name.toLowerCase();
        const id='qual:'+ek.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'');
        if(!groups.has(id))groups.set(id,{id,name,examKey:ek,rows:[],qualitative:true,names:new Map()});
        {const g=groups.get(id);g.names.set(name,(g.names.get(name)||0)+1);}
        groups.get(id).rows.push({parameterId:id,parameterName:name,sampleLabel:camp?`campione ${camp[2]}`:'',documentId:d.id,documentTitle:d.title||d.originalName||'',clinicalDate:date,sampleTime:q.sampleTime||'',result:String(q.result),reference:q.reference||'',status:q.status||'',family:q.resultFamily||'altro',pageNumber:q.pageNumber||0,pageTotal:Number(d.ocrProcessedPages||d.pageCount)||(Array.isArray(d.ocrPageData)?d.ocrPageData.length:0)||0,sourceLine:q.sourceLine||''});
      }
    }
    return [...groups.values()].map(g=>{const name=[...g.names.entries()].sort((a,b)=>b[1]-a[1])[0][0];const {names,...rest}=g;return {...rest,name,count:g.rows.length,datedCount:g.rows.length};}).sort((a,b)=>a.name.localeCompare(b.name,'it'));
  }
  function qualitativeSvg(rows=[],opts={}){
    const valid=rows.filter(r=>r.clinicalDate).map(r=>({r,t:pointTime(r)})).sort((a,b)=>a.t-b.t);
    if(!valid.length)return '<div class="notice">Non ci sono risultati datati per questo esame.</div>';
    const hasOther=valid.some(x=>x.r.family!=='neg'&&x.r.family!=='pos');
    const lanes=[{k:'pos',label:'Positivo / Presente'},...(hasOther?[{k:'altro',label:'Altro risultato'}]:[]),{k:'neg',label:'Negativo / Assente'}];
    const width=560,laneH=54,pad={l:128,r:16,t:14,b:40},height=pad.t+pad.b+laneH*lanes.length;
    let x0=valid[0].t,x1=valid[valid.length-1].t;if(x0===x1){x0-=86400000*30;x1+=86400000*30;}else{const m=(x1-x0)*0.04;x0-=m;x1+=m;}
    const x=t=>pad.l+(t-x0)/(x1-x0)*(width-pad.l-pad.r);const laneY=k=>pad.t+laneH*lanes.findIndex(l=>l.k===(k==='neg'||k==='pos'?k:'altro'))+laneH/2;
    const ticks=tickDates(x0,x1,8);
    let grid=lanes.map(l=>`<line x1="${pad.l}" x2="${width-pad.r}" y1="${laneY(l.k)}" y2="${laneY(l.k)}" class="chart-grid"/><text x="${pad.l-10}" y="${laneY(l.k)+4}" text-anchor="end" class="chart-axis-label qual-lane-${l.k}">${esc(l.label)}</text>`).join('');
    grid+=ticks.ticks.filter(t=>t>=x0&&t<=x1).map(t=>`<text x="${x(t)}" y="${height-pad.b+22}" text-anchor="middle" class="chart-axis-label">${esc(tickLabel(t,ticks.mode))}</text>`).join('');
    const line=valid.length>1?`<polyline class="chart-line qual-line" points="${valid.map(v=>`${x(v.t)},${laneY(v.r.family)}`).join(' ')}"/>`:'';
    const pts=valid.map(v=>{const r=v.r;const tip=`${dateLabel(r.clinicalDate)}${r.sampleTime?' '+r.sampleTime:''}: ${r.result}${r.reference?` (riferimento ${r.reference})`:''}${r.status?` · ${r.status}`:''}`;return `<g class="chart-point qual-point qual-${esc(r.family)}" role="button" tabindex="0" data-gkey="${esc(r._gkey||'')}" data-doc-id="${esc(r.documentId)}" aria-label="${esc(tip)}"><circle cx="${x(v.t)}" cy="${laneY(r.family)}" r="6"/><title>${esc(tip)}</title></g>`;}).join('');
    return `<div class="chart-visual"><svg class="health-chart qual-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(opts.title||'Andamento del risultato')}">${grid}${line}${pts}</svg></div>`;
  }

  function timelineSvg(seriesList=[],opts={}) {
    const compact=Boolean(opts.compact);const size=chartSize(compact),width=size.width,height=size.height;
    const normalized=(seriesList||[]).map((s,index)=>({
      name:s.name||`Serie ${index+1}`,unit:s.unit||opts.unit||'',className:s.className||`monitor-series-${index%5}`,
      points:(s.points||[]).filter(x=>x.date&&Number.isFinite(Number(x.value))).map(x=>({...x,value:Number(x.value)})).sort((a,b)=>a.date.localeCompare(b.date))
    })).filter(s=>s.points.length);
    const all=normalized.flatMap(s=>s.points.map(p=>({...p,series:s})));if(!all.length)return '<div class="notice">Non ci sono valori validi e datati per questo grafico.</div>';
    const dates=all.map(x=>new Date(`${x.date}T${x.time||'12:00'}:00`).getTime());const vals=all.map(x=>Number(x.value));
    let minX=Math.min(...dates),maxX=Math.max(...dates);if(minX===maxX){minX-=86400000*15;maxX+=86400000*15;}
    const timeAxis=tickDates(minX,maxX,size.narrow?Math.max(4,Math.round(width/80)):(compact?14:18));const plotMinX=timeAxis.domainMin??minX,plotMaxX=timeAxis.domainMax??maxX;
    const refs=(opts.references||[]).filter(r=>Number.isFinite(Number(r.value))).map(r=>Number(r.value));
    let minY=Math.min(...vals,...refs),maxY=Math.max(...vals,...refs);const span=maxY-minY;const margin=(span||Math.max(1,Math.abs(maxY)*.08))*.18;minY-=margin;maxY+=margin;
    const yTickValues=Array.from({length:6},(_,i)=>maxY-i*(maxY-minY)/5);
    const yTickLabels=yTickValues.map(fmt);
    const axisGeometry=yAxisGeometry(yTickLabels,compact?72:78);
    const pad={l:axisGeometry.left,r:24,t:compact?18:24,b:98};
    const x=t=>pad.l+(t-plotMinX)/(plotMaxX-plotMinX)*(width-pad.l-pad.r);const y=v=>pad.t+(maxY-v)/(maxY-minY)*(height-pad.t-pad.b);
    let grid='';for(let i=0;i<yTickValues.length;i++){const yy=y(yTickValues[i]);grid+=`<line x1="${pad.l}" y1="${yy}" x2="${width-pad.r}" y2="${yy}" class="chart-grid"/><text x="${pad.l-12}" y="${yy+4}" text-anchor="end" class="chart-axis-label chart-y-tick-label">${esc(yTickLabels[i])}</text>`;}
    const drawn=normalized.map(s=>{const coords=s.points.map(p=>`${x(new Date(`${p.date}T${p.time||'12:00'}:00`).getTime())},${y(p.value)}`).join(' ');const line=s.points.length>1?`<polyline points="${coords}" class="monitor-chart-line ${s.className}"/>`:'';const circles=s.points.map(p=>{const cx=x(new Date(`${p.date}T${p.time||'12:00'}:00`).getTime()),cy=y(p.value);return `<circle cx="${cx}" cy="${cy}" r="3.6" class="monitor-chart-point ${s.className}"><title>${esc(dateLabel(p.date))}${p.time?` ${esc(p.time)}`:''}: ${esc(fmt(p.value))} ${esc(s.unit)}</title></circle>`;}).join('');return line+circles;}).join('');
    const {ticks,mode}=timeAxis;const labels=ticks.map((t,i)=>`<g class="chart-x-tick tick-mod-${i%4}${i===ticks.length-1?' chart-x-tick-last':''}"><line x1="${x(t)}" y1="${height-pad.b}" x2="${x(t)}" y2="${height-pad.b+6}" class="chart-axis"/><text transform="translate(${x(t)-2} ${height-pad.b+18}) rotate(-40)" text-anchor="end" class="chart-axis-label chart-date-label">${esc(tickLabel(t,mode))}</text></g>`).join('');
    const refLines=(opts.references||[]).filter(r=>Number.isFinite(Number(r.value))).map(r=>`<line x1="${pad.l}" y1="${y(Number(r.value))}" x2="${width-pad.r}" y2="${y(Number(r.value))}" class="chart-reference-line"/>`).join('');
    const seriesLegend=normalized.map(s=>`<span><i class="${s.className}"></i>${esc(s.name)}${s.unit?` (${esc(s.unit)})`:''}</span>`).join('');
    const referenceLegend=(opts.references||[]).filter(r=>Number.isFinite(Number(r.value))).map(r=>`<span><i class="reference"></i>${esc(r.label||'Riferimento')}: ${esc(fmt(r.value))}${r.unit?` ${esc(r.unit)}`:''}</span>`).join('');
    return `<div class="chart-visual"><svg class="health-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(opts.ariaLabel||'Grafico andamento temporale')}">${grid}${refLines}<line x1="${pad.l}" y1="${height-pad.b}" x2="${width-pad.r}" y2="${height-pad.b}" class="chart-axis"/>${drawn}${labels}<text x="${width/2}" y="${height-12}" text-anchor="middle" class="chart-axis-title">Data</text><text transform="translate(${axisGeometry.titleX} ${height/2}) rotate(-90)" text-anchor="middle" class="chart-axis-title chart-y-axis-title">${esc(opts.axisLabel||opts.unit||'Valore')}</text></svg></div><div class="monitor-chart-legend">${seriesLegend}${referenceLegend}</div>`;
  }

  return {examKey,collect,groupParameters,seriesFor,svg,attachZoom,pointTime,collectQualitative,qualitativeSvg,timelineSvg,dateLabel,fmt,parseReference,referenceForSeries,plausibleParameterLabel,timeTicks:tickDates,timeTickLabel:tickLabel};
})();
