'use strict';
(() => {
  const api=window.library;if(!api?.aiStatus)return;
  const byId=id=>document.getElementById(id);
  function node(tag,className,text){const element=document.createElement(tag);if(className)element.className=className;if(text!==undefined)element.textContent=text;return element;}
  function control(label,id,type,value){const group=node('label','field-group');group.append(node('span','',label));const input=node(type==='textarea'?'textarea':'input');input.id=id;if(type!=='textarea')input.type=type;input.value=value??'';group.append(input);return group;}
  function button(label,id,callback,primary=false){const element=node('button',primary?'primary':'quiet-button',label);element.type='button';element.id=id;element.addEventListener('click',()=>run(callback,['ai-close','ai-cancel'].includes(id)));return element;}
  let dialog,poll,localStatus,working=false,settingsSaving=false,savedSettings;
  const errorText=error=>(error.message||String(error)).replace(/^Error invoking remote method '[^']+': (?:Error: )?/,'');
  async function run(callback,interrupt=false){if(working&&!interrupt)return;if(!interrupt)working=true;try{await callback();}catch(error){byId('ai-message').textContent=errorText(error);byId('ai-message').classList.add('error');}finally{if(!interrupt)working=false;await updateStatus().catch(()=>{});}}
  function message(text){byId('ai-message').classList.remove('error');byId('ai-message').textContent=text;}
  function settingsMessage(text,state){const status=byId('ai-settings-status');status.textContent=text;status.dataset.state=state;}
  function readSettings(){return{ollamaURL:byId('ai-ollama-url').value,visionModel:byId('ai-vision-model').value,pythonPath:byId('ai-python-path').value,modelPath:byId('ai-model-path').value,autoTag:byId('ai-auto-tag').checked,autoIndex:byId('ai-auto-index').checked,tagMode:byId('ai-tag-mode').value,maxTags:Number(byId('ai-max-tags').value),instructions:byId('ai-instructions').value};}
  function automationSummary(config){return `자동 태깅 ${config.autoTag?'켜짐':'꺼짐'} · 자동 색인 ${config.autoIndex?'켜짐':'꺼짐'}`;}
  function reflectSettings(config){for(const[id,key]of[['ai-ollama-url','ollamaURL'],['ai-vision-model','visionModel'],['ai-python-path','pythonPath'],['ai-model-path','modelPath'],['ai-tag-mode','tagMode'],['ai-max-tags','maxTags'],['ai-instructions','instructions']])byId(id).value=config[key];byId('ai-auto-tag').checked=config.autoTag;byId('ai-auto-index').checked=config.autoIndex;}
  function settingsEdited(){if(settingsSaving)return;const draft=readSettings(),changed=Object.keys(draft).some(key=>draft[key]!==savedSettings[key]);if(!changed&&byId('ai-settings-status').dataset.state==='saved')return;byId('ai-save').textContent='설정 저장';settingsMessage(changed?'변경사항이 아직 저장되지 않았습니다.':'현재 적용된 설정입니다. '+automationSummary(savedSettings),changed?'pending':'saved');byId('ai-connection-status').textContent='';}
  function selection(){const ids=window.nestAIHooks.selection();if(!ids.length)throw new Error('먼저 라이브러리에서 자료를 선택해 주세요.');return ids;}
  async function updateStatus(){if(!dialog?.open)return;localStatus=await api.aiStatus();
    const value=localStatus,job=value.job;
    byId('ai-index-state').textContent=`색인 ${value.indexed}개 · 이미지 ${value.imageIndexed}개 · 갱신 필요 ${value.stale}개`;
    byId('ai-worker-state').textContent=value.worker?'EmbeddingGemma 2 · GPU BF16 사용 중':'EmbeddingGemma 2 · 작업할 때 로딩, 유휴 90초 후 해제';
    const labels={running:'진행 중',completed:'완료',cancelled:'중지됨',failed:'실패'};
    byId('ai-job-state').textContent=job?`${labels[job.status]||job.status}: ${job.completed}개 처리 / ${job.total}개 · 실패 ${job.failed} · 건너뜀 ${job.skipped} · 이미지 제한 ${job.warnings}`:'진행 중인 작업이 없습니다.';
    byId('ai-job-errors').replaceChildren(...(job?.errors||[]).map(entry=>node('li','',`${entry.name||entry.id}: ${entry.reason}`)));
    byId('ai-progress').max=job?.total||1;byId('ai-progress').value=job?job.completed+job.failed+job.skipped:0;
    for(const id of ['ai-save','ai-check','ai-index-all','ai-index-selected','ai-tag-selected','ai-similar','ai-search-submit','ai-release'])byId(id).disabled=value.busy||working||settingsSaving;
    byId('ai-cancel').disabled=!value.busy;
  }
  async function configure(){
    const patch=readSettings();settingsSaving=true;byId('ai-settings').setAttribute('aria-busy','true');byId('ai-save').textContent='저장 중…';byId('ai-save').disabled=true;byId('ai-check').disabled=true;
    for(const field of byId('ai-settings').querySelectorAll('input,select,textarea'))field.disabled=true;
    settingsMessage('설정을 저장하는 중입니다…','saving');byId('ai-connection-status').textContent='';
    try{const saved=await api.aiConfigure(patch);savedSettings=saved;reflectSettings(saved);byId('ai-save').textContent='저장 완료 ✓';settingsMessage(`✓ ${new Date().toLocaleTimeString('ko-KR')} 저장 완료 · ${automationSummary(saved)}`,'saved');message('AI 설정을 저장했습니다. 자동 처리는 이후 새로 가져오는 자료에 적용됩니다.');return saved;}
    catch(error){byId('ai-save').textContent='설정 저장';settingsMessage('저장 실패: '+errorText(error),'error');throw error;}
    finally{settingsSaving=false;byId('ai-settings').setAttribute('aria-busy','false');for(const field of byId('ai-settings').querySelectorAll('input,select,textarea'))field.disabled=false;}
  }
  async function checkConnection(){await configure();const status=byId('ai-connection-status');status.textContent='연결을 확인하는 중입니다…';status.dataset.state='checking';try{const result=await api.aiCheck();const text=`${result.visionModel} 비전 연결 확인 · 임베딩 실행환경 파일 확인. 실제 임베딩은 색인·검색에서 검증됩니다.`;status.textContent=text;status.dataset.state='success';message(text);}catch(error){status.textContent='설정은 저장됐지만 연결 확인에 실패했습니다: '+errorText(error);status.dataset.state='error';throw error;}}
  async function start(action,ids){await api.aiStart({action,ids});message(action==='tags'?'기존 태그를 유지하면서 새 태그를 추가합니다.':'EmbeddingGemma 2로 색인을 만드는 중입니다.');await updateStatus();}
  async function search(itemId){message('검색하는 중입니다. 모델 첫 로딩에는 시간이 필요할 수 있습니다.');const result=await api.aiSearch(itemId?{itemId,limit:100}:{query:byId('ai-query').value,mode:byId('ai-search-mode').value,limit:100});
    const results=byId('ai-results');results.replaceChildren();
    for(const entry of result.results){const card=node('button','ai-result');card.type='button';card.dataset.itemId=entry.item.id;const image=node('img');image.src=api.thumbUrl(entry.item.id);image.alt='';image.loading='lazy';image.addEventListener('error',()=>image.remove());const text=node('div');text.append(node('strong','',entry.item.name),node('small','',`${entry.matched==='image'?'이미지':'텍스트'} 유사도 ${entry.score.toFixed(3)} · ${entry.item.tags.join(', ')}`));card.append(image,text);card.addEventListener('click',()=>{dialog.close();window.nestAIHooks.preview(entry.item.id);});results.append(card);}
    message(`${result.results.length}개 결과 · 색인 ${result.indexed}개 · 갱신 필요 ${result.stale}개. 유사도 점수는 확률이 아닙니다.${!result.indexed?' 먼저 색인을 만들어 주세요.':''}`);
  }
  async function open(){
    if(dialog?.open)return;
    const status=await api.aiStatus(),config=status.config;localStatus=status;savedSettings=config;
    if(!dialog){dialog=node('dialog','ai-dialog');dialog.id='ai-dialog';document.body.append(dialog);dialog.addEventListener('close',()=>{clearInterval(poll);});}
    dialog.replaceChildren();
    const heading=node('div','dialog-heading');heading.append(node('h2','','AI 검색 · 자동 태깅'),button('닫기','ai-close',()=>dialog.close()));dialog.append(heading);
    const body=node('div','ai-body');body.append(node('p','ai-model-summary','Gemma 4 E4B · 이미지 분석과 태그 / EmbeddingGemma 2 · 의미 검색'));
    const settings=node('details','ai-settings');settings.id='ai-settings';settings.append(node('summary','','모델 설정 · 자동 처리'));
    const fields=node('div','ai-settings-grid');fields.append(control('Ollama 주소','ai-ollama-url','text',config.ollamaURL),control('비전 모델','ai-vision-model','text',config.visionModel),control('임베딩 Python 경로','ai-python-path','text',config.pythonPath),control('EmbeddingGemma 2 모델 폴더','ai-model-path','text',config.modelPath));
    const modeGroup=node('label','field-group');modeGroup.append(node('span','','태그 생성 방식'));const mode=node('select');mode.id='ai-tag-mode';mode.append(new Option('새 태그 제안 + 기존 표기 참고','suggest'),new Option('내 기존 태그 목록에서만 선택','existing'));mode.value=config.tagMode;modeGroup.append(mode);fields.append(modeGroup,control('자료당 최대 태그 수','ai-max-tags','number',config.maxTags));
    fields.append(control('태깅 지시문','ai-instructions','textarea',config.instructions));
    const toggles=node('div','ai-toggles');for(const [id,label,value]of[['ai-auto-tag','새로 가져온 이미지 자동 태깅',config.autoTag],['ai-auto-index','새로 가져온 자료 자동 색인',config.autoIndex]]){const group=node('label');const input=node('input');input.id=id;input.type='checkbox';input.checked=value;group.append(input,document.createTextNode(label));toggles.append(group);}fields.append(toggles);settings.append(fields);
    const setupActions=node('div','ai-actions ai-setup-actions');const saveStatus=node('span','ai-settings-status','현재 적용된 설정입니다. '+automationSummary(config));saveStatus.id='ai-settings-status';saveStatus.dataset.state='saved';saveStatus.setAttribute('role','status');saveStatus.setAttribute('aria-live','polite');saveStatus.setAttribute('aria-atomic','true');setupActions.append(button('설정 저장','ai-save',configure,true),button('연결 확인','ai-check',checkConnection),saveStatus);settings.append(setupActions);const connectionStatus=node('p','ai-connection-status');connectionStatus.id='ai-connection-status';connectionStatus.setAttribute('role','status');connectionStatus.setAttribute('aria-live','polite');settings.append(connectionStatus);settings.addEventListener('input',settingsEdited);settings.addEventListener('change',settingsEdited);body.append(settings);
    body.append(node('div','ai-index-state',''),node('small','ai-worker-state',''));body.lastElementChild.id='ai-worker-state';body.querySelector('.ai-index-state').id='ai-index-state';
    const actions=node('div','ai-actions');actions.append(button('전체 색인 만들기','ai-index-all',()=>start('index')),button('선택 자료 색인','ai-index-selected',()=>start('index',selection())),button('선택 이미지 태깅','ai-tag-selected',()=>start('tags',selection())),button('선택 이미지와 비슷한 자료','ai-similar',()=>{const ids=selection();if(ids.length!==1)throw new Error('이미지 한 개를 선택해 주세요.');return search(ids[0]);}));body.append(actions);
    const jobState=node('div','ai-job-state','');jobState.id='ai-job-state';const progress=node('progress');progress.id='ai-progress';progress.max=1;progress.value=0;const errors=node('ul','ai-job-errors');errors.id='ai-job-errors';body.append(jobState,progress,errors);
    const jobActions=node('div','ai-actions');jobActions.append(button('작업 중지','ai-cancel',async()=>{await api.aiCancel();message('중지 요청을 보냈습니다. 이미 저장된 결과는 유지됩니다.');}),button('임베딩 모델 메모리 해제','ai-release',async()=>{await api.aiRelease();message('임베딩 모델 메모리를 해제했습니다.');}));body.append(jobActions);
    const form=node('form','ai-search-form');form.id='ai-search-form';const query=node('input');query.id='ai-query';query.type='search';query.maxLength=2000;query.placeholder='예: 따뜻한 조명의 우드톤 카페';query.setAttribute('aria-label','AI 검색 문장');const searchMode=node('select');searchMode.id='ai-search-mode';searchMode.append(new Option('이미지 + 텍스트','combined'),new Option('이미지 내용','image'),new Option('이름 · 태그 · 메모','text'));const submit=node('button','primary','검색');submit.id='ai-search-submit';submit.type='submit';form.append(query,searchMode,submit);form.addEventListener('submit',event=>{event.preventDefault();run(()=>search());});body.append(form);
    const hint=node('p','ai-message','검색 전에 색인을 만들어 주세요. 읽을 수 없는 이미지도 이름·태그·메모는 색인할 수 있습니다.');hint.id='ai-message';hint.setAttribute('aria-live','polite');const results=node('div','ai-results');results.id='ai-results';body.append(hint,results);dialog.append(body);dialog.showModal();await updateStatus();poll=setInterval(()=>updateStatus().catch(()=>{}),1000);
  }
  const launch=node('button','quiet-button','AI 검색 · 태깅');launch.id='ai-button';launch.title='Gemma E4B · EmbeddingGemma 2';launch.addEventListener('click',()=>open().catch(error=>window.alert(error.message)));document.querySelector('.collection-actions').after(launch);
  api.onCommand(event=>{if(event.command==='ai')open().catch(error=>window.alert(error.message));});
})();
