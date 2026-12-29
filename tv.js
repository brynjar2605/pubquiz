/* Síðasti sopinn: the big screen. TV.mount(rootEl,{game,net})
   Every scene is built once per key, then patched: the engine re-emits state every few seconds. */
(function(){
  'use strict';
  var root,stage,fx,bar,barMain,game,net,S=null,scene=null,sceneKey='',memo={scores:null},lastCell=null,peekT=0,idleT=0,refitT=0;
  var RM=false;try{RM=matchMedia('(prefers-reduced-motion:reduce)').matches;}catch(e){}

  /* ---------- small tools ---------- */
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function el(html){var t=document.createElement('template');t.innerHTML=html.trim();return t.content.firstElementChild;}
  function q(s,c){return (c||root).querySelector(s);}
  function qa(s,c){return Array.prototype.slice.call((c||root).querySelectorAll(s));}
  function txt(n,s){s=String(s==null?'':s);if(n&&n.textContent!==s)n.textContent=s;}
  function cls(n,k,on){if(n&&n.classList.contains(k)!==!!on)n.classList.toggle(k,!!on);}
  function hide(n,on){if(n&&n.hidden!==!!on)n.hidden=!!on;}
  function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
  function player(pid){var i;for(i=0;S&&i<S.players.length;i++)if(S.players[i].id===pid)return S.players[i];return null;}
  function nameOf(pid){var p=player(pid);return p?p.name:'Einhver';}
  function num(n){n=Number(n)||0;return (n<0?'\u2212':'')+Math.abs(Math.round(n)).toLocaleString('de-DE');}
  function sign(n){return n>0?'+'+num(n):num(n);}
  function isYear(Q){return /^(year|ártal)$/i.test(Q.unit||'')||(!Q.unit&&Q.min>=1000&&Q.max<=2100);}
  function val(v,Q,unit){if(v==null||v==='')return '';if(isYear(Q))return String(v);
    var n=Number(v),t=isFinite(n)?n.toLocaleString('de-DE',{maximumFractionDigits:2}):String(v);return t+(unit&&Q.unit?' '+Q.unit:'');}
  function pick(a){return a&&a.length?a[Math.floor(Math.random()*a.length)]:'';}
  function quip(k,name){var c=window.CONTENT;return pick(c&&c.quips&&c.quips[k]).replace(/\{name\}/g,name||'');}
  function cmd(c,a){if(game)game.do(c,a);}
  function stacked(){return getComputedStyle(root).getPropertyValue('--stacked').trim()==='1';}
  function manuals(){return S.players.filter(function(p){return p.manual;});}

  /* largest type that fits its box; in the stacked layout only the width is a limit */
  function fit(inner,max,min){
    var box=inner.parentElement,lo=min,hi=max,i,st=stacked();inner.style.overflowWrap='normal';if(st&&box.classList.contains('q-box')){hi=max*=.68;lo=min=min*.8;}
    function ok(v){inner.style.fontSize='calc(var(--u)*'+v.toFixed(2)+')';
      return inner.scrollWidth<=inner.clientWidth+1&&(st||inner.offsetHeight<=box.clientHeight*(/sbx|q-box/.test(box.className)?.93:1)+1);}
    if(ok(hi))return hi;
    for(i=0;i<8;i++){var m=(lo+hi)/2;if(ok(m))lo=m;else hi=m;}
    if(!ok(lo))inner.style.overflowWrap='anywhere';return lo;
  }
  function doFits(sc){(sc.fits||[]).forEach(function(f){
    var n=f.n.filter?f.n:[f.n],small=1e9;n=n.filter(function(x){return x.isConnected&&x.offsetParent!==null;});if(!n.length)return;
    n.forEach(function(x){small=Math.min(small,fit(x,f.max,f.min));});
    if(n.length>1)n.forEach(function(x){x.style.fontSize='calc(var(--u)*'+small.toFixed(2)+')';});});}

  /* ---------- sound: tiny synth, no files ---------- */
  var snd=(function(){
    var ac=null,out=null,muted=false,noiseBuf=null;
    function start(){if(ac){if(ac.state==='suspended')ac.resume();return;}
      var A=window.AudioContext||window.webkitAudioContext;if(!A)return;
      try{ac=new A();out=ac.createGain();out.gain.value=muted?0:.5;var cp=ac.createDynamicsCompressor();out.connect(cp);cp.connect(ac.destination);
        noiseBuf=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);var d=noiseBuf.getChannelData(0);for(var i=0;i<d.length;i++)d[i]=Math.random()*2-1;}catch(e){ac=null;}}
    function tone(f,at,dur,type,g,f2){if(!ac)return;var t=ac.currentTime+at,o=ac.createOscillator(),v=ac.createGain();o.type=type||'square';o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+dur);
      v.gain.setValueAtTime(0.0001,t);v.gain.exponentialRampToValueAtTime(g||.2,t+.008);v.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(v);v.connect(out);o.start(t);o.stop(t+dur+.03);}
    function noise(at,dur,g,freq,type){if(!ac)return;var t=ac.currentTime+at,s=ac.createBufferSource(),b=ac.createBiquadFilter(),v=ac.createGain();s.buffer=noiseBuf;b.type=type||'lowpass';b.frequency.value=freq||900;
      v.gain.setValueAtTime(g,t);v.gain.exponentialRampToValueAtTime(.0001,t+dur);s.connect(b);b.connect(v);v.connect(out);s.start(t,Math.random()*.4);s.stop(t+dur+.02);}
    function bell(f,at,g){tone(f,at,1.3,'sine',g||.18);tone(f*2.76,at,.7,'sine',(g||.18)*.4);tone(f*5.4,at,.3,'sine',(g||.18)*.2);}
    return {start:start,
      get muted(){return muted;},
      mute:function(){muted=!muted;if(out)out.gain.value=muted?0:.5;return muted;},
      tick:function(hi){tone(hi?1500:950,0,.045,'square',.09);},
      pop:function(){tone(300,0,.12,'sine',.25,760);},
      slam:function(){tone(150,0,.35,'sine',.7,38);noise(0,.16,.5,700);},
      whoosh:function(){noise(0,.28,.14,1500,'bandpass');},
      buzz:function(){tone(196,0,.5,'sawtooth',.2);tone(233,0,.5,'square',.13);},
      ok:function(){bell(784,0);bell(988,.1);bell(1318,.2);},
      bad:function(){tone(220,0,.26,'sawtooth',.16,196);tone(165,.24,.55,'sawtooth',.18,92);},
      roll:function(ms){var t=0,s=ms/1000;while(t<s){noise(t,.055,.05+.2*(t/s),1700,'bandpass');t+=.052;}},
      fanfare:function(){[[523,0],[523,.14],[523,.28],[698,.42],[880,.7],[784,.9],[1046,1.12]].forEach(function(n){tone(n[0],n[1],.3,'sawtooth',.11);tone(n[0]/2,n[1],.3,'square',.09);});bell(1046,1.12);bell(1318,1.24);},
      jingle:function(){[659,659,659,0,659,659,659,0,659,784,523,587,659].forEach(function(f,i){if(f)bell(f,i*.17,.12);});},
      doom:function(){[196,185,174,130].forEach(function(f,i){tone(f,i*.32,i===3?1.2:.34,'sawtooth',.16);tone(f/2,i*.32,i===3?1.2:.34,'square',.12);});}
    };
  })();

  /* ---------- shared pieces ---------- */
  var I={
    next:'<path d="M5 4l10 8-10 8zM16 4h4v16h-4z"/>',wheel:'<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1.500 3.200A7 7 0 0 1 18.800 10.500h-5.300zm-3 0v5.300H5.200a7 7 0 0 1 5.300-5.300zM5.200 13.500h5.300v5.300a7 7 0 0 1-5.300-5.300zm8.300 5.300v-5.300h5.300a7 7 0 0 1-5.300 5.300z"/>',
    more:'<path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/>',eye:'<path d="M12 5C6 5 2.500 9.500 1 12c1.500 2.500 5 7 11 7s9.500-4.500 11-7c-1.500-2.500-5-7-11-7zm0 11.500a4.500 4.500 0 1 1 0-9 4.500 4.500 0 0 1 0 9z"/>',
    son:'<path d="M3 9v6h4l6 5V4L7 9zM16 8.500a5 5 0 0 1 0 7l1.600 1.600a7.300 7.300 0 0 0 0-10.200z"/>',soff:'<path d="M3 9v6h4l6 5V4L7 9zM22 9.500L20.500 8 18.500 10l-2-2L15 9.500l2 2.500-2 2.500 1.500 1.500 2-2 2 2 1.500-1.500-2-2.500z"/>',
    vote:'<path d="M7 2h10v8H7zM2 12h4v3h12v-3h4v9H2z"/>',thumb:'<path d="M2 10h4v11H2zM8 21V10l4-8c2 0 3 1.500 2.600 3.500L14 9h6c1.500 0 2.400 1.200 2 2.600l-2 7.400c-.4 1.200-1.200 2-2.500 2z"/>',pause:'<path d="M5 3h5v18H5zM14 3h5v18h-5z"/>',play:'<path d="M5 2.500L21 12 5 21.500z"/>',
    full:'<path d="M3 3h7v3H6v4H3zM14 3h7v7h-3V6h-4zM3 14h3v4h4v3H3zM18 14h3v7h-7v-3h4z"/>',yes:'<path d="M9.500 19.500L2.500 12.500 5.500 9.500 9.500 13.500 18.500 4.500 21.500 7.500z"/>',no:'<path d="M5.500 2.500L12 9l6.500-6.500 3 3L15 12l6.500 6.500-3 3L12 15l-6.500 6.500-3-3L9 12 2.500 5.500z"/>',
    out:'<path d="M3 3h10v4h-3V6H6v12h4v-1h3v4H3zM14 7l7 5-7 5v-3.500H9v-3h5z"/>',crown:'<path d="M2 6l5 4 5-7 5 7 5-4-2 13H4z"/>'
  };
  function ico(k){return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">'+I[k]+'</svg>';}
  function snow(nr){var s='',i;for(i=0;i<nr;i++){var big=i%6===0,z=big?1.6+Math.random()*1.7:.35+Math.random()*.55,d=9+Math.random()*10;
      s+='<i style="left:'+(Math.random()*100).toFixed(1)+'%;width:calc(var(--u)*'+z.toFixed(2)+');height:calc(var(--u)*'+z.toFixed(2)+');animation-duration:'+d.toFixed(1)+'s;animation-delay:-'+(Math.random()*d).toFixed(1)+'s;--dx:'+(Math.random()*12-6).toFixed(1)+'vw"'+(big?' class="fk">'+ART.flake():'>')+'</i>';}
    return '<div class="snow" aria-hidden="true">'+s+'</div>';}
  function bulbs(){return '<div class="bulbrow" aria-hidden="true">'+ART.bulbs(16)+'</div>';}

  /* the bar counter: everybody's face, along the bottom of most scenes */
  function Counter(mode){
    var box=el('<div class="counter"><div class="knit" aria-hidden="true"></div><p class="hint" hidden></p><div class="crowd"></div></div>'),row=q('.crowd',box),map={},first=true;
    row.addEventListener('click',function(e){
      var t=e.target.closest('.tok');if(!t)return;var pid=t.dataset.pid,p=player(pid);if(!p)return;
      if(e.target.closest('.kick')){cmd('kick',{pid:pid});return;}
      if(!e.target.closest('.tk'))return;
      if(mode==='lobby'){if(!p.manual)cmd('master',{pid:S.master===pid?null:pid});}
      else if(mode==='reveal'&&p.manual){var ok=p.correct!==true;cmd('mark',{pid:pid,ok:ok});if(ok)snd.ok();else snd.tick();}
      else if(mode==='clue'&&p.manual&&S.phase==='jclue'&&!S.j.buzz)cmd('buzzfor',{pid:pid});
    });
    return {el:box,patch:function(){
      var seen={},n=S.players.length,man=0;
      var cols=n<=10?Math.max(n,1):Math.ceil(n/2);if(row.style.getPropertyValue('--cols')!==String(cols))row.style.setProperty('--cols',cols);
      cls(box,'dense',n>10);cls(box,'few',n<=6);cls(box,'empty',!n);
      S.players.forEach(function(p){
        seen[p.id]=1;var t=map[p.id];if(p.manual)man++;
        if(!t){t=map[p.id]=el('<div class="tok"><button class="tk" type="button"><span class="face"></span><b class="bdg" hidden></b><span class="nm"></span></button><button class="kick" type="button" hidden>'+ico('no')+'</button></div>');t.dataset.pid=p.id;row.appendChild(t);
          if(mode==='lobby'&&!first){t.classList.add('pop');snd.pop();}}
        if(t._av!==p.avatar){t._av=p.avatar;q('.face',t).innerHTML=ART.avatar(p.avatar);}
        txt(q('.nm',t),p.name);cls(t,'lng',p.name.length>10);
        var b='',lit=true,on=false,click=false,tag='',good=false;
        if(mode==='lobby'){click=!p.manual;if(S.master===p.id)b='crown';lit=p.online||p.manual;tag=p.manual?p.name:'Gera að spyrli: '+p.name;}
        else if(mode==='question'){lit=p.answered;on=p.answered;}
        else if(mode==='poll'){var pl=S.poll,sh=pl.stage==='show';lit=sh?pl.picked.indexOf(p.id)>=0:pl.voted.indexOf(p.id)>=0;on=lit;b=sh&&pl.tally[p.id]?String(pl.tally[p.id]):'';}
        else if(mode==='reveal'){lit=p.correct===true||p.delta>0;good=lit;b=p.delta?sign(p.delta):(p.manual&&p.correct==null?'?':p.correct===false?'0':'');click=p.manual;tag=p.name+': '+(lit?'taka stigin til baka':'gefa stigin');}
        else if(mode==='board'){b=num(p.score);on=S.j&&S.j.picker===p.id;}
        else if(mode==='clue'){var out=S.j.out.indexOf(p.id)>=0;lit=!out;on=S.j.buzz===p.id;b=S.phase==='jreveal'&&p.delta?sign(p.delta):num(p.score);click=p.manual&&S.phase==='jclue'&&!S.j.buzz&&!out;tag=p.name+' kallaði fyrst';}
        else if(mode==='final')b=num(p.score);
        if(S.master===p.id&&mode==='clue'&&S.phase==='jclue'){lit=true;b='crown';}
        cls(t,'dim',!lit);cls(t,'on',on);cls(t,'good',good);cls(t,'man',p.manual);cls(t,'can',click);
        if(mode==='clue'&&p.manual&&man<=9&&S.phase==='jclue')t.dataset.key=man;else delete t.dataset.key;
        var bd=q('.bdg',t);if(bd._v!==b){bd._v=b;hide(bd,!b);if(b==='crown')bd.innerHTML=ico('crown');else bd.textContent=b;cls(bd,'neg',b.charAt(0)==='\u2212');}
        var tk=q('.tk',t);if(tk.disabled===click)tk.disabled=!click;if(click&&tag)tk.setAttribute('aria-label',tag);else tk.removeAttribute('aria-label');
        var k=q('.kick',t);hide(k,mode!=='lobby');if(mode==='lobby')k.setAttribute('aria-label','Fjarlægja: '+p.name);
      });
      Object.keys(map).forEach(function(id){if(!seen[id]){map[id].remove();delete map[id];}});
      first=false;
      var h='';if(mode==='reveal'&&man)h=S.q.type==='num'?'Símalausir: ýttu á þann sem var næst svarinu.':S.players.length===man?'Ýttu á alla sem svöruðu rétt.':'Símalausir: ýttu á þá sem svöruðu rétt.';
      else if(mode==='clue'&&man&&S.phase==='jclue'&&!S.j.buzz)h='Símalausir: ýttu á þann sem kallaði fyrst, eða á númerið.';
      else if(mode==='lobby'&&n&&n>man)h='Ýttu á andlit til að velja spyril. Síminn verður þá fjarstýring.';
      else if(mode==='lobby'&&!n)h='Barinn er tómur. Skannið kóðann!';
      var hn=q('.hint',box);txt(hn,h);hide(hn,!h);
    }};
  }

  /* the pint that is also the clock */
  function pintClock(){
    var g=el('<div class="pint"><svg viewBox="0 0 300 470" aria-hidden="true"><defs><clipPath id="tvpint"><path d="M26 66H274L240 452H60Z"/></clipPath></defs>'
      +'<path d="M14 56H286L250 464H50Z" fill="#fbf7ec"/><path d="M26 66H274L240 452H60Z" fill="#1d5561"/><g clip-path="url(#tvpint)"><g class="beer"><rect x="0" y="66" width="300" height="420" fill="#ffc62b"/><rect x="196" y="66" width="104" height="420" fill="#e39a12"/>'
      +'<g class="bub" fill="#ffe9a3"><circle cx="90" cy="400" r="6"/><circle cx="130" cy="430" r="4"/><circle cx="112" cy="330" r="5"/><circle cx="180" cy="410" r="6"/><circle cx="160" cy="300" r="4"/><circle cx="214" cy="380" r="5"/></g>'
      +'<path d="M-10 60C20 40 40 84 74 66C104 52 124 88 158 68C190 50 214 86 246 66C270 54 290 72 312 62V104C290 118 276 96 250 106C222 118 206 98 176 110C146 122 128 98 96 110C66 122 44 98 -10 110Z" fill="#fbf7ec"/><path d="M196 74C214 78 230 74 246 66C270 54 290 72 312 62V104C290 118 276 96 250 106C230 114 214 106 196 106Z" fill="#d8c9a9"/></g></g>'
      +'<path class="lip" d="M40 40C20 6 60 -14 86 10C102 -16 146 -14 158 10C178 -14 226 -10 230 16C264 2 286 30 264 52C256 74 232 70 226 58C214 80 186 76 178 60C164 82 130 78 122 60C108 80 78 78 72 58C62 66 46 58 40 40Z" fill="#fbf7ec"/>'
      +'<path d="M52 96L78 420" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity=".55"/></svg><b class="secs"></b></div>');
    var beer=q('.beer',g),secs=q('.secs',g),lip=q('.lip',g),last=null;
    return {el:g,frame:function(){
      if(S.total==null||game.endsAt==null){beer.setAttribute('transform','translate(0 0)');txt(secs,'');return;}
      var left=Math.max(0,game.endsAt-performance.now()),f=clamp(left/S.total,0,1),s=Math.ceil(left/1000);
      beer.setAttribute('transform','translate(0 '+((1-f)*400).toFixed(1)+')');lip.style.opacity=f>.985?1:0;
      if(s!==last){if(last!==null&&s<=5&&s>0&&s<last)snd.tick(s<=3);last=s;txt(secs,s);cls(g,'hurry',s<=5);cls(g,'odd',s%2===1);}
    }};
  }
  function bubble(t,k){return t?'<p class="bubble '+(k||'')+'">'+esc(t)+'</p>':'';}

  /* ---------- scenes ---------- */
  var SC={};

  SC.lobby=function(){
    var saved=null;try{saved=game.saved&&game.saved();}catch(e){}
    var sc={fits:[]};
    sc.el=el('<section class="sc lobby">'+snow(30)+bulbs()+'<div class="moon"></div>'
      +'<div class="lob-l"><h1 class="logo"><span>Síðasti</span><span>sopinn</span></h1>'
      +'<div class="resume" hidden><p class="big">Leikurinn er ekki búinn.</p><p class="rs-t"></p><button type="button" class="btn go rs">Halda áfram</button><button type="button" class="btn rn">Nýr leikur</button></div>'
      +'<div class="setup"><form class="add"><label for="tvadd">Bæta við án síma</label><div><input id="tvadd" maxlength="14" autocomplete="off" autocapitalize="words" spellcheck="false" placeholder="Bæta við án síma"><button type="submit" class="btn">Bæta við</button></div></form>'
      +'<div class="sets"><fieldset class="seg" data-k="seconds"><legend>Sek. á spurningu</legend>'+[20,30,45,60].map(function(v){return '<button type="button" data-v="'+v+'">'+v+'</button>';}).join('')+'</fieldset>'
      +'<fieldset class="seg" data-k="roulette"><legend>Rúlletta</legend><button type="button" data-v="every">Alltaf</button><button type="button" data-v="sometimes">Stundum</button><button type="button" data-v="off">Aldrei</button></fieldset></div>'
      +'<div class="sets row2"><fieldset class="seg" data-k="hold"><legend>Sek. á refsingu</legend>'+[10,20,30,45].map(function(v){return '<button type="button" data-v="'+v+'">'+v+'</button>';}).join('')+'</fieldset><button type="button" class="btn go start">Byrja</button></div></div></div>'
      +'<div class="lob-c">'+ART.puffin('idle')+bubble(quip('lobby'),'b-lobby')+'</div>'
      +'<div class="lob-r"><div class="ticket"><div class="tk-qr"><div class="qr"></div><p class="tk-1">Skannaðu þig inn</p><p class="tk-2">eða opnaðu <b class="url"></b></p><p class="code"></p></div><div class="tk-no" hidden><p class="big">Símar virka ekki hér.</p><p class="no-t"></p></div></div></div></section>');
    var cn=Counter('lobby'),add=q('.add',sc.el),home=add.parentElement,shown='',res=q('.resume',sc.el);sc.el.appendChild(cn.el);
    add.addEventListener('submit',function(e){e.preventDefault();var i=q('input',add),v=i.value.trim();if(!v)return;cmd('addManual',{name:v.slice(0,14)});i.value='';i.focus();});
    qa('.seg',sc.el).forEach(function(f){f.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;var v=b.dataset.v;cmd('set',{key:f.dataset.k,val:f.dataset.k==='roulette'?v:+v});});});
    q('.start',sc.el).addEventListener('click',function(){if(S.players.length)cmd('next');else q('input',add).focus();});
    if(saved){hide(res,false);cls(sc.el,'has-saved',true);
      var np=saved.players&&saved.players.length||saved.players||0;txt(q('.rs-t',res),(np?np+(np%10===1&&np%100!==11?' leikmaður, ':' leikmenn, '):'')+'spurning '+(saved.qn||1)+' af '+S.qTotal+'.');
      q('.rs',res).addEventListener('click',function(){game.resume();});
      q('.rn',res).addEventListener('click',function(){cmd('reset',{fresh:true});hide(res,true);cls(sc.el,'has-saved',false);});}
    sc.patch=function(){
      cn.patch();
      var url=net&&net.status!=='offline'?net.joinUrl:null,key=url||('x'+((net&&net.joinHint)||''));
      if(key!==shown){shown=key;hide(q('.tk-qr',sc.el),!url);hide(q('.tk-no',sc.el),!!url);cls(sc.el,'offline',!url);
        if(url){q('.qr',sc.el).innerHTML=qr(url);txt(q('.url',sc.el),url.replace(/^https?:\/\//,'').replace(/#.*$/,'').replace(/\/$/,''));home.insertBefore(add,home.firstChild);q('input',add).placeholder='Bæta við án síma';}
        else{txt(q('.no-t',sc.el),(net&&!net.joinUrl&&net.joinHint)||'Bættu leikmönnum við með nafni og skráðu stigin hér á skjánum.');q('.tk-no',sc.el).appendChild(add);q('input',add).placeholder='Nafn';}}
      var code=q('.code',sc.el);if(code._v!==S.code){code._v=S.code;code.innerHTML=String(S.code||'').split('').map(function(c){return '<span>'+esc(c)+'</span>';}).join('');}
      qa('.seg',sc.el).forEach(function(f){var cur=String(S.settings[f.dataset.k]);qa('button',f).forEach(function(b){var on=b.dataset.v===cur;cls(b,'sel',on);b.setAttribute('aria-pressed',on);});});
      txt(q('.start',sc.el),S.players.length?'Byrja':'Vantar leikmenn');cls(q('.start',sc.el),'wait',!S.players.length);
    };
    return sc;
  };
  function qr(url){try{var c=window.qrcode(0,'M');c.addData(url);c.make();var n=c.getModuleCount(),d='',r,k;
      for(r=0;r<n;r++)for(k=0;k<n;k++)if(c.isDark(r,k)){var w=1;while(k+w<n&&c.isDark(r,k+w))w++;d+='M'+k+' '+r+'h'+w+'v1h-'+w+'z';k+=w;}
      return '<svg viewBox="-3 -3 '+(n+6)+' '+(n+6)+'" shape-rendering="crispEdges" role="img" aria-label="QR-kóði til að vera með"><path d="'+d+'" fill="#14110f"/></svg>';}catch(e){return '';}}

  SC.round=function(){
    var r=S.round,moods=['point','idle','drink','win','point','dead'],sc={};
    sc.el=el('<section class="sc round r'+(((r.n-1)%6)+1)+'">'+snow(22)+'<div class="rays"></div><b class="rnum">'+esc(r.n)+'</b><div class="rd-p'+(r.n%3===0?' is-cat':'')+'">'+(r.n%3===0?ART.cat():ART.puffin(moods[(r.n-1)%6]))+'</div>'
      +'<div class="rd-t"><p class="rd-k">Umferð '+esc(r.n)+' af '+esc(r.total)+'</p><div class="rd-box"><h1>'+esc(r.title)+'</h1></div><p class="rd-b">'+esc(r.blurb)+'</p></div><div class="knit foot"></div></section>');
    sc.fits=[{n:q('.rd-box h1',sc.el),max:10,min:3}];sc.patch=function(){};
    sc.enter=function(){sc.later(420,snd.slam);};
    return sc;
  };

  SC.question=function(){
    var Q=S.q,sc={},pc=pintClock(),cn=Counter('question'),mc=Q.type==='mc';
    sc.el=el('<section class="sc question '+Q.type+'"><div class="q-l"><p class="q-n"><b>'+esc(S.qn)+'</b><span>af '+esc(S.qTotal)+'</span><span class="q-r">'+esc(S.round.title)+'</span></p><div class="q-box"><h1>'+esc(Q.text)+'</h1></div>'
      +(mc?slabs(Q):'<div class="q-num"><p class="nn">Besta giskið vinnur</p><p class="rg"><b>'+esc(val(Q.min,Q))+'</b><i></i><b>'+esc(val(Q.max,Q))+'</b></p><p class="un">'+esc(Q.unit||'')+'</p></div>')
      +'</div><div class="q-p"><div class="q-puf">'+ART.puffin('idle')+'</div></div></section>');
    q('.q-p',sc.el).appendChild(pc.el);sc.el.appendChild(cn.el);
    sc.fits=[{n:q('.q-box h1',sc.el),max:5.4,min:2.1}];if(mc)sc.fits.push({n:qa('.slab h2',sc.el),max:2.9,min:1.3});
    sc.frame=pc.frame;sc.patch=function(){cn.patch();};
    sc.enter=function(){snd.whoosh();};
    return sc;
  };
  function slabs(Q,cl){return '<div class="slabs '+(cl||'')+'">'+Q.options.map(function(o,i){return '<div class="slab s'+i+'" style="--n:'+i+'">'+ART.shape(i)+'<div class="sbx"><h2>'+esc(o)+'</h2></div></div>';}).join('')+'</div>';}

  SC.reveal=function(){
    var Q=S.q,R=S.reveal,mc=Q.type==='mc',sc={},cn=Counter('reveal'),phones=S.players.filter(function(p){return !p.manual;});
    var won=phones.filter(function(p){return p.correct===true||p.delta>0;}).length,mood=!phones.length?'point':won===0?'dead':won===phones.length?'win':'point';
    var ans=mc?Q.options[R.answer]:val(R.answer,Q,true);
    sc.el=el('<section class="sc reveal '+Q.type+'"><div class="gr"></div><div class="r-l"><p class="r-q">'+esc(Q.text)+'</p>'
      +'<div class="ans '+(mc?'s'+R.answer:'s1')+'">'+(mc?ART.shape(R.answer):'')+'<div class="sbx"><h1>'+esc(ans)+'</h1></div></div><p class="fact">'+esc(R.fact)+'</p>'+(mc?rows(Q,R):'<div class="nl"></div>')+'</div>'
      +'<div class="q-p"><div class="q-puf m-'+mood+'">'+ART.puffin(mood)+'</div>'+bubble(phones.length?quip(won?'right':'wrong'):'','b-rev')+'</div>'
      +(mc?'<div class="fall q-l" aria-hidden="true"><p class="q-n"></p><div class="q-box"></div>'+slabs(Q)+'</div>':'')+'</section>');
    sc.el.appendChild(cn.el);if(mc)q('.fall .s'+R.answer,sc.el).classList.add('right');
    sc.fits=[{n:q('.ans h1',sc.el),max:4.6,min:1.7}];if(mc)sc.fits.push({n:qa('.fall h2',sc.el),max:2.9,min:1.3});
    var nlKey='';
    sc.patch=function(){cn.patch();
      if(mc&&S.reveal.counts){var t=Math.max.apply(null,S.reveal.counts.concat([1]));qa('.rw',sc.el).forEach(function(w,i){var c=S.reveal.counts[i];if(q('b',w))txt(q('b',w),c);var br=q('.br',w);if(br)br.style.transform='scaleX('+(c/t)+')';});}
      if(!mc){var k=S.players.map(function(p){return p.id+':'+p.guess;}).join();if(k!==nlKey){nlKey=k;numline(q('.nl',sc.el),Q,S.reveal);}}};
    sc.enter=function(){sc.later(mc?720:500,function(){snd.slam();if(phones.length)sc.later(180,won?snd.ok:snd.bad);});};
    return sc;
  };
  function rows(Q,R){var any=R.counts&&R.counts.some(Boolean);return '<div class="rws'+(any?'':' none')+'">'+Q.options.map(function(o,i){return '<div class="rw s'+i+(i===R.answer?' right':'')+'">'+ART.shape(i)+'<span class="ot">'+esc(o)+'</span>'+(any?'<span class="tr"><i class="br"></i></span><b></b>':'')+'</div>';}).join('')+'</div>';}
  function numline(box,Q,R){
    var g=S.players.filter(function(p){return p.guess!=null&&p.guess!==''&&isFinite(+p.guess);}).map(function(p){return {p:p,v:+p.guess};}).sort(function(a,b){return a.v-b.v;});
    var a=+R.answer,lo=a,hi=a;g.forEach(function(x){lo=Math.min(lo,x.v);hi=Math.max(hi,x.v);});
    var pad=(hi-lo)*.12||Math.max((Q.max-Q.min)*.05,1);lo=Math.max(+Q.min,lo-pad);hi=Math.min(+Q.max,hi+pad);if(hi<=lo){lo=a-1;hi=a+1;}
    function X(v){return clamp((v-lo)/(hi-lo),0,1);}
    var size,lanes,W=stacked()?46:58,maxL;
    for(size=6.4;size>=3;size-=.4){lanes=[];maxL=0;g.forEach(function(x){var px=X(x.v)*W,i=0;while(lanes[i]!=null&&px-lanes[i]<size)i++;lanes[i]=px;x.l=i;maxL=Math.max(maxL,i+1);});if(maxL*(size*.72+1.5)<=13)break;}
    var near=R.closest||[],whole=(Q.step||1)%1===0;function end(v){return val(whole?Math.round(v):Math.round(v*100)/100,Q);}
    box.style.setProperty('--sz',size.toFixed(1));
    box.innerHTML='<div class="nl-in"><i class="ax"></i><i class="hit" style="left:'+(X(a)*100)+'%"></i>'+g.map(function(x,i){var win=near.indexOf(x.p.id)>=0;return '<span class="gs'+(win?' win':'')+'" style="left:'+(X(x.v)*100).toFixed(2)+'%;--l:'+x.l+';--n:'+i+'">'+ART.avatar(x.p.avatar)+'<b>'+esc(val(x.v,Q))+'</b></span>';}).join('')+'<span class="e0">'+esc(end(lo))+'</span><span class="e1">'+esc(end(hi))+'</span></div>'+(g.length?'':'<p class="nog">Enginn giskaði í símanum. Ýttu á þann sem var næst svarinu.</p>');
  }

  SC.roulette=function(){
    var R=S.roulette,sc={fits:[]},pool=R.pool.filter(player);if(pool.indexOf(R.victim)<0)pool.push(R.victim);
    var len=pool.length,rep=Math.max(1,Math.ceil(6/len)),N=len*rep,seg=360/N,fills=[['#ffc62b','#14110f'],['#fbf7ec','#14110f'],['#0f4a33','#fbf7ec'],['#14110f','#ffc62b']],s='',i;
    function pt(a,r){a=a*Math.PI/180;return (r*Math.cos(a)).toFixed(2)+' '+(r*Math.sin(a)).toFixed(2);}
    var longest=0;pool.forEach(function(p){longest=Math.max(longest,nameOf(p).length);});
    var fs=Math.min(66,2*Math.PI*330*(seg/360)*.62,300/(longest*.66));
    for(i=0;i<N;i++){var a=i*seg,f=fills[(i===N-1&&N%4===1)?1+(i%2):i%4];
      s+='<path d="M0 0L'+pt(a-seg/2,470)+'A470 470 0 0 1 '+pt(a+seg/2,470)+'Z" fill="'+f[0]+'"/><text transform="rotate('+a+')" x="440" y="0" dy=".35em" text-anchor="end" font-size="'+fs.toFixed(1)+'" fill="'+f[1]+'">'+esc(nameOf(pool[i%len]))+'</text>';}
    var pins='';for(i=0;i<N;i++){var c=pt((i+.5)*seg,484).split(' ');pins+='<circle cx="'+c[0]+'" cy="'+c[1]+'" r="8" fill="#ffc62b"/>';}
    sc.el=el('<section class="sc roulette"><div class="rib v"></div><div class="rib h"></div><div class="wh"><i class="cap"></i><div class="rim"></div><div class="spin"><svg viewBox="-500 -500 1000 1000" aria-hidden="true">'+s+pins+'</svg></div><div class="hub">'+ART.puffin('idle')+'</div><div class="ptr"><svg viewBox="0 0 120 80" aria-hidden="true"><path d="M0 40L104 4C124 20 124 60 104 76Z" fill="#14110f"/><path d="M22 40L98 14C108 24 108 32 106 40Z" fill="#fbf7ec"/><path d="M22 40L106 40C108 50 106 58 98 66Z" fill="#d8c9a9"/></svg></div></div>'
      +'<div class="ro-t"><h1>Hver drekkur?</h1><p>'+(len===1?'Eitt nafn á hjólinu. Gangi þér vel.':'Hjólið á enga vini.')+'</p></div><div class="verdict" hidden></div></section>');
    var spin=q('.spin',sc.el),ptr=q('.ptr',sc.el),vi=[],k;for(k=0;k<N;k++)if(pool[k%len]===R.victim)vi.push(k);
    var target=vi[Math.floor(Math.random()*vi.length)],off=(Math.random()*.6-.3)*seg,end=360*6-target*seg+off,T=4700,t0=performance.now()+(R.stage==='spin'?500:0)-(R.stage==='spin'&&S.left!=null?clamp(5500-S.left,0,T):0),lastPin=null,landed=R.stage!=='spin';
    function rot(d){spin.style.transform='rotate('+d.toFixed(3)+'deg)';}
    function land(){landed=true;rot(end);sc.landed=true;cls(sc.el,'landed',true);var h=q('.ro-t h1',sc.el);h.textContent=nameOf(R.victim);q('.ro-t p',sc.el).textContent='Hjólið hefur talað.';fit(h,7,2.4);}
    if(landed)land();else if(RM)rot(0);
    sc.frame=function(){if(landed)return;var t=Math.max(0,performance.now()-t0)/T;if(t>=1){land();snd.ok();return;}if(RM)return;
      var d=end*(1-Math.pow(1-t,3.6));rot(d);var pn=Math.floor(d/seg+.5);if(lastPin!==null&&pn!==lastPin){snd.tick();if(ptr.animate&&t>.35)ptr.animate([{transform:'rotate(-13deg)'},{transform:'rotate(0)'}],{duration:130,easing:'ease-out'});}lastPin=pn;};
    sc.enter=function(){if(!landed)snd.roll(4600);};
    var shown=false;
    sc.patch=function(){var R=S.roulette;if(!R||R.stage==='spin'||shown||!R.penalty)return;shown=true;if(!landed)land();
      var fin=R.penalty.kind==='finish',kind=R.penalty.kind,m={sip:'drink',give:'point',dare:'point',mercy:'win'}[kind]||'drink',v=q('.verdict',sc.el),p=player(R.victim);
      v.className='verdict k-'+(/^(sip|finish|give|dare|mercy)$/.test(kind)?kind:'sip');
      v.innerHTML='<div class="v-art">'+(fin?ART.cat('fed'):'<i class="disc"></i>'+ART.puffin(m))+'</div><div class="v-t"><div class="v-who">'+(p?ART.avatar(p.avatar):'')+'<div class="sbx"><h2>'+esc(nameOf(R.victim))+'</h2></div></div><div class="v-box"><h1>'+esc(R.penalty.title)+'</h1></div><p>'+esc(R.penalty.text)+'</p></div>'+(fin?'<div class="knit foot"></div>':'');
      v.hidden=false;sc.fits=[{n:q('.v-who h2',v),max:5.4,min:2},{n:q('.v-box h1',v),max:fin?10:8.4,min:2.6}];doFits(sc);
      sc.later(330,function(){snd.slam();sc.later(200,fin?snd.doom:kind==='mercy'?snd.ok:snd.bad);});};
    return sc;
  };

  /* scores: advent candles, tallest wins, and they swap places when somebody overtakes */
  SC.scores=function(){
    var sc={},old=memo.scores||{},prev=S.players.slice().sort(function(a,b){return (old[b.id]||0)-(old[a.id]||0);}).map(function(p){return p.id;}),map={},stagey=true;
    sc.el=el('<section class="sc scores"><div class="glow"></div><header><h1>'+(S.round&&S.round.n>=S.round.total?'Lokatjónið':'Tjónið hingað til')+'</h1><p>'+(S.round?'Eftir umferð '+esc(S.round.n)+' af '+esc(S.round.total):'')+'</p></header><div class="cands"></div><div class="rest"></div><div class="knit foot"></div></section>');
    var area=q('.cands',sc.el);
    function place(order,score,animate){
      var top=order.slice(0,10),n=top.length,max=Math.max.apply(null,top.map(function(id){return score(id);}).concat([1])),gap=100/Math.max(n,6),x0=(100-gap*n)/2;
      S.players.forEach(function(p){
        var c=map[p.id],i=top.indexOf(p.id);if(!c){c=map[p.id]=el('<div class="cd'+(p.name.length>9?' lng':'')+'"><div class="wax"></div><div class="tp"><i class="fl"><svg viewBox="0 0 40 60" aria-hidden="true"><path d="M20 0C34 18 38 28 38 40C38 52 30 60 20 60C10 60 2 52 2 40C2 28 6 18 20 0Z" fill="#f4601a"/><path d="M20 22C28 32 30 38 30 44C30 53 26 58 20 58C14 58 10 53 10 44C10 38 12 32 20 22Z" fill="#fff3c4"/></svg></i><b class="pt"></b><i class="drip"></i></div><div class="bs"><span class="av">'+ART.avatar(p.avatar)+'</span><span class="nm">'+esc(p.name)+'</span><span class="up" hidden></span></div></div>');area.appendChild(c);c._s=score(p.id);}
        var f=n?clamp(score(p.id)/max,0,1):0,h=.12+.88*f;
        c.style.width=gap+'%';c.style.transform='translateX('+(i<0?(x0+gap*n+20)*100/gap:(x0+gap*i)*100/gap)+'%)';c.style.opacity=i<0?0:1;
        q('.wax',c).style.transform='scaleY('+h.toFixed(4)+')';q('.tp',c).style.transform='translateY('+((1-h)*100).toFixed(2)+'%)';cls(c,'lead',i===0&&score(p.id)>0);
        count(q('.pt',c),c._s,score(p.id),animate?1100:0);c._s=score(p.id);
      });
      Object.keys(map).forEach(function(id){if(!player(id)){map[id].remove();delete map[id];}});
    }
    function ranked(){return S.players.slice().sort(function(a,b){return (b.score-a.score)||((a.rank||0)-(b.rank||0));});}
    function now(id){var p=player(id);return p?p.score:0;}
    function settle(anim){var r=ranked();place(r.map(function(p){return p.id;}),now,anim);
      r.forEach(function(p,i){var was=prev.indexOf(p.id),u=q('.up',map[p.id]);if(memo.had&&was>i){hide(u,false);txt(u,'upp um '+(was-i));}});
      q('.rest',sc.el).innerHTML=r.slice(10).map(function(p,i){return '<span'+(p.name.length>9?' class="lng"':'')+'><i>'+(i+11)+'</i>'+ART.avatar(p.avatar)+'<b>'+esc(p.name)+'</b><em>'+num(p.score)+'</em></span>';}).join('');
      var o={};S.players.forEach(function(p){o[p.id]=p.score;});memo.scores=o;}
    cls(sc.el,'has-rest',S.players.length>10);
    place(prev,function(id){return old[id]||0;},false);
    var sig=function(){return S.players.map(function(p){return p.id+p.score;}).join();},k='';
    sc.enter=function(){sc.later(650,function(){stagey=false;k=sig();settle(true);memo.had=true;snd.roll(700);sc.later(1150,snd.ok);});};
    sc.patch=function(){if(stagey)return;if(sig()!==k){k=sig();settle(true);}};
    return sc;
  };
  function count(n,a,b,ms){if(!ms||RM||a===b){txt(n,num(b));return;}var t0=performance.now();(function f(){if(!n.isConnected){return;}var t=clamp((performance.now()-t0)/ms,0,1);txt(n,num(a+(b-a)*(1-Math.pow(1-t,3))));if(t<1)requestAnimationFrame(f);})();}

  SC.jintro=function(){
    var sc={},B=(window.CONTENT&&window.CONTENT.board)||{},title=(S.j&&S.j.title)||B.title||'Djóbardí',cats=(S.j&&S.j.cats)||(B.cats||[]).map(function(c){return c.title;});
    sc.el=el('<section class="sc jintro"><div class="rays turn"></div>'+bulbs()+'<div class="ji-p">'+ART.puffin('win')+'</div><div class="ji-c">'+ART.cat()+'</div>'
      +'<h1 class="ji-t" aria-label="'+esc(title)+'">'+String(title).split('').map(function(c,i){return '<span aria-hidden="true" style="--n:'+i+'">'+esc(c)+'</span>';}).join('')+'</h1>'
      +'<p class="ji-s">Kallaðu fyrst, hugsaðu svo. Röng svör kosta.</p><div class="ji-k">'+cats.map(function(c,i){return '<span style="--n:'+i+'">'+esc(c)+'</span>';}).join('')+'</div><div class="knit foot"></div></section>');
    sc.patch=function(){};sc.enter=function(){String(title).split('').forEach(function(c,i){sc.later(350+i*110,snd.pop);});sc.later(1500,snd.jingle);};
    return sc;
  };

  SC.jboard=function(){
    var sc={},cn=Counter('board'),J=S.j;
    sc.el=el('<section class="sc jboard"><header><div class="sbx"><h1></h1></div></header><div class="bd">'+J.cats.map(function(c,i){return '<div class="col" style="--c:'+i+'"><div class="ct"><h2>'+esc(c)+'</h2></div>'+J.values.map(function(v,r){return '<button type="button" class="cell" data-c="'+i+'" data-r="'+r+'" style="--n:'+(i+r)+'" aria-label="'+esc(c)+', '+v+'"><i class="rb"></i><b>'+v+'</b></button>';}).join('')+'</div>';}).join('')+'</div></section>');
    sc.el.appendChild(cn.el);
    q('.bd',sc.el).addEventListener('click',function(e){var b=e.target.closest('.cell');if(!b||b.disabled)return;cmd('pick',{c:+b.dataset.c,r:+b.dataset.r});});
    sc.el.addEventListener('keydown',function(e){var b=e.target.closest&&e.target.closest('.cell'),d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!b||!d)return;e.preventDefault();e.stopPropagation();
      var c=+b.dataset.c,r=+b.dataset.r,i;for(i=0;i<4;i++){c=(c+d[0]+4)%4;r=(r+d[1]+4)%4;var t=q('.cell[data-c="'+c+'"][data-r="'+r+'"]',sc.el);if(!t.disabled){t.focus();return;}}});
    sc.patch=function(){cn.patch();var J=S.j,left=0;
      txt(q('header h1',sc.el),J.picker&&player(J.picker)?nameOf(J.picker)+' velur':'Veljið pakka');
      qa('.cell',sc.el).forEach(function(b){var u=!!(J.used[+b.dataset.c]||[])[+b.dataset.r];if(!u)left++;cls(b,'used',u);if(b.disabled!==u)b.disabled=u;});
      if(!left)txt(q('header h1',sc.el),'Allt búið');};
    sc.fits=[{n:q('header h1',sc.el),max:3.8,min:1.8},{n:qa('.ct h2',sc.el),max:2.3,min:1.2}];
    sc.enter=function(){snd.whoosh();};
    return sc;
  };

  SC.jclue=function(){
    var sc={},cn=Counter('clue'),C=S.j.clue,cat=S.j.cats[C.c],was='',result='';
    sc.el=el('<section class="sc jclue"><header><h2>'+esc(cat)+'</h2><b class="vl">'+num(C.value)+'</b><span class="dd" hidden>Tvöfalt eða ekkert</span><i class="fuse"><i></i></i></header><div class="q-box"><h1>'+esc(C.text)+'</h1></div>'
      +'<div class="zone"><div class="z-open"><p class="z-big">Fyrstur á hnappinn svarar.</p><button type="button" class="btn z-none">Enginn veit</button></div>'
      +'<div class="z-buzz" hidden><span class="av"></span><div class="sbx"><h1></h1></div><p class="zb-t">Segðu svarið!</p><div class="z-j"><button type="button" class="btn yes">'+ico('yes')+'<span>Rétt</span></button><button type="button" class="btn no">'+ico('no')+'<span>Rangt</span></button></div></div>'
      +'<div class="z-chk" hidden><div class="zc-a"><p class="zc-k">Rétt svar</p><div class="sbx"><h1></h1></div></div><div class="zc-v"><p class="zc-q"></p><p class="zc-n"></p><div class="z-j"><button type="button" class="btn yes">'+ico('yes')+'<span>Rétt</span></button><button type="button" class="btn no">'+ico('no')+'<span>Rangt</span></button></div></div></div>'
      +'<div class="z-ans" hidden><div class="sbx"><h1></h1></div><p></p></div></div></section>');
    sc.el.appendChild(cn.el);
    q('.z-none',sc.el).addEventListener('click',function(){cmd('jreveal');});qa('.yes',sc.el).forEach(function(b){b.addEventListener('click',function(){cmd('judge',{ok:true});});});qa('.no',sc.el).forEach(function(b){b.addEventListener('click',function(){cmd('judge',{ok:false});});});
    var fClue={n:q('.q-box h1',sc.el),max:6,min:2.4};sc.fits=[fClue];
    sc.from=lastCell;var fu=q('.fuse',sc.el),fi=q('.fuse i',sc.el);sc.frame=function(){var on=S.total!=null&&game.endsAt!=null;cls(fu,'off',!on);if(on)fi.style.transform='scaleX('+clamp((game.endsAt-performance.now())/S.total,0,1).toFixed(4)+')';};
    if(S.j.double){hide(q('.dd',sc.el),false);if(S.phase==='jclue'&&!S.j.buzz&&!S.j.out.length){
      var d=el('<div class="dbl"><div class="d-e">'+ART.cat()+'</div><h1>Tvöfalt eða ekkert</h1><p>Nú eru '+num(C.value)+' stig undir.</p></div>');sc.el.appendChild(d);
      sc.enter=function(){snd.doom();sc.later(1500,function(){d.classList.add('off');sc.later(500,function(){d.remove();});});};d.addEventListener('click',function(){d.classList.add('off');});}}
    if(!sc.enter)sc.enter=snd.whoosh;
    sc.patch=function(){cn.patch();var J=S.j,st=S.phase==='jreveal'?'ans':J.buzz&&J.check?'chk:'+J.buzz:J.buzz?'buzz:'+J.buzz:'open';
      if(J.check)txt(q('.zc-n',sc.el),J.check.voters?'Þið dæmið í símanum: '+J.check.yes+' rétt, '+J.check.no+' rangt':'Gestgjafinn dæmir: Y eða N');
      if(st!==was){var first=!was;was=st;hide(q('.z-open',sc.el),st!=='open');hide(q('.z-buzz',sc.el),st.indexOf('buzz')!==0);hide(q('.z-chk',sc.el),st.indexOf('chk')!==0);
        if(st.indexOf('chk')===0){txt(q('.z-chk h1',sc.el),J.check.answer);txt(q('.zc-q',sc.el),nameOf(J.buzz)+': rétt eða rangt?');sc.fits=[fClue,{n:q('.z-chk h1',sc.el),max:5.6,min:1.9}];snd.slam();}hide(q('.z-ans',sc.el),st!=='ans');
        if(st==='open'&&!first&&J.out.length){txt(q('.z-big',sc.el),J.out.length>=S.players.filter(function(p){return p.id!==S.master;}).length?'Allir búnir að reyna.':'Rangt. Einhver annar?');snd.bad();}
        if(J.buzz&&st.indexOf('buzz')===0){var p=player(J.buzz);q('.z-buzz .av',sc.el).innerHTML=p?ART.avatar(p.avatar):'';txt(q('.z-buzz h1',sc.el),nameOf(J.buzz));snd.buzz();sc.fits=[fClue,{n:q('.z-buzz h1',sc.el),max:9,min:2.6}];}
        if(st==='ans'){txt(q('.z-ans h1',sc.el),J.answer);var won=J.result==='right'&&J.buzz;var w=S.players.filter(function(p){return p.delta>0;})[0];
          txt(q('.z-ans p',sc.el),J.result==='right'?((won?nameOf(J.buzz):w?w.name:'Einhver')+' fær '+num(C.value)+' stig.'):'Enginn fær stig. Allir skammast sín.');
          cls(q('.z-ans',sc.el),'win',J.result==='right');sc.fits=[fClue,{n:q('.z-ans h1',sc.el),max:6.4,min:2}];snd.slam();sc.later(180,J.result==='right'?snd.ok:snd.bad);}
        if(sc.live)doFits(sc);}
    };
    return sc;
  };
  SC.jreveal=SC.jclue;

  /* who is most likely to: secret vote on the phones, drum roll, somebody drinks */
  SC.pintro=function(){
    var sc={};sc.el=el('<section class="sc pintro"><div class="rays"></div><div class="rd-p">'+ART.puffin('point')+'</div><div class="rd-t"><p class="rd-k">Leynileg kosning</p><div class="rd-box"><h1>Hver er líklegastur?</h1></div><p class="rd-b">Þið kjósið í símanum. Sá sem fær flest atkvæði drekkur og fær aldrei að vita hver sveik.</p></div><div class="knit foot"></div></section>');
    sc.fits=[{n:q('.rd-box h1',sc.el),max:9,min:4}];sc.enter=function(){snd.doom();};sc.patch=function(){};return sc;
  };
  SC.poll=function(){
    var W=S.poll,sc={},cn=Counter('poll'),was='';
    sc.el=el('<section class="sc poll"><p class="po-k"><b>'+(W.total>1?W.n+' af '+W.total:'Leynileg kosning')+'</b></p><div class="po-q"><p>Hver er líklegastur til að</p><div class="q-box"><h1>'+esc(W.text)+'</h1></div></div><div class="po-w"><b class="po-c"></b><p class="po-n"></p></div><div class="po-r" hidden></div></section>');
    sc.el.appendChild(cn.el);sc.fits=[{n:q('.q-box h1',sc.el),max:6.6,min:2.6}];
    var c=q('.po-c',sc.el),last=null;
    sc.frame=function(){if(S.phase!=='poll'||S.poll.stage!=='vote'||game.endsAt==null)return;var v=Math.max(0,Math.ceil((game.endsAt-performance.now())/1000));if(v!==last){last=v;txt(c,v);if(v<=5&&v>0)snd.tick(v<=3);}};
    sc.enter=function(){snd.whoosh();};
    sc.patch=function(){cn.patch();var w=S.poll;if(!w)return;
      if(w.stage==='vote')txt(q('.po-n',sc.el),w.voted.length+' af '+w.voters+' búin að kjósa');
      if(w.stage===was)return;was=w.stage;cls(sc.el,'drum',was==='drum');cls(sc.el,'show',was==='show');
      if(was==='drum'){txt(c,'?');txt(q('.po-n',sc.el),'Talið upp úr kjörkassanum');snd.roll(2800);}
      if(was==='show'){var P=w.picked.map(player).filter(Boolean),box=q('.po-r',sc.el),top=P.length?w.tally[P[0].id]:0,names=P.map(function(p){return p.name;});
        hide(q('.po-w',sc.el),true);hide(box,false);
        box.innerHTML='<div class="po-f">'+P.slice(0,4).map(function(p){return '<span class="av">'+ART.avatar(p.avatar)+'</span>';}).join('')+'</div><div class="sbx"><h2>'+esc(!P.length?'Enginn kaus':names.length>3?names.slice(0,2).join(', ')+' og '+(names.length-2)+' til':names.length>1?names.slice(0,-1).join(', ')+' og '+names[names.length-1]:names[0])+'</h2></div><p>'+(!P.length?'Hugleysingjar. Allir taka einn sopa.':(top===1?'Eitt atkvæði':top+' atkvæði')+(P.length>1?' á mann':'')+'. Tveir sopar'+(P.length===1&&P[0].dry?' af eigin drykk':'')+' og engar kærur.')+'</p>';
        sc.fits=[sc.fits[0],{n:q('.po-r h2',sc.el),max:P.length>1?5:7,min:2}];if(sc.live)doFits(sc);snd.slam();sc.later(220,snd.fanfare);}
    };
    return sc;
  };

  /* thumb war: two phones hammering, the bar gets pushed towards the slower one */
  SC.war=function(){
    var W=S.war,sc={},P=W.pids.map(function(id){return player(id)||{name:'?',avatar:0,id:id};}),seen=[0,0],was='',last=null;
    function side(i){var p=P[i];return '<div class="w-s w'+i+'"><span class="av">'+ART.avatar(p.avatar)+'</span><div class="sbx"><h2>'+esc(p.name)+'</h2></div><b class="w-n">0</b></div>';}
    sc.el=el('<section class="sc war">'+side(0)+side(1)+'<div class="w-top"><h1>Þumlastríð</h1><p class="w-l"></p></div><b class="w-c"></b><div class="w-bar"><i></i></div></section>');
    sc.fits=[{n:qa('.w-s h2',sc.el),max:4.6,min:1.8}];
    var c=q('.w-c',sc.el),N=qa('.w-n',sc.el),A=qa('.w-s .av',sc.el),bar=q('.w-bar i',sc.el);
    sc.frame=function(){if(S.phase!=='war'||S.war.stage==='done'||S.war.stage==='count'||game.endsAt==null)return;var v=Math.max(0,Math.ceil((game.endsAt-performance.now())/1000));if(v!==last){last=v;txt(c,v);if(S.war.stage==='go'?v<=3:v<=3)snd.tick(true);if(c.animate&&!RM)c.animate([{transform:'scale(1.5)'},{transform:'none'}],{duration:260});}};
    sc.enter=function(){snd.doom();};
    sc.patch=function(){var w=S.war;if(!w)return;
      if(w.stage!==was){was=w.stage;last=null;cls(sc.el,'go',was==='go');cls(sc.el,'done',was==='done');
        txt(q('.w-l',sc.el),was==='intro'?'Símana upp. Sá sem tapar drekkur muninn.':was==='go'?'Hamrið á skjáinn!':was==='count'?'Tíminn er búinn!':'');if(was==='count')txt(c,'');
        if(was==='go')snd.slam();
        if(was==='done'){var L=player(w.loser),wd=w.sips===1?'einn sopa':['','','tvo','þrjá','fjóra','fimm'][w.sips]+' sopa';
          txt(q('.w-top h1',sc.el),L?L.name+' tapar':'Jafntefli');txt(q('.w-l',sc.el),L?'Munurinn var '+Math.abs(w.taps[0]-w.taps[1])+'. Það gera '+wd+(L.dry?' af eigin drykk':'')+(Math.abs(w.taps[0]-w.taps[1])>w.sips?', sem er hámarkið.':'.'):'Einn sopi á mann, og enginn grobbar sig.');
          qa('.w-s',sc.el).forEach(function(n,i){cls(n,'lost',!!L&&P[i].id===w.loser);cls(n,'won',!!L&&P[i].id!==w.loser);});txt(c,'');snd.slam();sc.later(250,snd.fanfare);sc.fits.push({n:q('.w-top h1',sc.el),max:6,min:2.4});if(sc.live)doFits(sc);}}
      w.taps.forEach(function(n,i){if(n!==seen[i]){seen[i]=n;txt(N[i],n);if(A[i].animate&&!RM)A[i].animate([{transform:'scale(1.16) rotate('+(i?6:-6)+'deg)'},{transform:'none'}],{duration:140});}});
      var t=w.taps[0]+w.taps[1];bar.style.transform='scaleX('+(t?clamp(.5+(w.taps[0]-w.taps[1])/Math.max(24,t)*1.4,.04,.96):.5).toFixed(3)+')';
    };
    return sc;
  };

  /* between questions: hands off the glass, a new one is coming */
  SC.ready=function(){
    var sc={},cn=Counter('question'),lines=['Glösin niður, símana upp!','Uss! Núna skiptir þetta máli.','Setjið upp gáfusvipinn.','Allir með símann á lofti? Líka þú þarna.','Andið djúpt. Lundinn fylgist með.','Klósettið bíður. Spurningin gerir það ekki.'];
    sc.el=el('<section class="sc ready"><div class="rays"></div><div class="rdy-t"><p class="rdy-k">Næst á dagskrá</p><h1>Spurning '+esc(S.qn)+'</h1><p class="rdy-l">'+esc(lines[S.qn%lines.length])+'</p></div><b class="rdy-n"></b></section>');
    sc.el.appendChild(cn.el);var n=q('.rdy-n',sc.el),last=null;
    sc.frame=function(){if(game.endsAt==null){return;}var v=Math.max(1,Math.ceil((game.endsAt-performance.now())/1000));if(v!==last){last=v;n.textContent=v;if(n.animate&&!RM)n.animate([{transform:'scale(1.5)'},{transform:'none'}],{duration:300,easing:'cubic-bezier(.2,1.5,.4,1)'});snd.tick(v<=3);}};
    sc.enter=function(){snd.whoosh();};sc.patch=function(){cn.patch();};return sc;
  };

  SC.final=function(){
    var sc={},r=S.players.slice().sort(function(a,b){return (b.score-a.score)||((a.rank||0)-(b.rank||0));}),cn=Counter('final'),win=r[0],last=r.length>1?r[r.length-1]:null;
    var tie=win?r.filter(function(p){return p.score===win.score;}):[];
    var title=!win?'Enginn vann':tie.length>1&&tie.length<r.length?tie.map(function(p){return p.name;}).slice(0,2).join(' og ')+' deila sigrinum':tie.length>1?'Allir jafnir':win.name+' vinnur';
    function pod(i){var p=r[i];return p?'<div class="pd p'+(i+1)+'"><div class="pd-w"><span class="av">'+ART.avatar(p.avatar)+'</span><b class="nm">'+esc(p.name)+'</b></div><div class="blk"><i class="knit"></i><b>'+(i+1)+'</b><span>'+num(p.score)+'</span></div></div>':'<div class="pd none"></div>';}
    sc.el=el('<section class="sc final">'+snow(26)+bulbs()+'<div class="moon"></div><canvas class="conf"></canvas><div class="fi-t"><h1>'+esc(title)+'</h1><p>'+esc(win?quip('final',win.name):'')+'</p></div><div class="fi-p">'+ART.puffin('win')+'</div><div class="pods">'+pod(1)+pod(0)+pod(2)+'</div>'
      +'<div class="fi-c">'+(last?bubble(quip('last',last.name)||last.name+' fer í jólaköttinn.','b-last')+'<div class="cat">'+ART.cat('fed')+'<div class="ln"><span class="av">'+ART.avatar(last.avatar)+'</span><b>'+esc(last.name)+'</b></div></div>':'')+'</div><button type="button" class="btn go again">Spila aftur</button></section>');
    sc.el.appendChild(cn.el);sc.fits=[{n:q('.fi-t h1',sc.el),max:7,min:2.6}];
    q('.again',sc.el).addEventListener('click',function(){cmd('reset');});
    sc.patch=function(){cn.patch();};
    sc.enter=function(){snd.roll(2500);sc.later(500,snd.slam);sc.later(1400,snd.slam);sc.later(2700,function(){snd.slam();snd.fanfare();if(!RM)confetti(q('.conf',sc.el),sc);});};
    return sc;
  };
  function confetti(cv,sc){
    var w=cv.width=Math.min(1280,cv.clientWidth||1280),h=cv.height=Math.round(w*(cv.clientHeight||720)/(cv.clientWidth||1280)),g=cv.getContext('2d'),C=['#ffc62b','#c4161c','#fbf7ec','#a9d8e6','#f4601a'],P=[],i,t0=performance.now(),last=t0;
    for(i=0;i<150;i++){var s=i%2?1:-1;P.push({x:w*(s>0?-.02:1.02),y:h*.75,vx:s*(120+Math.random()*620),vy:-(380+Math.random()*620)*h/720,r:Math.random()*6,vr:Math.random()*10-5,z:7+Math.random()*9,c:C[i%5],d:Math.random()*.5});}
    sc.extra=function(t){if(!P)return;var dt=Math.min(.04,(t-last)/1000);last=t;g.clearRect(0,0,w,h);var age=(t-t0)/1000,alive=false;
      P.forEach(function(p){if(age<p.d){alive=true;return;}p.vy+=560*dt*h/720;p.vx*=1-.9*dt;if(p.vy>170)p.vy=170;p.x+=p.vx*dt+Math.sin(age*3+p.r)*.8;p.y+=p.vy*dt;p.r+=p.vr*dt;if(p.y<h+20)alive=true;g.save();g.translate(p.x,p.y);g.rotate(p.r);g.scale(1,Math.cos(age*5+p.vr));g.fillStyle=p.c;g.fillRect(-p.z/2,-p.z/3,p.z,p.z*.66);g.restore();});
      if(!alive)P=null;};
  }

  /* ---------- switching scenes ---------- */
  function keyOf(){var p=S.phase;
    if(p==='round')return p+S.round.n;if(p==='war')return p+(S.war&&S.war.n);if(p==='poll')return p+(S.poll&&S.poll.k);if(p==='ready')return p+S.qn;if(p==='question'||p==='reveal')return p+S.qn+(S.q&&S.q.id);if(p==='roulette')return p+(S.roulette&&S.roulette.n);if(p==='scores')return p+(S.round&&S.round.n)+'q'+S.qn;
    if((p==='jclue'||p==='jreveal')&&S.j&&S.j.clue)return 'clue'+S.j.clue.c+'-'+S.j.clue.r;return p;}
  function show(){
    var mk=SC[S.phase];if(!mk)return;var k=keyOf();
    if(scene&&k===sceneKey){scene.patch();controls();return;}
    if(S.phase==='lobby')memo={scores:null};
    var old=scene,wasPhase=old&&old.phase,sc=mk();scene=sc;sceneKey=k;sc.phase=S.phase;sc.timers=[];
    sc.later=function(ms,fn){sc.timers.push(setTimeout(function(){if(scene===sc)fn();},ms));};
    root.dataset.phase=S.phase;
    var first=!old,keep=S.phase==='reveal'&&wasPhase!=='question';
    if(keep)sc.el.classList.add('late');if(first)sc.el.classList.add('first');
    stage.appendChild(sc.el);sc.live=true;sc.patch();doFits(sc);
    if(sc.from&&!first&&sc.el.animate&&!RM){var f=sc.from,b=stage.getBoundingClientRect();if(f.width&&b.width)sc.el.animate([{transform:'translate('+(f.left-b.left)+'px,'+(f.top-b.top)+'px) scale('+f.width/b.width+','+f.height/b.height+')'},{transform:'none'}],{duration:460,easing:'cubic-bezier(.2,.8,.2,1)'});}
    lastCell=null;
    if(old){old.timers.forEach(clearTimeout);old.frame=old.extra=null;old.el.inert=true;old.el.classList.add('old');
      if(S.phase==='jboard'&&wasPhase&&/^jc|^jr/.test(wasPhase)){}
      setTimeout(function(){old.el.remove();},760);}
    if(sc.enter)sc.enter();
    controls();
  }
  function onState(s){
    if(!s)return;
    if(s.phase==='jclue'&&S&&S.phase==='jboard'&&s.j&&s.j.clue){var c=q('.jboard .cell[data-c="'+(+s.j.clue.c)+'"][data-r="'+(+s.j.clue.r)+'"]');lastCell=c?c.getBoundingClientRect():null;}
    S=s;show();
  }
  var autoEl=null,autoEnd=0,autoTot=1;
  function loop(t){if(autoEl){var af=autoEnd?clamp((autoEnd-performance.now())/autoTot,0,1):0;q('i',autoEl).style.transform='scaleX('+af.toFixed(4)+')';}if(scene){if(scene.frame)scene.frame(t);if(scene.extra)scene.extra(t);}requestAnimationFrame(loop);}

  /* ---------- reactions ---------- */
  function react(r){if(fx.childElementCount>28)return;var n=document.createElement('span');n.textContent=Array.from(String((r&&r.e)||'')).slice(0,4).join('');n.style.left=(6+Math.random()*84)+'%';n.style.setProperty('--dx',(Math.random()*10-5).toFixed(1)+'vw');n.style.setProperty('--r',(Math.random()*50-25).toFixed(0)+'deg');fx.appendChild(n);setTimeout(function(){n.remove();},2900);}

  /* ---------- host controls ---------- */
  function nextLabel(){var p=S.phase,j=S.j;if(p==='lobby')return 'Byrja';if(p==='round')return 'Fyrsta spurning';if(p==='question')return 'Sýna svarið';if(p==='ready')return 'Byrja strax';if(p==='pintro')return 'Kjósa';if(p==='poll')return S.poll.stage==='vote'?'Loka kosningu':'Áfram';if(p==='war')return S.war.stage==='done'?'Áfram':'Sleppa';if(p==='reveal')return 'Áfram';if(p==='roulette')return S.roulette&&S.roulette.stage==='spin'?'Sleppa snúningi':'Áfram';if(p==='scores')return S.round.n>=S.round.total?'Hver vann?':'Næsta umferð';if(p==='jintro')return 'Sýna borðið';if(p==='jboard')return 'Velja af handahófi';if(p==='jclue')return 'Sýna svarið';if(p==='jreveal')return 'Aftur að borðinu';return 'Spila aftur';}
  function next(){if(S.phase==='final')cmd('reset');else if(S.phase==='lobby'&&!S.players.length){var i=q('#tvadd');if(i&&i.offsetParent)i.focus();}else if(S.phase==='jclue'&&!S.j.buzz)cmd('jreveal');else if(S.phase==='jclue'){if(!S.j.check)cmd('next');}else cmd('next');}
  function judge(ok){if(S.phase==='jclue'&&S.j.buzz)cmd('judge',{ok:ok});}
  function spinNow(){if(/^(reveal|scores|jboard)$/.test(S.phase)&&S.players.length)cmd('spin');}
  function peek(){if(!/^jclue$/.test(S.phase))return;var C=window.CONTENT,c=S.j.clue,a='';try{var cl=C.board.cats[S.j.ci?S.j.ci[c.c]:c.c].clues[c.r];a=cl.answer;}catch(e){}
    var p=q('.peek');txt(p,a?'Svar: '+a:'Fann ekkert svar');hide(p,false);clearTimeout(peekT);peekT=setTimeout(function(){hide(p,true);},2500);}
  function full(){var d=document,e=d.documentElement,f=d.fullscreenElement||d.webkitFullscreenElement;if(!e.requestFullscreen&&!e.webkitRequestFullscreen){if(window.fullScreenHelp)window.fullScreenHelp();return;}try{var r=f?(d.exitFullscreen||d.webkitExitFullscreen).call(d):(e.requestFullscreen||e.webkitRequestFullscreen).call(e);if(r&&r.catch)r.catch(function(){});}catch(x){}}
  function mute(){var m=snd.mute(),b=q('[data-a=mute]');b.innerHTML=ico(m?'soff':'son');b.setAttribute('aria-label',m?'Kveikja á hljóði':'Slökkva á hljóði');}
  var ACT={next:next,spin:spinNow,more:function(){cmd('more');},peek:peek,yes:function(){judge(true);},no:function(){judge(false);},jend:function(){cmd('jend');},mute:mute,full:full,pause:function(){cmd('pause');},war:function(){cmd('war');},poll:function(){cmd('poll');}};
  function controls(){
    var p=S.phase,j=S.j;
    function sh(a,on){hide(q('[data-a='+a+']',bar),!on);}
    sh('spin',/^(reveal|scores|jboard)$/.test(p)&&S.players.length);sh('poll',/^(reveal|scores|jboard)$/.test(p)&&S.players.length>2&&S.players.filter(function(x){return !x.manual&&x.online;}).length>1);sh('war',/^(reveal|scores|jboard)$/.test(p)&&S.players.filter(function(x){return !x.manual&&x.online;}).length>1);sh('more',p==='question'&&S.total!=null);sh('peek',p==='jclue');sh('yes',p==='jclue'&&j.buzz);sh('no',p==='jclue'&&j.buzz);sh('jend',/^(jintro|jboard)$/.test(p));
    var au=S.auto,pb=q('[data-a=pause]',bar);sh('pause',!!au&&p!=='lobby'&&p!=='final');if(au&&pb._p!==au.paused){pb._p=au.paused;pb.innerHTML=ico(au.paused?'play':'pause')+(au.paused?'<span>Halda áfram</span>':'');pb.setAttribute('aria-label',au.paused?'Halda áfram':'Pása');}
    hide(q('.au-p',autoEl),!(au&&au.paused&&p!=='lobby'&&p!=='final'));autoEnd=au&&au.left!=null?performance.now()+au.left:0;autoTot=au&&au.total||1;
    var noNext=p==='lobby'||p==='final'||(p==='jclue'&&(!j.buzz||j.check));sh('next',!noNext);
    txt(q('.nl-t',barMain),nextLabel());
    if(p!=='jclue')hide(q('.peek'),true);
  }
  function wake(){cls(bar,'dim',false);cls(root,'idle',false);clearTimeout(idleT);idleT=setTimeout(function(){if(bar.contains(document.activeElement)&&document.activeElement.matches(':focus-visible'))return wake();cls(bar,'dim',true);cls(root,'idle',true);},3000);}
  function onKey(e){
    if(!S||e.ctrlKey||e.metaKey||e.altKey)return;var t=e.target,tag=t&&t.tagName;if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||t&&t.isContentEditable)return;
    snd.start();var k=e.key;
    if(k===' '||k==='Enter'||k==='ArrowRight'){
      if(k!=='ArrowRight'&&t&&t.closest&&t.closest('button')&&t.matches(':focus-visible'))return;
      e.preventDefault();if(!e.repeat)next();return;}
    if(e.repeat)return;k=k.toLowerCase();
    if(k==='r')spinNow();else if(k==='y')judge(true);else if(k==='n')judge(false);else if(k==='a')peek();else if(k==='m')mute();else if(k==='p')cmd('pause');else if(k==='t')cmd('war');else if(k==='l')cmd('poll');else if(k==='f')full();
    else if(/^[1-9]$/.test(k)&&S.phase==='jclue'&&!S.j.buzz){var p=manuals()[+k-1];if(p&&S.j.out.indexOf(p.id)<0)cmd('buzzfor',{pid:p.id});}
    else return;e.preventDefault();
  }

  function mount(r,o){
    root=r;game=o.game;net=o.net;root.classList.add('tv');root.textContent='';
    root.style.setProperty('--knit',ART.knit('snow'));
    stage=el('<main class="tv-stage"></main>');fx=el('<div class="tv-fx" aria-hidden="true"></div>');
    function b(a,ic,label,key,tx){return '<button type="button" data-a="'+a+'" aria-label="'+label+'" title="'+label+(key?' ('+key+')':'')+'">'+ico(ic)+(tx?'<span class="'+(a==='next'?'nl-t':'')+'">'+tx+'</span>':'')+'</button>';}
    bar=el('<nav class="tv-bar" aria-label="Stjórnborð"><p class="peek" hidden></p><div class="more">'+b('yes','yes','Rétt','Y')+b('no','no','Rangt','N')+b('peek','eye','Kíkja á svarið','A')+b('spin','wheel','Snúa rúllettunni','R')+b('poll','vote','Hver er líklegastur?','L')+b('war','thumb','Þumlastríð','T')+b('more','more','Tíu sekúndur í viðbót','','10 sek.')+b('jend','out','Hætta í Djóbardí','')+b('pause','pause','Pása','P')+b('mute','son','Slökkva á hljóði','M')+b('full','full','Allur skjárinn','F')+'</div>'+b('next','next','Áfram','Bilslá','Áfram')+'</nav>');
    barMain=q('[data-a=next]',bar);
    root.appendChild(stage);root.appendChild(fx);root.appendChild(bar);autoEl=el('<div class="tv-auto" aria-hidden="true"><i></i><p class="au-p" hidden>Pása</p></div>');root.appendChild(autoEl);
    bar.addEventListener('click',function(e){var t=e.target.closest('button');if(!t||!S)return;ACT[t.dataset.a]();if(e.detail)t.blur();});
    root.addEventListener('pointerdown',function(){snd.start();wake();},true);root.addEventListener('pointermove',wake,true);root.addEventListener('focusin',wake);
    /* a tapped button must not keep focus, or the next Space would press it again instead of moving on */
    root.addEventListener('click',function(e){var b=e.detail&&e.target.closest&&e.target.closest('button');if(b)b.blur();});
    document.addEventListener('keydown',onKey);
    addEventListener('resize',function(){clearTimeout(refitT);refitT=setTimeout(function(){if(scene)doFits(scene);},120);});
    if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){if(scene)doFits(scene);});
    if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener('loadingdone',function(){if(scene)doFits(scene);});
    game.on('state',onState);game.on('react',react);if(net&&net.on)net.on('status',function(){if(S&&S.phase==='lobby')show();});
    if(game.S)onState(game.S);
    wake();requestAnimationFrame(loop);
  }
  window.TV={mount:mount};
})();
