/* Síðasti sopinn: all artwork, drawn by hand as flat SVG. Light comes from the upper left. */
(function(){
  'use strict';
  var n=0;
  var K='#1a1512',LIT='#4a3e37',DEEP='#0a0807',BONE='#f6eedd',SNOW='#fbf7ec',BSH='#d8c9a9',ORANGE='#f4601a',YEL='#ffc62b',YSH='#e39a12',
      RED='#d92b1c',RSH='#a31412',SLATE='#33535c',STEEL='#e9f0ee',STSH='#9db4b8',WOOD='#c98544',WSH='#8a5426',PETROL='#0e3a43',PINK='#e58fa8',PINE='#0f4a33',PLIT='#1c6b4b';

  function svg(vb,inner,cls){return '<svg class="'+cls+'" viewBox="'+vb+'" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">'+inner+'</svg>';}
  function p(d,f,x){return '<path d="'+d+'" fill="'+f+'"'+(x?' '+x:'')+'/>';}
  function l(d,s,w,x){return '<path d="'+d+'" fill="none" stroke="'+s+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"'+(x?' '+x:'')+'/>';}
  function c(x,y,r,f){return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+f+'"/>';}
  function e(x,y,rx,ry,f,x2){return '<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+f+'"'+(x2?' '+x2:'')+'/>';}

  /* ---------- the Grim Puffin (faces right) ---------- */
  var ROBE='M158 78C176 84 190 90 208 92C276 98 318 162 316 244C315 292 296 314 308 356C328 420 338 484 344 552L314 540L286 566L250 544L214 568L176 545L142 566L108 543L78 562L44 552C52 480 62 416 82 354C96 308 86 292 85 242C84 170 118 112 158 78Z';

  function scythe(){
    return '<g class="pf-scythe">'
      +p('M42 0L58 -2L84 592L68 593Z',WOOD)+p('M51 -1L58 -2L84 592L76 592.500Z',WSH)
      +'<g transform="translate(-2 -72)">'+p('M34 92C78 6 212 -14 346 72C236 44 142 58 66 118Z',STEEL)+p('M346 72C236 44 142 58 66 118L52 106C132 44 236 32 346 72Z',STSH)
      +p('M36 84L68 80L71 122L39 125Z',K)+'</g></g>';
  }
  function pint(x,y,rot,level){
    var L=level==null?1:level,id='pf'+(++n);
    return '<g class="pf-pint" transform="translate('+x+' '+y+') rotate('+(rot||0)+')">'
      +'<clipPath id="'+id+'"><path d="M-38 -58L38 -58L30 60L-30 60Z"/></clipPath>'
      +p('M-42 -62L42 -62L33 66L-33 66Z','#fff8e6')
      +'<g clip-path="url(#'+id+')"><rect x="-50" y="'+(-34+94*(1-L))+'" width="100" height="120" fill="'+YEL+'"/><rect x="12" y="'+(-34+94*(1-L))+'" width="40" height="120" fill="'+YSH+'"/></g>'
      +l('M-24 -20L-20 40','#fff3c4',7)
      +(L>.5?p('M-46 -40C-58 -66 -38 -84 -22 -76C-12 -94 14 -92 20 -76C38 -86 58 -66 46 -42C40 -30 30 -38 24 -30C18 -14 6 -18 4 -32C-8 -24 -14 -36 -22 -32C-32 -26 -42 -30 -46 -40Z',BONE)+p('M20 -76C38 -86 58 -66 46 -42C40 -30 30 -38 24 -30C30 -50 30 -62 20 -76Z',BSH):'')
      +'</g>';
  }
  function eye(m){
    var x=226,y=226;
    if(m==='dead')return l('M210 210L242 242M242 210L210 242',K,10);
    if(m==='drink')return l('M206 226C216 240 238 240 248 226',K,9)+l('M204 238L190 262',K,5);
    if(m==='win')return l('M206 236C212 212 240 212 248 236',K,10)+l('M204 244L190 264',K,5);
    var wide=m==='point';
    return p('M196 222L228 194L262 226L230 250Z',K)+c(x+2,y,17,RED)+c(x+2,y,12,BONE)+c(x+6,y+(wide?0:3),wide?7:8,K)+c(x+3,y-2+(wide?0:3),2.4,'#fff')
      +(wide?'':p('M208 226A20 20 0 0 1 250 224L250 206L208 204Z',K))
      +'<g class="pf-lid" opacity="0">'+c(x+2,y,19,K)+'</g>'
      +l('M200 238L188 264',K,5);
  }
  /* Santa hat, stolen, worn over the hood */
  function hat(){
    return '<g class="pf-hat">'+p('M112 150C122 88 160 40 214 34C262 32 296 82 302 142Z',RED)
      +p('M214 34C262 32 296 82 302 142L236 146C262 116 254 66 214 34Z',RSH)
      +p('M98 134L112 150L200 120L200 60L140 70Z',RSH)+p('M214 34C160 6 96 30 72 92L66 128L98 130C104 104 124 84 152 82C186 78 206 60 214 34Z',RED)
      +p('M98 130C104 104 124 84 152 82C186 78 206 60 214 34C200 50 170 60 140 64C108 70 90 96 86 129Z',RSH)
      +'<g class="pf-bob">'+c(80,146,27,SNOW)+p('M96 124C116 142 104 176 76 173C94 166 102 146 96 124Z',BSH)+'</g>'
      +p('M96 158C92 134 108 124 124 128C140 108 164 118 172 114C188 98 214 104 222 108C240 98 262 106 268 116C290 112 314 126 312 148C312 166 298 172 286 166C276 176 258 170 252 162C238 170 220 164 214 158C200 170 182 164 176 162C164 176 144 172 138 166C120 180 98 174 96 158Z',SNOW)
      +p('M312 148C312 166 298 172 286 166C276 176 258 170 252 162C238 170 220 164 214 158C200 170 182 164 176 162C164 176 144 172 138 166C120 180 98 174 96 158C120 166 130 150 146 152C168 158 176 142 196 146C220 152 232 142 248 146C276 156 296 154 312 148Z',BSH)+'</g>';
  }
  function head(m){
    var a='pf'+(++n),open=(m==='drink'||m==='win'||m==='dead');
    var up='M258 196C314 178 380 204 408 272C411 284 402 290 394 284C376 268 326 262 258 264Z';
    var lo='M258 262C322 260 366 266 384 280C360 304 308 312 258 300Z';
    var lower='<g'+(open?' transform="rotate('+(m==='win'?20:12)+' 262 272)"':'')+'>'+p(lo,RSH)+p('M258 262L292 262L290 306L258 300Z','#223a41')+p('M292 262L304 262L302 306L290 306Z',YSH)+'</g>';
    return e(226,240,92,98,DEEP)+e(232,248,70,74,BONE)
      +p('M232 174A70 74 0 0 1 232 322C270 312 286 280 280 240C276 206 258 184 232 174Z',BSH)
      +p('M160 238C158 184 196 164 238 166C276 168 300 188 306 214C276 200 244 198 220 208C196 218 180 242 160 238Z',DEEP)
      +(open?p('M262 262L372 276L330 312L262 300Z','#5a0d0d')+(m==='dead'?p('M300 276C330 270 350 262 356 240C368 236 376 246 372 258C362 284 332 296 302 292Z',PINK):''):'')
      +lower
      +'<clipPath id="'+a+'"><path d="'+up+'"/></clipPath><g clip-path="url(#'+a+')">'
      +p(up,ORANGE)+p('M250 180L300 180C312 210 312 240 304 270L250 270Z',SLATE)+p('M300 180L316 184C328 212 328 240 320 270L304 270C312 240 312 210 300 180Z',YEL)
      +l('M340 190C354 214 356 244 350 270',RED,6)+l('M364 200C378 222 380 246 376 276',RED,6)
      +p('M250 252C330 246 380 256 410 292L250 292Z',RSH,'opacity=".5"')+p('M262 200C310 186 350 196 376 222C346 206 306 202 262 212Z','#fff','opacity=".32"')
      +'</g>'+p('M252 196C262 194 268 198 270 206L270 292C266 304 256 304 250 300Z',YEL)
      +(m==='dead'||m==='win'?'':c(262,284,9,ORANGE))
      +eye(m)+hat();
  }
  function body(){
    return p(ROBE,K)
      +p('M158 78C118 112 84 170 85 242C86 292 96 308 82 354C62 416 52 480 44 552L78 562L98 549C102 470 112 412 128 356C142 308 122 288 124 240C125 184 146 130 208 92C190 90 176 84 158 78Z',LIT)
      +l('M190 392C184 440 180 490 178 528',LIT,6)+l('M236 420C240 460 246 500 250 524',LIT,5)
      +p('M308 356C328 420 338 484 344 552L314 540L296 556C300 480 290 420 270 372Z',DEEP);
  }
  /* knitted scarf, lopapeysa pattern */
  function scarf(){
    return p('M140 322C190 350 256 352 306 324L312 356C260 384 184 380 134 354Z',SNOW)+p('M256 346C274 342 292 334 306 324L312 356C296 365 278 371 260 374Z',BSH)
      +l('M144 340L156 332L166 349L178 340L190 355L202 345L214 360L226 348L238 361L250 348L262 358L272 343L284 352L294 338L304 344',RED,6);
  }
  function feet(){
    function f(x,s){return '<g transform="translate('+x+' 548)">'+p('M0 0L14 0L18 26L46 40L22 40L8 46L-6 40L-30 40L-2 26Z',s?'#c9460d':ORANGE)+'</g>';}
    return f(140)+f(240,1);
  }
  function hand(x,y,r,s){return '<g transform="translate('+x+' '+y+') rotate('+r+') scale('+(s||1)+')">'+p('M-30 -20C-8 -30 18 -28 32 -18C40 -12 36 -4 28 -4C40 0 38 12 28 12C36 18 28 28 18 24C0 28 -20 26 -32 16Z',DEEP)+l('M2 -6L26 -5M0 9L24 11',LIT,3.5)+'</g>';}
  function sleeve(d,shade){return p(d,K,'stroke="'+LIT+'" stroke-width="5" stroke-linejoin="round"')+(shade?p(shade,DEEP):'');}

  function puffin(mood){
    var m={idle:1,drink:1,dead:1,point:1,win:1}[mood]?mood:'idle',s='';
    if(m==='dead'){
      s='<g transform="translate(6 470) rotate(-7)">'+p('M0 92L10 78L430 112L428 126Z',WOOD)+p('M0 92L4 86L428 120L428 126Z',WSH)+'</g>'
       +p('M286 590C250 588 214 578 226 564C250 548 330 560 372 556C420 552 456 566 446 580C420 594 340 592 286 590Z',YEL)
       +'<g transform="translate(-30 640) rotate(-90) scale(.78)">'+feet()+body()+scarf()+head('dead')
       +sleeve('M262 360C300 392 330 432 344 470L306 488C276 460 240 420 232 394Z')+hand(326,488,62)+'</g>'
       +'<g transform="translate(396 556) rotate(82) scale(.62)">'+p('M-42 -62L42 -62L33 66L-33 66Z','#fff8e6')+p('M8 -62L42 -62L33 66L8 66Z',BSH)+'</g>';
      return svg('0 -68 460 668','<g class="pf-bod">'+s+'</g>','puffin pf-dead');
    }
    var up=m==='win'?'<g class="pf-arm">'+pint(404,120,12)
      +p('M438 22C448 16 454 26 446 34C438 40 430 30 438 22ZM402 -6C408 -16 418 -8 412 2C406 10 396 4 402 -6ZM450 60C458 58 460 68 452 70C446 70 444 62 450 60Z',YEL)
      +sleeve('M250 340C310 340 356 290 376 206L424 222C414 330 330 430 232 414Z','M424 222C414 330 330 430 232 414C320 410 386 330 404 215Z')+hand(402,182,-78)+'</g>':'';
    s+=scythe()+'<g class="pf-bod">'+feet()+body()+up+scarf()+head(m)+'</g>';
    s+=sleeve('M124 358C100 374 78 384 52 390L64 446C104 446 146 432 172 402Z')+hand(66,418,176);
    if(m==='idle')s+='<g class="pf-arm">'+pint(374,398,0)+sleeve('M256 372C290 386 318 396 344 400L336 452C296 454 250 438 226 408Z','M344 400L336 452C296 454 250 438 226 408C262 426 306 432 344 400Z')+hand(356,424,2)+'</g>';
    if(m==='drink')s+='<g class="pf-arm">'+pint(398,300,-62,.72)+sleeve('M258 376C292 386 322 376 350 344L388 380C356 424 290 446 230 414Z','M388 380C356 424 290 446 230 414C290 426 340 408 372 364Z')+hand(384,352,-46)+'</g>';
    if(m==='point')s+='<g class="pf-arm">'+sleeve('M256 372C300 376 336 374 366 364L370 418C326 432 262 432 226 408Z','M370 418C326 432 262 432 226 408C280 418 330 410 368 392Z')
      +p('M358 366C376 360 386 366 392 374L448 380C460 382 460 396 448 397L396 399C404 408 396 418 384 418L360 416Z',DEEP)+l('M394 387L446 388',LIT,3.5)+'</g>';
    return svg('0 -68 460 668',s,'puffin pf-'+m);
  }

  /* ---------- Jólakötturinn, the Yule Cat. Eats people who got no new clothes. ---------- */
  function cat(mood){
    var fed=mood==='fed',tail='M520 420C600 390 604 300 560 262C540 246 548 214 574 214C596 216 600 236 590 246';
    return svg('0 0 620 430',
      '<g class="yc-tail">'+l(tail,K,38)+'</g>'
      +p('M30 430C16 300 70 178 190 150C300 124 440 132 510 210C566 274 572 360 566 430Z',K)
      +p('M30 430C16 300 70 178 190 150C120 210 92 320 98 430Z',LIT)
      +l('M470 220C500 260 516 310 518 356M432 190C458 214 474 246 482 276',LIT,7)
      +'<g class="yc-head">'
      +p('M150 150L166 14L250 84C284 72 330 72 362 84L444 12L464 150C486 214 456 300 400 324C346 346 268 346 216 324C158 300 128 214 150 150Z',K)
      +p('M150 150L166 14L250 84C200 104 176 160 178 220C180 262 194 300 216 324C158 300 128 214 150 150Z',LIT)
      +p('M182 60L226 96L186 128ZM430 58L388 96L432 128Z',RSH)
      +'<g class="yc-eye">'+p('M184 178C214 150 262 160 284 206C252 228 204 226 184 178Z',YEL)+p('M430 178C400 150 352 160 330 206C362 228 410 226 430 178Z',YEL)
      +p('M184 178C204 226 252 228 284 206C250 214 210 206 184 178ZM330 206C362 228 410 226 430 178C410 206 368 214 330 206Z',YSH)
      +e(242,192,fed?15:7,20,K)+e(372,192,fed?15:7,20,K)+'</g>'
      +p('M158 158L290 190L290 146L190 122Z',K)+p('M456 158L324 190L324 146L424 122Z',K)+p('M166 138L188 124L290 164L290 174Z',LIT)
      +p('M288 226L326 226L307 246Z',PINK)
      +p('M200 262C240 250 276 262 307 256C338 262 374 250 414 262C396 316 350 326 307 326C264 326 218 316 200 262Z','#6e0d10')
      +p('M204 262L222 260L230 286L244 257L258 282L272 258L286 286L298 257L307 280L316 257L330 286L342 258L356 282L370 257L384 286L394 260L410 262C360 250 338 262 307 256C276 262 240 250 204 262Z',SNOW)
      +p('M226 304L238 288L252 316ZM282 326L294 300L308 326ZM326 325L338 298L352 320ZM372 312L382 288L392 300Z',SNOW)
      +l('M190 238L96 220M190 254L92 262M424 238L518 220M424 254L522 262',BSH,4)
      +(fed?'<g class="yc-sock">'+p('M268 300L318 300L316 368C316 380 330 386 346 392C362 400 356 420 338 420L296 418C278 416 270 404 270 390Z',RED)+p('M298 300L318 300L316 368C316 380 330 386 346 392C362 400 356 420 338 420L322 419C300 400 296 350 298 300Z',RSH)+l('M271 328L315 328M271 350L314 350',SNOW,9)+'</g>':'')
      +'</g>'
      +p('M120 430C112 384 142 364 178 366C214 368 230 394 226 430ZM388 430C384 394 402 368 438 366C474 364 500 384 494 430Z',K)
      +p('M120 430C112 384 142 364 178 366C156 374 146 400 148 430Z',LIT)
      +p('M140 430L148 404L160 430ZM168 430L177 402L188 430ZM196 430L206 406L214 430ZM404 430L414 404L426 430ZM434 430L444 402L455 430ZM464 430L472 406L482 430Z',BONE)
      ,'yulecat'+(fed?' yc-fed':''));
  }

  /* ---------- 12 regulars ---------- */
  var BG=['#1c6472','#c4161c','#2f7d4f','#e58fa8','#a9d8e6','#123a5c','#ffc62b','#f6eedd','#c4161c','#f4601a','#5b4170','#2f7d4f'];
  var NAMES=['Dried fish','Skull','Horse','Sheep’s head','Grýla','Candle','Hot dog','Christmas beer','Laufabrauð','Lopapeysa','Hangikjöt','Yule Cat'];
  function eyes(x1,x2,y,r,look){return c(x1,y,r,'#fff')+c(x2,y,r,'#fff')+c(x1+(look||0),y+.6,r*.52,K)+c(x2+(look||0),y+.6,r*.52,K);}
  function minihat(x,y,s,r){return '<g transform="translate('+x+' '+y+') rotate('+(r||0)+') scale('+s+')">'+p('M-15 0C-14 -14 -4 -22 6 -20C18 -18 22 -8 22 4L15 5C15 -2 13 -6 10 -7C14 -4 15 -2 15 0Z',RED)+c(19,6,5,SNOW)+'<rect x="-18" y="-4" width="36" height="8" rx="4" fill="'+SNOW+'"/></g>';}
  var AV=[
    function(){return '<g transform="rotate(-28 32 32)">'+p('M5 33C9 20 25 15 41 22L57 12L55 33L58 53L41 43C25 50 9 46 5 33Z','#efc98a')+p('M5 33C9 46 25 50 41 43L58 53L55 33Z','#cf9a50')+l('M25 22L25 44M32 21L32 45M39 24L39 42','#8a5426',2.6)+c(15,29,5.6,'#fff')+c(14.5,29,2.6,K)+p('M5 33L14 36L8 41Z','#5a0d0d')+'</g>';},
    function(){return p('M32 8C17 8 9 18 9 30C9 38 13 42 18 45L18 55L46 55L46 45C51 42 55 38 55 30C55 18 47 8 32 8Z',BONE)+p('M42 10.500C50 14 55 21 55 30C55 38 51 42 46 45L46 55L39 55C42 40 48 26 42 10.500Z',BSH)+e(22,31,7,8,K)+e(42,31,7,8,K)+p('M32 38L36 45L28 45Z',K)+l('M25 48.500L25 55M32 48.500L32 55M39 48.500L39 55',K,2.4)+'<rect x="33.500" y="48" width="4.300" height="7" fill="'+YEL+'"/>';},
    function(){return p('M14 16L20 4L28 14ZM50 16L44 4L36 14Z','#6d3514')+p('M17 15C22 9 42 9 47 15L44 44C44 54 39 59 32 59C25 59 20 54 20 44Z','#8f4a1f')+p('M38 10C43 11 46 13 47 15L44 44C44 54 39 59 32 59C39 50 41 26 38 10Z','#6d3514')+e(32,51,11,8,'#e0b48a')+c(27.5,50,2.2,K)+c(36.5,50,2.2,K)+l('M28 55.500C31 57 34 57 37 55',K,2)+p('M12 14C18 4 44 2 51 13C54 24 52 32 47 36L44 26L40 38L35 27L30 39L25 27L19 37C12 32 10 24 12 14Z','#f7d488')+p('M40 6C46 7 50 10 51 13C54 24 52 32 47 36L44 26C46 18 44 11 40 6Z','#d9a94e');},
    function(){return p('M16 26C8 24 3 28 2 35C9 38 15 36 19 32ZM48 26C56 24 61 28 62 35C55 38 49 36 45 32Z','#4a2c1c')+p('M32 8C20 8 15 17 17 28L22 48C24 56 28 59 32 59C36 59 40 56 42 48L47 28C49 17 44 8 32 8Z','#6b3f28')+p('M37 8.500C46 11 48.500 19 47 28L42 48C40 56 36 59 32 59C38 44 43 24 37 8.500Z','#4a2c1c')+eyes(24.5,39.5,27,5.4,1)+l('M19 21L28 20M36 20L45 21','#2a160c',3)+p('M23 45L41 45L39 53L25 53Z',BONE)+l('M27.500 45L28 53M32 45L32 53M36.500 45L36 53','#4a2c1c',1.8)+l('M29 38L29 40M35 38L35 40','#2a160c',3);},
    // Grýla: headscarf, warts, waiting for the naughty
    function(){return p('M32 3C12 3 4 20 7 38C9 52 18 62 32 62C46 62 55 52 57 38C60 20 52 3 32 3Z',RED)+p('M42 5C54 9 59 24 57 38C55 52 46 62 32 62C50 50 54 24 42 5Z',RSH)+c(18,13,2.6,SNOW)+c(32,8.5,2.6,SNOW)+c(46,13,2.6,SNOW)+c(10,28,2.4,SNOW)
      +p('M14 32C14 20 22 15 32 15C42 15 50 20 50 32C50 48 42 56 32 56C22 56 14 48 14 32Z','#8ea07f')+p('M42 17C48 20 50 25 50 32C50 48 42 56 32 56C44 46 46 30 42 17Z','#66785a')
      +eyes(24,41,28,4.8,-1)+l('M17 21L28 24M37 24L47 21',K,3.6)+p('M32 27C26 33 20 40 24 44C28 47 38 46 39 41C40 36 36 31 32 27Z','#b4c4a2')+c(27,40,1.9,'#4f5e45')+l('M23 50.500C29 53 36 53 43 48',K,3.4)+p('M28 51L30 45.500L33 52Z',BONE);},
    // advent candle, burning at the wrong end of December
    function(){return p('M32 2C40 11 42 16 42 21C42 27 38 30 32 30C26 30 22 27 22 21C22 16 26 11 32 2Z',ORANGE)+p('M32 11C36 17 37 19 37 22.500C37 26 35 28 32 28C29 28 27 26 27 22.500C27 19 28 17 32 11Z',YEL)
      +l('M32 26L32 33',K,2.6)+'<rect x="20" y="32" width="24" height="32" fill="'+SNOW+'"/><rect x="36" y="32" width="8" height="32" fill="'+BSH+'"/>'+p('M20 32L44 32L44 42C44 46 40 46 40 42C40 38 36 38 36 41L36 45C36 49 31 49 31 45L31 41C31 38 27 38 27 41C27 45 20 45 20 41Z',YEL)+eyes(27,37,51.5,4.2)+l('M28 59C31 61 34 61 37 59',K,2.6);},
    function(){return '<g transform="rotate(-24 32 32)">'+'<rect x="6" y="16" width="52" height="32" rx="16" fill="#e2a04e"/><rect x="2" y="23" width="60" height="16" rx="8" fill="'+RED+'"/>'+p('M6 34C6 43 13 50 22 50L42 50C51 50 58 43 58 34Z','#c07a2c')+l('M9 28C13 22 17 34 21 28C25 22 29 34 33 28C37 22 41 34 45 28C49 22 52 32 56 27',YEL,4)+eyes(24,38,40,4.6)+'</g>';},
    // jólabjór in a tiny hat
    function(){return p('M17 18L47 18L49 22L49 32L45 36L49 41L49 54L45 60L19 60L15 54L15 41L18 37L15 32L15 22Z','#1c6b4b')+p('M38 18L47 18L49 22L49 32L45 36L49 41L49 54L45 60L36 60C42 46 42 30 38 18Z',PINE)+p('M17 18L47 18L49 22L15 22Z','#b9c4c4')+eyes(25,38,33,5,1)+l('M24 48C29 43 35 43 40 48',YEL,3.4)+minihat(32,17,1.05,-8);},
    // laufabrauð: leaf bread, paper-thin and proud
    function(){var s=c(32,32,26,'#f3d08a')+p('M46 10A26 26 0 0 1 24 57A28 28 0 0 0 46 10Z','#d9a552'),i;for(i=0;i<8;i++)s+='<g transform="rotate('+(i*45)+' 32 32)">'+p('M32 9.500L36.500 15L32 21L27.500 15Z',RSH)+'</g>';return s+c(32,32,12.5,'#fbe3ae')+eyes(27.5,36.5,30,3.8)+l('M28 37.500C30 39.500 34 39.500 36 37.500',K,2.4);},
    function(){return p('M22 10L10 17L3 46L13 50L18 34L18 57L46 57L46 34L51 50L61 46L54 17L42 10C38 16 26 16 22 10Z',BONE)+p('M42 10L54 17L61 46L51 50L46 34L46 57L38 57L38 14C40 13 41 12 42 10Z',BSH)+p('M22 10L13 15.300C18 30 46 30 51 15.300L42 10C38 16 26 16 22 10Z',PETROL)+l('M17 18L21 22L25 19L29 23.500L32 20L35 23.500L39 19L43 22L47 18',BONE,2.6)+l('M20 51L24 47L28 51L32 47L36 51L40 47L44 51',PETROL,2.8)+c(28,35,2.4,K)+c(36,35,2.4,K)+l('M28 41C30 43 34 43 36 41',K,2.2);},
    // hangikjöt: smoked leg of lamb in string
    function(){return p('M42 20L52 8C50 3 57 1 59 6C64 7 63 14 58 13L48 26Z',BONE)+p('M50 18C54 30 48 48 34 55C20 62 6 54 7 40C8 26 24 14 38 13C44 13 48 14 50 18Z','#a8402f')+p('M50 18C54 30 48 48 34 55C26 59 18 58 13 54C36 52 48 36 46 14C48 15 49 16 50 18Z','#7a2318')+l('M17 25C24 32 30 44 31 56M29 16C38 24 44 34 45 45M9 34C20 30 38 20 45 14M9 48C24 46 42 36 51 26',SNOW,2.2)+eyes(21,33,37,5.4)+l('M21 47C25 50 30 49 34 45',K,3);},
    // Jólakötturinn
    function(){return p('M9 28L11 5L25 15C29 14 35 14 39 15L53 5L55 28C59 44 50 58 32 58C14 58 5 44 9 28Z',K)+p('M9 28L11 5L25 15C17 20 14 30 15 40C16 47 19 52 23 56C10 52 6 40 9 28Z',LIT)+p('M13 28C19 21 27 24 30 32C23 36 15 35 13 28ZM51 28C45 21 37 24 34 32C41 36 49 35 51 28Z',YEL)+e(22.5,29.5,2,4,K)+e(41.5,29.5,2,4,K)+p('M29 35L35 35L32 38.500Z',PINK)+p('M15 43C26 40 38 40 49 43C46 52 40 54 32 54C24 54 18 52 15 43Z','#8e1216')+p('M16 43L21 49L25 42L29 48L32 41.500L35 48L39 42L43 49L48 43C38 40 26 40 16 43Z',SNOW);}
  ];
  function avatar(i){
    i=((parseInt(i,10)||0)%12+12)%12;var id='av'+(++n);
    return svg('0 0 64 64','<clipPath id="'+id+'"><circle cx="32" cy="32" r="32"/></clipPath><g clip-path="url(#'+id+')"><rect width="64" height="64" fill="'+BG[i]+'"/>'+AV[i]()+'</g>','avatar');
  }

  /* answer shapes: triangle, diamond, circle, square. One colour each, always paired. */
  var SH=['<path d="M20 3L38 36L2 36Z"/>','<path d="M20 1L39 20L20 39L1 20Z"/>','<circle cx="20" cy="20" r="18"/>','<rect x="4" y="4" width="32" height="32"/>'];
  function shape(i,fill){return '<svg class="shape" viewBox="0 0 40 40" aria-hidden="true"><g fill="'+(fill||'currentColor')+'">'+SH[i]+'</g></svg>';}

  /* lopapeysa band: a real stitch chart, one V per stitch. Repeats every 12 stitches. */
  var CHART=['r.r.r.r.r.r.','............','.....r......','....rrr..g..','r..rr.rr.gg.','rr.r.r.r..g.','r..rr.rr.gg.','....rrr..g..','.....r......','............','r.r.r.r.r.r.'];
  function knitSVG(ground,a,b){
    var s='',w=12*10,h=CHART.length*8,x,y;
    for(y=0;y<CHART.length;y++)for(x=0;x<12;x++){var ch=CHART[y][x],f=ch==='r'?a:ch==='g'?b:null;if(!f)f=ground[1];
      s+='<path d="M'+(x*10+.6)+' '+(y*8)+'l4.400 4.600v6.200l-4.400 -4.600zM'+(x*10+9.4)+' '+(y*8)+'l-4.400 4.600v6.200l4.400 -4.600z" fill="'+f+'"/>';}
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'"><rect width="'+w+'" height="'+h+'" fill="'+ground[0]+'"/>'+s+'</svg>';
  }
  function knit(kind){
    var k={snow:[['#e4dac3','#fbf7ec'],'#c4161c','#0f4a33'],pine:[['#08301f','#0f4a33'],'#fbf7ec','#ffc62b'],berry:[['#9c1015','#c4161c'],'#fbf7ec','#ffc62b']}[kind||'snow'];
    return 'url("data:image/svg+xml,'+encodeURIComponent(knitSVG(k[0],k[1],k[2]))+'")';
  }
  /* a string of old fat bulbs */
  var BC=[['#ffc62b','#e39a12'],['#e8372a','#a31412'],['#a9d8e6','#6ba9bc'],['#f4601a','#c4460b'],['#4fae78','#2f7d4f']];
  function bulbs(count){
    var N=count||16,W=N*100,s='',i;var d='M0 6';for(i=0;i<N/2;i++)d+='Q'+(i*200+100)+' 74 '+(i*200+200)+' 6';
    s+=l(d,'#0a1a13',5);
    for(i=0;i<N;i++){var x=i*100+50,k=BC[i%5],y=31.5,r=(i%2?-13:13);
      s+='<g transform="translate('+x+' '+y+') rotate('+r+')"><rect x="-9" y="-3" width="18" height="17" rx="3" fill="#0a1a13"/>'+p('M-9 14C-26 30 -20 62 0 74C20 62 26 30 9 14Z',k[1])+'<g class="blb" style="--i:'+(i%5)+'">'+p('M-9 14C-26 30 -20 62 0 74C20 62 26 30 9 14Z',k[0])+l('M-9 30C-12 38 -11 46 -8 52','#fff',5,'opacity=".75"')+'</g></g>';}
    return svg('0 0 '+W+' 116',s,'bulbs');
  }
  /* laufabrauð cut-out, used as a snowflake */
  function flake(){var s='',i;for(i=0;i<6;i++)s+='<g transform="rotate('+(i*60)+')"><path d="M-2.500 0L-2.500 -46L2.500 -46L2.500 0ZM0 -30L-14 -42L-10 -46L0 -37L10 -46L14 -42ZM0 -14L-10 -23L-7 -27L0 -21L7 -27L10 -23Z"/></g>';return '<svg class="flk" viewBox="-50 -50 100 100" aria-hidden="true"><g fill="currentColor">'+s+'</g></svg>';}

  window.ART={puffin:puffin,avatar:avatar,shape:shape,cat:cat,knit:knit,bulbs:bulbs,flake:flake,avatarNames:NAMES,avatarColors:BG};
})();
