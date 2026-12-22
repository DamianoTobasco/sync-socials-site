(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const root = document.documentElement;
  const theme = byId('theme');
  let ref = params.get('ref') || params.get('via') || params.get('ref_code');
  try {
    if (ref && /^[a-zA-Z0-9_-]{1,100}$/.test(ref)) localStorage.setItem('ss_ref', ref);
    ref = ref || localStorage.getItem('ss_ref');
    if (localStorage.getItem('ss-theme') === 'dark') root.dataset.theme = 'dark';
  } catch {}
  theme.onclick = () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('ss-theme', root.dataset.theme); } catch {}
  };
  const editor = new URL(document.querySelector('[data-editor]').href);
  if (ref && /^[a-zA-Z0-9_-]{1,100}$/.test(ref)) editor.searchParams.set('ref', ref);
  document.querySelectorAll('[data-editor]').forEach(a => { a.href = editor.href; });
  if (!byId('work')) return;
  const mode = byId('work').dataset.tool;
  const form = byId('controls'), results = byId('results');
  const el = (tag, text, css) => {
    const node = document.createElement(tag);
    if (css) node.className = css;
    if (text != null) node.textContent = text;
    return node;
  };
  const button = (name, fn, css) => Object.assign(el('button', name, css), {type:'button', onclick:fn});
  const bar = (...nodes) => { const div=el('div',null,'ft-actions'); div.append(...nodes);return div; };
  const fine = text => el('p',text,'ft-fine');
  const status = () => { const p=el('div','','ft-status'); p.role='status';return p; };
  let sequence=0;
  function field(container, name, value, type='text', options={}) {
    const node = el(['textarea','select'].includes(type) ? type : 'input');
    if (node.tagName==='INPUT') node.type=type;
    if (type==='select') value.forEach(s => node.add(new Option(s,s)));
    else if (type!=='file') node.value = value;
    const id='field'+(++sequence);
    Object.assign(node,{id},options);
    const label=el('label',name);label.htmlFor=id;
    node.addEventListener('input',()=>node.setCustomValidity(''));
    container.append(label,node);
    return node;
  }
  const clip = (s,n) => Array.from(s).length>n?Array.from(s).slice(0,n-1).join('').trimEnd()+'…':s;
  const show = title => {results.replaceChildren(el('h2',title));};
  function jump() {
    if (matchMedia('(max-width:740px)').matches) results.scrollIntoView({block:'start'});
  }
  function submit(label, fn) {
    const b=el('button',label,'go'); b.type='submit';form.append(bar(b));
    form.onsubmit = ev => {
      ev.preventDefault();
      for (const input of form.querySelectorAll('[required]')) {
        if (!input.value.trim()) {input.setCustomValidity('Enter a little text to work with.');input.reportValidity();return;}
      }
      fn();jump();
    };
  }
  function actions(input, unit='caption', open=true) {
    const note=status(), counter=fine('');
    const count = () => {counter.textContent=Array.from(input.value).length+' characters'; note.textContent='';};
    const save = button('Copy & open editor',()=>copy(true),'go');
    const controls=bar(button('Copy',()=>copy(false)));
    if(open) controls.append(save);
    let manual;
    input.addEventListener('input',count);count();
    async function copy(go) {
      if(!input.value.trim()) {note.textContent='Add some text first.';input.focus();return;}
      try {
        await navigator.clipboard.writeText(input.value);
        if(go) location.assign(editor.href);
        else note.textContent='Copied.';
      } catch {
        input.focus(); input.select();
        note.textContent='Copy the selected text manually, then paste it into the editor.';
        if(open&&!manual) { manual=el('a','Open editor ↗','ft-action');manual.href=editor.href;controls.append(manual); }
      }
    }
    const group=el('div');
    group.append(counter,controls,note);
    if(open)group.append(fine('Paste your '+unit+' into the editor and choose Save draft. Nothing posts automatically.'));
    return group;
  }
  function output(title,body,open=true) {
    const card=el('article',null,'ft-item');
    card.append(el('h3',title));
    const input=el('textarea');
    input.setAttribute('aria-label',title);input.value=body;
    input.rows=Math.min(9,Math.max(2,body.split('\n').reduce((n,s)=>n+Math.max(1,Math.ceil(s.length/49)),0)));
    card.append(input,actions(input,'text',open));results.append(card);
    return input;
  }
  function advise(title,body,warn=false) {
    const div=el('article',null,'ft-item'); if(warn)div.dataset.warn='';
    div.append(el('h3',title),el('p',body));results.append(div);
  }
  function download(name,body,type) {
    const a=el('a');a.href=URL.createObjectURL(new Blob([body],{type}));a.download=name;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  const note='Your text stays in this tab until you copy or export it.';
  function writer() {
    const isBio=mode==='bio-generator', hooks=mode==='tiktok-hook-generator';
    const subject=isBio?'bio':hooks?'hook':'caption';
    form.append(el('h2',isBio?'About you':hooks?'Your video':'Your photo or Reel'));
    const topic=field(form,isBio?'What do you do?':hooks?'What will we see?':'What’s happening?',isBio?'Wedding photographer':hooks?'a silky iced latte':'Our first batch of orange buns just came out of the oven.', 'textarea',{maxLength:isBio?65:hooks?100:400,required:true,rows:3});
    const detail=field(form,isBio?'Who do you help?':hooks?'One detail to watch for':'Add an invitation',isBio?'Couples in Indianapolis':hooks?'the first pour':'Come by before noon.', 'text',{maxLength:isBio?50:hooks?75:150,required:isBio||hooks});
    const choice=isBio?field(form,'Next step','Book a session','text',{maxLength:30}):hooks?field(form,'Style',['How-to','Behind the scenes','Product reveal'],'select'):field(form,'Tone',['Friendly','Minimal','Playful'],'select');
    const action=status();
    let rev=0;
    const render=()=>{
      rev++;
      const clean=value=>hooks?value.trim().replace(/[.?!]+$/,''):value.trim();
      const t=clean(topic.value), d=clean(detail.value), c=choice.value.trim();
      if(!t||((hooks||isBio)&&!d)){action.textContent='Fill in both fields to get your suggestions.';return;}
      action.textContent='';
      const spacer=d?'\n\n'+d:'';
      const title=t.charAt(0).toUpperCase()+t.slice(1);
      const list=isBio?[
        ['Straightforward',[t,d,c].filter(Boolean).join(' • ')],
        ['Audience first',[d,t,c].filter(Boolean).join('\n')],
        ['Minimal',t+' | '+d+(c?'\n'+c:'')]
      ]:hooks?[
        ['Question',['Want to make '+t+' at home?','Ever seen how we make '+t+'?','Can you guess what we made from '+d+'?'][choice.selectedIndex]],
        ['Close-up','Watch '+d+'. Can you spot the change?'],
        ['Reveal',title+'. Let’s rewind to '+d+'.'],
        ['Walkthrough',['How to get '+t+' right, starting with '+d+'.','Behind '+t+' is one small detail.','Look closely at '+d+' before you decide.'][choice.selectedIndex]],
        ['Direct',['Start with '+d+' if you want '+t+'.','Here’s what happened just before '+d+'.','Wait for the close-up of '+t+'.'][choice.selectedIndex]]
      ]:[
        ['Short',[title,'Today. '+title,'Fresh off the camera. '+title][choice.selectedIndex]+spacer],
        [d?'Invitation first':'Behind the scenes',(d?d:['A moment from our day.','A closer look.','Look what we’ve been up to.'][choice.selectedIndex])+'\n\n'+title],
        ['Conversation',title+'\n\n'+['What would you like us to show you next?','Your thoughts?','Who would you share this with?'][choice.selectedIndex]+spacer]
      ];
      show(isBio?'Three bio ideas':hooks?'Five openings':'Three captions');
      results.append(fine('Editable template suggestions. Change the sample inputs to make them yours.'));
      for (const [label,text] of list)output(label,isBio?clip(text,150):text,!isBio);
    };
    submit('Generate '+(isBio?'bios':hooks?'hooks':'captions'),render);
    form.append(action,fine(note));render();
    if(isBio){
      const prompt=()=> 'Write one social profile bio in under 150 characters using only these facts. Return only the bio. Role: '+topic.value.trim()+'. Audience: '+detail.value.trim()+'. Call to action: '+choice.value.trim();
      const rewrite=button('Rewrite on this device',async()=>{
        if(!form.reportValidity())return;
        let session;
        const n=++rev;
        rewrite.disabled=true;action.textContent='Writing on your device…';
        try {
          if(await window.LanguageModel.availability()!=='available')throw Error();
          session=await window.LanguageModel.create();
          const result=await session.prompt(prompt());
          if(n===rev && result.trim()){output('On-device AI',clip(result.trim(),150),false);action.textContent='Your new bio is below the templates.';}
          else action.textContent='';
        }catch{action.textContent='On-device AI is unavailable. Use the templates or copy a prompt instead.';}
        finally{session?.destroy();rewrite.disabled=false;}
      });
      const controls=bar(button('Make an AI prompt',()=>{if(form.reportValidity()){output('Prompt for your AI assistant',prompt(),false).focus();}}));
      form.append(controls,action);
      if(window.LanguageModel)window.LanguageModel.availability().then(v=>{if(v==='available')controls.prepend(rewrite);}).catch(()=>{});
    }
  }
  function transcript() {
    form.append(el('h2','Your transcript'));
    const text=field(form,'Paste the spoken words','0:01 We start our cold brew the night before.\n0:08 A coarse grind keeps the filter from clogging.\n0:14 We taste every batch before we add ice.\n0:20 Our favorite pairing is a slice of orange cake.\n0:26 Our first pour is at seven on Saturday.','textarea',{rows:10,maxLength:50000,required:true});
    const size=field(form,'Number of posts',['5','3','2','1'],'select');
    const render=()=>{
      const raw=text.value.trim();
      show('Post drafts');
      if(/^https?:\/\/\S+$/i.test(raw)){advise('Paste the words instead','Open the transcript for your video and paste a few lines here. The tool does not open links.',true);return;}
      const clean=raw.split(/\r?\n/).map(x=>x.replace(/^\s*(?:\d+\s*$|WEBVTT.*$|.*?-->.+?$|\[?(?:\d{1,2}:)?\d{1,3}:\d{2}(?:[.,]\d+)?\]?\s*)/i,'').trim()).filter(Boolean);
      const parts=clean.join(' ').match(/[^.!?。！？]+[.!?。！？]+|[^.!?。！？]+$/gu)||[];
      const sentences=Array.from(new Set((parts.length>1?parts:clean).map(s=>s.trim()).filter(Boolean)));
      if(!sentences.length){advise('Add a spoken line','There are no captions after removing timestamps.',true);return;}
      const n=Math.min(Number(size.value),sentences.length);
      const drafts=[];
      results.append(fine('One excerpt per section, in order. Edit for context before sharing.'));
      for(let i=0;i<n;i++) {
        const section=sentences.slice(Math.floor(i*sentences.length/n),Math.floor((i+1)*sentences.length/n));
        const pick=section.find(line=>line.length>=24&&line.length<=250)||section[0];
        drafts.push(output('Post '+(i+1),clip(pick,480)));
      }
      results.append(bar(button('Download all drafts',()=>download('social-drafts.txt',drafts.map(x=>x.value).join('\n\n---\n\n'),'text/plain'))));
    };
    submit('Create posts',render);form.append(fine(note));render();
  }
  function planner(){
    const channels=['Instagram','TikTok','YouTube','Threads','LinkedIn','Facebook','Bluesky'];
    const localDay=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    form.append(el('h2','Plan your week'));
    const topic=field(form,'Your product or theme','our winter roast','text',{required:true,maxLength:90});
    const start=field(form,'Start date',localDay(new Date()),'date',{required:true,min:'2000-01-01',max:'2100-12-24'});
    let week=[],selected=0;
    const message=status();
    function build(){
      const t=topic.value.trim();
      const text=['Meet '+t+'. What would you like to know?','A behind-the-scenes look at '+t+'.','How we make '+t+', from the first step to the last.','What would you pair with '+t+'?','One thing we learned while developing '+t+'.','A closer look at '+t+'. Come see us this weekend.','What should we try next after '+t+'?'];
      week=text.map((caption,i)=>{
        const day=new Date(start.value+'T12:00:00');day.setDate(day.getDate()+i);
        return {day,channel:channels[i],time:i%2?'16:30':'09:00',caption};
      });
      selected=0;message.textContent='';edit();
    }
    function edit(){
      show('Your sample calendar');
      const days=el('div',null,'ft-week');
      week.forEach((p,i)=>{
        const b=button(p.day.toLocaleDateString('en-US',{weekday:'short'})+'\n'+p.day.getDate(),()=>{selected=i;edit();results.querySelector('[aria-pressed=true]').focus();});
        b.setAttribute('aria-pressed',i===selected);days.append(b);
      });
      const post=week[selected];
      const row=el('div',null,'ft-row'),a=el('div'),b=el('div');row.append(a,b);
      const net=field(a,'Platform',channels,'select');net.value=post.channel;net.onchange=()=>{post.channel=net.value;};
      const time=field(b,'Local time',post.time,'time');time.oninput=()=>{post.time=time.value;};
      results.append(days,row);
      const body=field(results,'Caption for '+post.day.toLocaleDateString('en-US',{month:'short',day:'numeric'}),post.caption,'textarea',{rows:4});
      body.oninput=()=>{post.caption=body.value;};
      results.append(actions(body),fine('Clear a caption to skip that day. Times are for planning only.'));
    }
    function csv(){
      const rows=week.filter(p=>p.caption.trim());
      if(!rows.length||rows.some(p=>!p.time)){message.textContent='Add a caption and time for each day you want to export.';return;}
      const quote=s=>'"'+(/^[\s\u0000-\u001f]*[=+\-@]/.test(s)?"'":"")+s.replace(/"/g,'""')+'"';
      const data=rows.map(p=>[localDay(p.day),p.time,p.channel,p.caption].map(quote).join(','));
      download('sync-socials-week.csv','\ufeffDate,Local time,Platform,Caption\r\n'+data.join('\r\n'),'text/csv');
      message.textContent='Exported '+rows.length+' posts. Nothing has been scheduled.';
    }
    submit('Rebuild week',build);
    form.append(fine('Rebuilding replaces all seven samples, including your edits.'),bar(button('Download CSV',csv)),message,fine('Your work stays in this tab. Download it before leaving.'));
    build();
  }
  function preview(){
    const channels=['Reels','TikTok','Shorts'];
    form.append(el('h2','Preview a vertical post'));
    const media=field(form,'Image or video (optional)','','file',{accept:'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/x-m4v'});
    const account=field(form,'Handle','morningroast','text',{maxLength:32});
    const text=field(form,'Caption','One slow pour and a little latte art. How do you take yours?','textarea',{rows:4,maxLength:4000});
    const msg=status();
    form.append(actions(text),msg,fine('Selected media stays on your device. Only the caption is copied.'));
    show('Preview');
    const phone=el('div',null,'ft-phone'),top=el('b'),bottom=el('div'),name=el('b'),caption=el('pre'),icons=el('aside');
    icons.setAttribute('aria-hidden','true');
    for(const symbol of ['♡','◯','↗'])icons.append(el('span',symbol));
    bottom.append(name,caption);phone.append(top,bottom,icons);
    const tabs=bar(...channels.map(c=>button(c,()=>switchTo(c))));
    function switchTo(c){
      phone.dataset.layout=c;top.textContent=c==='TikTok'?'Following    For You':c;
      for(const b of tabs.children)b.setAttribute('aria-pressed',b.textContent===c);
    }
    switchTo(channels[0]);
    const update=()=>{caption.textContent=text.value;name.textContent='@'+account.value.trim().replace(/^@/,'');};
    text.addEventListener('input',update);account.oninput=update;update();
    let url,asset,player,rev=0,playing=false;
    const play=button('Play preview',async()=>{
      const current=player;
      if(!current)return;
      try{ if(playing)current.pause();else await current.play(); }
      catch{if(current===player)msg.textContent='This file cannot play in this browser.';}
    });
    function load(){
      const n=++rev,f=media.files[0];
      player?.dispose?.();player=null;playing=false;
      if(url){URL.revokeObjectURL(url);url=null;}
      asset?.remove();msg.textContent='';
      play.hidden=true;play.textContent='Play preview';
      const video=!!f&&/\.(mp4|m4v|mov)$/i.test(f.name);
      if(f&&(!f.size||(!video&&!/\.(jpe?g|webp|png)$/i.test(f.name)))){
        msg.textContent='Choose a JPEG, PNG, WebP, MP4, M4V or MOV file.';return;
      }
      function bind(target){
        target.onplay=()=>{if(target===asset){playing=true;play.textContent='Pause preview';}};
        target.onpause=()=>{if(target===asset){playing=false;play.textContent='Play preview';}};
        phone.prepend(target);
      }
      function failed(){
        if(n!==rev)return;
        play.hidden=true;msg.textContent='Preview unavailable. Try an H.264 MP4 or a JPEG image.';
      }
      const native=el(video?'video':'img');
      asset=native;
      native.alt='';native.muted=true;native.playsInline=true;native.loop=true;
      if(video)native.onloadeddata=()=>{if(asset===native){player=native;play.hidden=false;}};
      native.onerror=async()=>{
        if(n!==rev||asset!==native)return;
        if(!f){failed();return;}
        native.remove();player=null;play.hidden=true;
        const canvas=el('canvas');
        asset=canvas;bind(canvas);canvas.onerror=failed;
        msg.textContent='Reading your preview on this device…';
        try{
          const {preview}=await import('./local-media.js');
          if(n!==rev)return;
          const local=await preview(f,canvas);
          if(n!==rev){local.dispose();return;}
          player=local;play.hidden=!video;msg.textContent='';
        }catch{failed();}
      };
      if(f)url=URL.createObjectURL(f);
      bind(native);native.src=f?url:'/free-tools/latte.jpg';
    }
    media.onchange=load;load();
    results.append(tabs,phone,play,fine('Sample layout. The crop and controls may differ on each device.'));
  }
  function checker(){
    form.append(el('h2','Choose a video'));
    const file=field(form,'MP4, MOV or M4V','','file',{accept:'.mp4,.m4v,.mov'});
    form.append(fine('No upload. We only read the file information in your browser.'));
    let src,rev=0;
    function ready(){
      show('What we check');
      advise('Sync Socials','Video type and size against the 250 MB upload limit.');
      advise('Reels and TikTok','Duration and portrait framing, including the Sync Socials 90-second Reels limit.');
      advise('YouTube Shorts','A square or vertical frame and a duration up to three minutes.');
    }
    ready();
    file.onchange=()=>{
      const n=++rev,f=file.files[0];
      form.querySelector('video')?.remove();
      if(src){URL.revokeObjectURL(src);src=null;}
      if(!f){ready();return;}
      show('Video details');
      const mb=f.size/1048576;
      if(!/\.(mp4|m4v|mov)$/i.test(f.name)||!f.size||mb>250){
        advise('Check your file',!f.size?'This file is empty.':mb>250?'Reduce the file size to 250 MB or less.':'Export as MP4, MOV or M4V.',true);jump();return;
      }
      const v=el('video',null,'ft-probe'),msg=status();
      v.controls=true;v.playsInline=true;v.muted=true;v.preload='metadata';
      msg.textContent='Checking your video…';form.append(v);results.append(msg);
      const fail=()=>{if(n===rev)msg.textContent='This browser cannot read the video details. Try an H.264 MP4.';};
      let attempted=false;
      async function fallback(){
        if(n!==rev||attempted)return;
        attempted=true;v.remove();
        try{
          const {metadata}=await import('./local-media.js');
          if(n===rev)report(await metadata(f));
        }catch{fail();}
      }
      v.onerror=fallback;
      v.onloadedmetadata=()=>{if(!attempted)report(v);};
      function report(video){
        if(n!==rev)return;
        const {videoWidth:w,videoHeight:h,duration:s}=video;
        if(!w||!h||!Number.isFinite(s)||s<=0){if(attempted)fail();else fallback();return;}
        msg.textContent=w+' × '+h+' px · '+s.toFixed(1)+' s · '+mb.toFixed(1)+' MB';
        const ratio=Math.abs(w/h-9/16)<.004;
        advise('Instagram Reels',s>90?'Trim to 90 seconds or less for Sync Socials.':s<3?'Very short clip. Check minimum length before publishing.':'Within the Sync Socials 90-second limit.',s>90||s<3);
        advise('TikTok', (ratio?'Full-screen 9:16 framing. ':'Consider a 9:16 crop for a full-screen feed. ')+'Confirm the duration allowance for your TikTok account.',!ratio);
        advise('YouTube Shorts',s>180?'Trim to three minutes or less.':w>h?'Use square or vertical framing for a Short.':'Within the usual duration and shape limits.',s>180||w>h);
        const cta=el('a','Open editor to add your file ↗','ft-action go');cta.href=editor.href;
        results.append(fine('Preliminary checks only. Choose the file again in the editor. No video has been sent.'),bar(cta));jump();
      };
      src=URL.createObjectURL(f);v.src=src;
    };
  }
  form.onsubmit=ev=>ev.preventDefault();
  if(mode==='video-checker')checker();
  else if(mode==='transcript-to-posts')transcript();
  else if(mode==='content-calendar')planner();
  else if(mode==='post-preview')preview();
  else writer();
})();
