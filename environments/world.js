/* Two views from a fixed point. Here Y is up and positive Z is the view at the start.
   Only the last matrix, at the mirror, has to know about the studio axes. */
window.outside=(()=>{
  const root=document.documentElement, cv=document.createElement('canvas');
  cv.id='outdoors'; cv.setAttribute('aria-hidden','true'); world.before(cv);
  const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)), transpose=m=>[m[0],m[3],m[6],m[1],m[4],m[7],m[2],m[5],m[8]];
  const small=TOUCH||innerWidth<721, reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let gl, meadow, current='', wanted='', ready=false, start=0, way=0, blend=0, time=0, lastFrame=0;
  let pan=0, down=0, lookX=0, lookY=0, vx=0, vy=0, hand, px=0, py=0, quality=1, cost=0, ticks=0, roof=1, roofAt=0;
  /* Asks for another frame once this one is finished. Never call wake() while a frame is being worked out: the frame asks
     for the next one itself, so there would be two, then four, then eight of them in every picture. */
  const later=()=>queueMicrotask(wake);
  /* How far the scene has come in, 0 to 1. The room in front of it and the mirrors take the same number in the same picture,
     so what you see behind the player and what you see in it always change together. */
  function come(k){
    way=k;blend=k*k*(3-2*k);
    cv.style.visibility=blend?'visible':''; cv.style.opacity=blend.toFixed(4);
    root.classList.toggle('there',blend>=1);   /* the page behind takes the colour of the scene only when the studio is gone */
    world.style.opacity=shadow.style.opacity=blend?(1-blend).toFixed(4):''
  }
  let loading=0, release=0, revision=0, engine, dirty=false, sharp=0, sharpAt=0;
  const covers={CR:'glade',PH:'lane'}, hint=$('#hint'), studioHint=hint.textContent;

  /* Every scene comes in two steps, so nobody waits for it: first a soft little picture of the finished view
     (name-p, some 50 kB), then the real pictures (name-s on a phone). sceneryFiles has their addresses with a mark
     that changes when the picture does, so the browser may keep them for good. */
  const store=new Map();
  function download(name){
    if(!store.has(name)){
      const file=fetch('/environments/'+sceneryFiles[name]).then(r=>{if(!r.ok)throw Error(name+' '+r.status);return r.arrayBuffer()}).then(b=>new Blob([b],{type:'image/avif'}));
      store.set(name,file); file.catch(()=>store.delete(name))
    }
    return store.get(name)
  }
  async function picture(name){
    const url=URL.createObjectURL(await download(name)), image=new Image();
    try{image.src=url; await image.decode();return image}finally{URL.revokeObjectURL(url)}
  }
  let few=small;   /* a phone, or a graphics chip that cannot hold the large pictures */
  const parts=key=>(key==='glade'?['glade','flora']:[key]).map(n=>n+(few?'-s':''));
  /* While nothing else is going on: fetch the little pictures. The large ones follow when you come near their album (near). */
  async function prepare(){
    if(navigator.connection&&navigator.connection.saveData)return;
    try{for(const n of ['glade-p','lane-p'])await download(n)}catch(e){}
  }
  async function near(key){
    if(navigator.connection&&navigator.connection.saveData)return;
    try{for(const n of parts(key))await download(n)}catch(e){}
  }

  /* The front is carried along X with a small crosswind. Lower frequencies bend the stem,
     short waves wrinkle the leading edge. The stereo microphones use these same equations. */
  function gust(x,z,t){
    const u=x+.28*z-1.67*t+1.22;
    const a=Math.cos(.84*u+.34*Math.sin(z*.97))+.31*Math.sin(1.63*u-.83*z+2.1)+.16*Math.sin(3.37*u+.57*z);
    return .14+.92*clamp((a-.02)*1.07,0,1)+.07*Math.sin(u*5.4+z*2.3);
  }
  let sound, input=performance.now();
  for(const event of ['pointerdown','pointermove','touchmove','wheel','keydown'])addEventListener(event,e=>{
    if(event==='pointermove'&&!e.movementX&&!e.movementY&&!e.buttons)return;
    input=performance.now()
  },{passive:true,capture:true});
  function silence(hard){
    if(!sound)return;
    const t=ac.currentTime;
    for(const {src,g} of sound){
      g.gain.cancelScheduledValues(t);
      if(hard)g.gain.value=0;else g.gain.setTargetAtTime(0,t,.054);
      src.stop(t+(hard?0:.25))
    }
    sound=null
  }
  function cricket(){   /* a few seconds of one cricket: a fine, steady trill that swells and fades */
    const sr=ac.sampleRate, step=Math.round(sr*(.019+Math.random()*.005)), m=Math.round(step*.62), count=Math.round((3.2+Math.random()*1.6)*sr/step), len=count*step, b=ac.createBuffer(1,len,sr), d=b.getChannelData(0), hz=5300+Math.random()*900, swells=2+(Math.random()*2|0);
    for(let k=0;k<count;k++){const v=Math.sin(Math.PI*swells*k/count)**2; for(let i=0;i<m;i++)d[k*step+i]=v*Math.sin(Math.PI*i/m)**1.5*Math.sin(2*Math.PI*hz*i/sr)}
    return b
  }
  /* The birds of the day, worked out like everything else: each phrase is new, none repeats. A note is [start, length, pitch at the start, in the
     middle, at the end, volume, trills per second, depth of the trill], in seconds and Hz. */
  const some=(a,b)=>a+Math.random()*(b-a), SONGS={
    blackbird(){   /* a few round, fluted notes, then a thin twitter */
      const n=[]; let t=.02; for(let i=0,m=3+(Math.random()*3|0);i<m;i++){const d=some(.13,.34), f=some(1750,2650); n.push([t,d,f*some(.9,1.1),f,f*some(.84,1.16),some(.7,1),Math.random()<.35?some(16,24):0,.045]); t+=d+some(.02,.09)}
      for(let i=0,m=3+(Math.random()*4|0);i<m;i++){const d=some(.03,.07), f=some(3600,5400); n.push([t,d,f*1.12,f,f*.9,some(.1,.2),0,0]); t+=d+some(.01,.04)} return n
    },
    tit(){   /* "teacher, teacher" */
      const n=[], a=some(4700,5300), b=a*some(.7,.78); let t=.02; for(let i=0,m=3+(Math.random()*4|0);i<m;i++){n.push([t,.085,a*1.03,a,a*.98,.8,0,0],[t+.12,.13,b*1.04,b,b*.98,1,0,0]); t+=.33} return n
    },
    chiffchaff(){   /* chiff, chaff, chaff, chiff */
      const n=[]; let t=.02; for(let i=0,m=6+(Math.random()*6|0);i<m;i++){const f=Math.random()<.5?4700:4000; n.push([t,.1,f*1.42,f*1.04,f,some(.75,1),0,0]); t+=some(.26,.33)} return n
    },
    chaffinch(){   /* faster and lower, with a flourish at the end */
      const n=[]; let t=.02, gap=.17; for(let i=0;i<9;i++){const f=5000-230*i; n.push([t,.065,f*1.2,f,f*.82,.45+.06*i,0,0]); t+=gap; gap*=.9} n.push([t+.02,.09,2700,3500,4300,.9,0,0],[t+.13,.17,4700,3700,2700,1,0,0]); return n
    },
    robin(){   /* a silver thread */
      const n=[]; let t=.02; for(let i=0,m=5+(Math.random()*4|0);i<m;i++){const d=some(.06,.26), f=some(3300,6200); n.push([t,d,f*some(.85,1.2),f,f*some(.75,1.1),some(.35,.9),d>.15?some(22,34):0,.07]); t+=d+some(.015,.07)} return n
    }
  };
  function phrase(song){
    const notes=SONGS[song](), sr=24000, last=notes[notes.length-1], b=ac.createBuffer(1,Math.ceil((last[0]+last[1]+.05)*sr),sr), d=b.getChannelData(0);
    for(const [t,l,a,m,z,v,rate,deep] of notes){
      const at=Math.round(t*sr), n=Math.round(l*sr); let ph=0;
      for(let i=0;i<n&&at+i<d.length;i++){
        const u=i/n, f=((1-u)*(1-u)*a+2*u*(1-u)*(2*m-(a+z)/2)+u*u*z)*(1+(rate?deep*Math.sin(2*Math.PI*rate*i/sr):0)); ph+=2*Math.PI*f/sr;
        d[at+i]+=v*Math.sin(Math.PI*Math.sqrt(u))**1.4*(Math.sin(ph)+.08*Math.sin(2*ph))
      }
    }
    return b
  }
  /* Who sings where: the direction in the picture, how loud, how long the pause. Only the meadow has birds, and only by day. */
  const BIRDS={glade:[['blackbird',-1.1,.0065,7,14],['tit',.7,.004,9,18],['chiffchaff',2.5,.003,10,20],['chaffinch',-2.4,.0033,11,22],['robin',1.6,.0037,9,19]]};
  let choir=[];
  function birds(k,angle){
    const t=ac.currentTime; if(!BIRDS[current])return;
    if(sound.sang!==current){sound.sang=current;choir=BIRDS[current].map(([song,at,v,from,to],i)=>({song,at,v,from,to,next:t+(i?some(.5,to):some(.6,1.6))}))}
    for(const c of choir){
      if(k<.05||night>.02||t<c.next)continue;
      const src=ac.createBufferSource(), g=ac.createGain(), p=ac.createStereoPanner(), wet=ac.createGain(), o={src,g,bird:c.v*some(.75,1.1)};
      src.buffer=phrase(c.song); g.gain.value=k*o.bird; p.pan.value=.85*Math.sin(c.at-angle); wet.gain.value=.5;
      src.connect(g).connect(p).connect(out); p.connect(wet).connect(rev); src.start(); sound.push(o); src.onended=()=>{if(sound)sound=Object.assign(sound.filter(s=>s!==o),{sang:sound.sang})};
      c.next=t+src.buffer.duration+some(c.from,c.to)
    }
  }
  function rustle(now,angle){
    if(!snd||!ac||!out||document.hidden||readT||!ready||reduced.matches||now-input>21000){silence(document.hidden||!snd);return}
    if(!sound){
      sound=[];
      if(meadow)for(const side of [-1,1])for(const high of [false,true]){
        const src=ac.createBufferSource(), g=ac.createGain(), band=ac.createBiquadFilter(), p=ac.createStereoPanner();
        const buf=ac.createBuffer(1,Math.round(ac.sampleRate*(2.6+Math.random())),ac.sampleRate), data=buf.getChannelData(0);
        let a=0,b0=0,b1=0,b2=0;   /* deep air for the wind itself, a softer hiss for the leaves */
        for(let i=0;i<data.length;i++){
          const w=Math.random()*2-1;
          if(high){b0=.99765*b0+w*.099046;b1=.963*b1+w*.2965164;b2=.57*b2+w*1.0526913;data[i]=(b0+b1+b2+w*.1848)*.22}
          else{a=(a+.025*w)/1.025;data[i]=a*4.2}
        }
        const fadeN=Math.round(ac.sampleRate*.3); for(let i=0;i<fadeN;i++){const u=i/fadeN, e=data.length-fadeN+i; data[e]=data[e]*(1-u)+data[i]*u}   /* the loop closes without a click */
        band.type=high?'bandpass':'lowpass'; band.Q.value=high?.45:.5;
        src.buffer=buf; src.loop=true; p.pan.value=.79*side; g.gain.value=0;
        src.connect(band).connect(g).connect(p).connect(out);src.start();
        sound.push({src,band,g,side,high})
      }
    }
    const k=clamp((20800-(now-input))/3500,0,1), dark=engine?.night?night:0;
    birds(k*(1-(engine?.night?dark:night)),angle);
    if(meadow&&dark>.1&&!sound.some(s=>s.far))for(const [side,far] of [[-.8,1],[.35,.45],[.9,.7]]){
      const src=ac.createBufferSource(), g=ac.createGain(), p=ac.createStereoPanner(); src.buffer=cricket(); src.loop=true; g.gain.value=0; p.pan.value=side;
      src.connect(g).connect(p).connect(out); src.start(0,Math.random()*2); sound.push({src,g,side,far})
    }
    for(const {band,g,side,high,far,bird} of sound){
      if(bird){g.gain.setTargetAtTime(k*(1-night)*bird,ac.currentTime,.25);continue}
      if(far){g.gain.setTargetAtTime(k*dark*.0035*far,ac.currentTime,.5);continue}
      const w=gust(side*.52*Math.cos(angle),-side*.52*Math.sin(angle),time);
      band.frequency.setTargetAtTime(high?2600+1300*w:300+380*w,ac.currentTime,.45);
      g.gain.setTargetAtTime(k*(high?.003:.011)*(.4+.6*w*w)*(1-.4*dark),ac.currentTime,.6)
    }
  }

  /* ---------- Night. A scene that has a light map (name-l: where the sky is, how far away everything is, which windows are lit; some 30 kB)
     can be night without a second picture. The programs below take the light of the day out of the photograph and light it again:
     the moon, which stands where the sun stood, stars, mist, windows and beacons, glow-worms and the player itself. Everything follows
     one number, night, the same one the rest of the page uses. By day none of this runs: the day has its own programs. */
  const LAMPS=4, FLIES=22, own=key=>!!sceneryFiles[key+'-l'];
  const MOON={glade:[-.3105,.2698,.9115],lane:innerWidth<innerHeight?[.139,.743,.655]:[.342,.407,.847]};
  const moonlight=`precision mediump sampler3D;
  uniform float night,eye,expo,fog,clouds,clear,size,pixel;
  uniform vec3 moon,glowc;
  uniform vec4 lamp[${LAMPS}];
  uniform vec3 lampc[${LAMPS}];
  uniform sampler2D map;
  uniform sampler3D grain;
  #define LAMPS ${LAMPS}
/* ---------- Night as light, not as a second picture ----------
   A day panorama and its small light map (red: sky, green: how close, blue: lit windows) are enough. The light that was photographed
   into the picture is taken back, the sky is painted new, and then lamps are lit: the moon, the windows, the beacons, the player. */
const vec3 LUM=vec3(.299,.587,.114);
vec4 h4(vec3 p){vec4 q=fract(vec4(p.xyzx)*vec4(.1031,.1030,.0973,.1099));q+=dot(q,q.wzxy+33.33);return fract((q.xxyz+q.yzzw)*q.zywx);}
float soft3(vec3 p){vec3 i=floor(p),f=p-i;return textureLod(grain,(i+f*f*(3.-2.*f)+.5)/32.,0.).r;}          /* one look into a small cube of random numbers */
float cloudy(vec3 p){return .5*soft3(p)+.26*soft3(p*2.03+7.1)+.14*soft3(p*4.1+3.7)+.07*soft3(p*8.3+1.3);}
/* Stars: one in some of the cells of a grid on a cube round you, so they are the same size everywhere and never crowd at the pole. */
vec3 starfield(vec3 d,float px,float cells,float share){
  vec3 a=abs(d); float m=max(a.x,max(a.y,a.z)); vec3 q=d/m; vec2 s; float face;
  if(a.x>=m){s=q.yz;face=q.x>0.?1.:2.;}else if(a.y>=m){s=q.xz;face=q.y>0.?3.:4.;}else{s=q.xy;face=q.z>0.?5.:6.;}
  s*=cells; vec2 c=floor(s), f=s-c; vec4 h=h4(vec3(c,face*17.+cells));
  if(h.w>share)return vec3(0);
  float r=length(f-.5-.7*(h.xy-.5))/cells*m*m, big=max(px*.62,.0007), b=h.z*h.z; b=.10+.9*b*b*b*b;
  float tw=1.+.42*sin(time*(1.7+3.*h.x)+h.y*40.)*(1.-.6*d.y);
  return mix(vec3(.72,.83,1.),vec3(1.,.86,.7),h.x*h.x)*b*tw*exp(-r*r/(big*big));}
vec2 face=vec2(99.);                                                              /* where a point lies on the moon's disc, seen flat on the screen, so a wide lens does not make an egg of it. 99: not known */
vec3 nightsky(vec3 d,float px){
  float up=clamp(d.y,0.,1.), near=dot(d,moon), off=acos(clamp(near,-1.,1.));
  vec3 c=mix(vec3(.022,.036,.072),vec3(.005,.009,.026),pow(up,.5));              /* deep blue, a little lighter low down */
  c+=vec3(.075,.105,.17)*exp(-off*2.6)+vec3(.17,.21,.27)*exp(-off*12.);            /* the air round the moon */
  float band=dot(d,normalize(vec3(.62,.42,-.66))), river=exp(-band*band*26.);     /* the Milky Way with its dark lanes */
  if(river>.03){float w=cloudy(d*5.3+2.), w2=cloudy(d*13.+9.); river*=(.35+2.2*w*w2)*(1.-.75*exp(-pow((band+.05*w-.03)*17.,2.)));}
  c+=clear*vec3(.075,.082,.118)*river*smoothstep(-.02,.35,d.y);
  c+=clear*(starfield(d,px,22.,.30)*1.5+starfield(d,px,52.,.17+.3*river)*.55+starfield(d,px,110.,.07+.5*river)*.24)*smoothstep(-.02,.22,d.y)*(1.-exp(-off*7.)*-0.)*(1.-.85*exp(-off*5.));
  vec2 m=face/size; if(face.x>90.){vec3 e1=normalize(cross(vec3(0,1,0),moon));m=vec2(dot(d,e1),dot(d,cross(moon,e1)))/size;} float r=length(m);
  if(near>0.&&r<1.2){                                                             /* the moon itself, with its seas where they are */
    float sea=.8*exp(-dot(m-vec2(-.36,.46),m-vec2(-.36,.46))*15.)+.75*exp(-dot(m-vec2(.17,.44),m-vec2(.17,.44))*34.)+.8*exp(-dot(m-vec2(.37,.16),m-vec2(.37,.16))*27.)+.55*exp(-dot(m-vec2(.66,.27),m-vec2(.66,.27))*95.)
      +.6*exp(-dot((m-vec2(-.55,.05))*vec2(1.,.62),(m-vec2(-.55,.05))*vec2(1.,.62))*13.)+.5*exp(-dot(m-vec2(-.2,-.33),m-vec2(-.2,-.33))*26.)+.4*exp(-dot(m-vec2(.55,-.09),m-vec2(.55,-.09))*46.);
    float skin=1.-.60*clamp(sea,0.,1.)+.16*(cloudy(vec3(m*7.,3.))-.5), limb=sqrt(max(0.,1.-r*r));
    c=mix(c,vec3(1.,.975,.92)*skin*(.55+.45*limb)*.70,1.-smoothstep(1.-px/size*1.4,1.+px/size*.6,r));}
  if(clouds>0.){                                                                  /* thin clouds sliding past, lit by the moon */
    vec3 p=vec3(d.xz/(d.y+.28)*1.5+vec2(time*.012,time*.004),time*.01); float k=smoothstep(.47,.78,cloudy(p)+.12*soft3(p*9.))*clouds*smoothstep(.0,.2,d.y);
    c=mix(c,vec3(.035,.045,.07)+vec3(.55,.6,.68)*(.16*exp(-off*1.7)+.75*exp(-off*7.)),k*.85);}
  return c;}
/* The landscape. c: the day picture here, m: the light map here, dist: metres. */
vec3 nightland(vec3 c,vec3 ray,vec2 uv,vec3 m,float px){
  float D=1./max(m.g*m.g*1.5,.011), ground=(1.-smoothstep(-.10,-.02,ray.y))*smoothstep(.72,.9,-ray.y*D/eye)*(1.-smoothstep(1.15,1.5,-ray.y*D/eye));
  vec3 P=ray*D, n=normalize(mix(-ray,vec3(0,1,0),ground));
  vec3 a=pow(c,vec3(2.2)), w=pow(textureLod(plate,uv,6.4).rgb,vec3(2.2)); float W=dot(w,LUM);
  a*=.34/(.10+1.1*W);                                                             /* take the light of the day back: every place is about as bright as any other now */
  vec3 grey=vec3(dot(a,LUM));
  float direct=field>.5?smoothstep(.05,.42,W):.12+.62*max(dot(n,moon),0.);        /* where the sun shone on the meadow, the moon shines now: it stands in the same place */
  float back=pow(max(dot(normalize(vec3(ray.x,0.,ray.z)),normalize(vec3(moon.x,0.,moon.z))),0.),5.);
  float crown=field*smoothstep(-.02,.10,ray.y);                                   /* leaves over you: you see their dark side */
  vec3 col=mix(grey,a,.46)*vec3(.017,.028,.058)*(1.-.35*crown)+mix(grey,a,.34)*vec3(.23,.29,.40)*direct*(1.-.86*crown)*(.75+1.1*back*field);
  for(int i=0;i<LAMPS;i++){
    if(lamp[i].w<=0.)continue; vec3 l=lamp[i].xyz-P; float d2=dot(l,l), f=clamp(dot(n,l)/sqrt(d2)*.8+.2,0.,1.);
    col+=mix(grey,a,.9)*lampc[i]*(lamp[i].w*f/(d2+.12));}
  return col;}
vec3 mist(vec3 col,vec3 ray,float D){                                             /* thin mist lying on the ground; it glows towards the moon */
  if(fog<=0.)return col; float H=.5, y=abs(ray.y)<.002?.002:ray.y; if(y<0.)D=min(D,-1.1*eye/y);   /* a line of sight ends at the ground */
  float way=exp(-eye/H)*(1.-exp(-y*min(D,22.)/H))/(y/H), roll=.1+1.9*cloudy(vec3(ray.x,0.,ray.z)*min(D,9.)*.55+vec3(time*.05,0.,time*.02));
  float k=1.-exp(-max(way,0.)*fog*roll), to=max(dot(ray,moon),0.);
  vec3 g=vec3(.013,.020,.036)*(1.+4.*pow(to,8.)+9.*pow(to,60.));
  for(int i=0;i<LAMPS;i++){if(lamp[i].w<=0.)continue; float t=clamp(dot(lamp[i].xyz,ray),0.,D); vec3 e=lamp[i].xyz-ray*t; g+=lampc[i]*lamp[i].w*.035/(dot(e,e)+.05);}
  return mix(col,g,k);}
vec3 develop(vec3 x){x=max(x-.0012,0.)*expo; return pow(1.-exp(-x),vec3(1./2.05));}
/* Everything together: the picture of the day c in, the picture of the night out. key: how much of this point is sky. */
vec3 nightview(vec3 c,vec3 ray,vec2 uv,float px){
  vec3 m=textureLod(map,uv,0.).rgb;
  float key=field>.5?clamp((c.b-c.r)/.09,0.,1.)*smoothstep(.45,.62,c.b):smoothstep(.66,.90,c.g), to=dot(ray,moon);
  key=max(key*smoothstep(.10,.42,m.r),smoothstep(.62,.9,m.r));
  if(field>.5)key=max(key,smoothstep(.74,.95,c.g)*smoothstep(.985,.9935,to));       /* the glare of the sun was so strong that no leaf shows in front of it: there the moon stands free */
  float D=1./max(m.g*m.g*1.5,.011);
  vec3 land=vec3(0);
  if(key<.99){                                                                    /* only what is needed is worked out: the land where there is land, the sky where there is sky */
  land=nightland(c*(1.-.85*key),ray,uv,m,px); land=mist(land,ray,D);
  if(field<.5){                                                                   /* the street after rain */
    float g=(1.-smoothstep(-.09,-.03,ray.y))*(1.-smoothstep(.10,.16,abs(-ray.y*D/eye-1.)));
    float fres=.03+.97*pow(1.+ray.y,5.);
    if(g>0.&&fres>.034){
      vec3 P=ray*(eye/-ray.y), r=vec3(ray.x,-ray.y,ray.z); float wall=r.z>0.?12.5:-4.34, t=(wall-P.z)/(abs(r.z)<.02?.02:r.z); t=t>0.?min(t,60.):60.;
      vec3 q=normalize(P+r*t); vec2 ruv=polar(q); vec3 rm=textureLod(map,ruv,2.).rgb, rc=textureLod(plate,ruv,2.6).rgb;
      float rk=max(smoothstep(.66,.9,rc.g)*smoothstep(.10,.42,rm.r),smoothstep(.8,.97,rm.r));
      vec3 seen=mix(nightland(rc,q,ruv,rm,px)+rm.b*pow(rc,vec3(3.))*glowc*1.5,nightsky(q,.01),rk);
      float puddle=smoothstep(.38,.62,cloudy(vec3(P.xz*.62,4.))+.16*(c.g-.5));
      for(int i=0;i<LAMPS;i++){if(lamp[i].w<=0.)continue; vec3 v=normalize(vec3(lamp[i].x,-2.*eye-lamp[i].y,lamp[i].z)); float ax=atan(ray.x,ray.z)-atan(v.x,v.z); ax=abs(ax)>3.1416?6.2832-abs(ax):abs(ax); float ay=asin(ray.y)-asin(v.y);
        float rough=mix(.055,.012,puddle); seen+=lampc[i]*lamp[i].w*.42*exp(-ax*ax/(rough*rough)-ay*ay/(rough*rough*mix(26.,6.,puddle)))*(.4+1.4*c.g*c.g);}
      land=mix(land*(1.-.28*g*puddle),seen,g*clamp(fres*mix(1.,2.3,puddle),0.,.94));}
  }
  land+=m.b*pow(c,vec3(3.4))*glowc+pow(c,vec3(2.2))*textureLod(map,uv,5.).b*glowc*.30;   /* lit windows, and what falls out of them */
  }
  vec3 v=key>.01?mix(land,nightsky(ray,px),key):land;
  if(field<.5)for(int i=1;i<LAMPS;i++){                                           /* the globes of the beacons, and the damp air round them, in front of houses and sky alike */
    float t=dot(lamp[i].xyz,ray), e2=dot(lamp[i].xyz,lamp[i].xyz)-t*t, e=sqrt(max(e2,0.)); if(lamp[i].w<=0.||t<0.)continue;
    v=mix(v,vec3(.24+lamp[i].w*.40)*(1.-.35*e2/.0216),1.-smoothstep(.140,.150,e));
    vec3 q=lamp[i].xyz-ray*min(t,mix(D,90.,max(key,step(e,.16)))); v+=lampc[i]*lamp[i].w*(.0032/(dot(q,q)+.022)+.0045/(dot(q,q)+.35))*smoothstep(.13,.17,e);}
  return develop(v);}`;

  const flat=`#version 300 es
  out vec2 v;
  void main(){v=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; gl_Position=vec4(v,0,1);}`;
  const common=`precision highp float;
  uniform mat3 view;
  uniform vec2 lens;
  uniform float drop;   /* the middle of the view lies this far above the middle of the picture (the picture is longer at the bottom on iPhones) */
  uniform float time, field, cube, sharp;
  uniform sampler2D plate;
  const float PI=3.14159265;
  vec2 polar(vec3 d){return vec2(.5+atan(d.x,d.z)/(2.*PI),.5-asin(clamp(d.y,-1.,1.))/PI);}`;
  const background=`#version 300 es
  ${common}
  in vec2 v;
  out vec4 colour;
  uniform sampler2D early;
#ifdef NIGHT
  ${moonlight}
#endif
  /* The beacons in street.py. Project each globe on its own tangent plane
     so that the wide lens never turns it into an ellipse. */
  vec3 beacon(vec3 ray,vec3 centre){
    vec3 axis=normalize(centre)*view;
    if(axis.z<.28)return ray;
    vec2 q=(v*lens-vec2(0.,drop))*axis.z-axis.xy;
    vec3 tangent=vec3(q,0.)-vec3(axis.xy,1.+axis.z)*(dot(axis.xy,q)/(1.+axis.z));
    float distanceToAxis=min(length(q),length(ray-axis))*length(centre);
    /* The post under the globe stays as the lens sees it, otherwise it would bend at the top. */
    vec3 w=view*ray; float level=length(w.xz), side=abs(w.x*centre.z-w.z*centre.x)/level;
    float post=(1.-smoothstep(.078,.11,side))*smoothstep(-.13,-.17,w.y/level*length(centre.xz)-centre.y);
    return mix(axis+tangent,ray,max(post,smoothstep(.166,.49,distanceToAxis)));
  }
  void main(){
    vec3 ray=normalize(vec3(v*lens-vec2(0.,drop),1.));
    if(field<.5&&cube<.5){
      ray=beacon(ray,vec3(-1.18,.672,2.36));
      ray=normalize(beacon(ray,vec3(4.08,.672,10.70)));
    }
    vec2 uv=polar(view*ray);
    vec2 dx=dFdx(uv),dy=dFdy(uv);
    dx.x-=round(dx.x);dy.x-=round(dy.x);
    /* Near the poles a texel spans almost no ground along a parallel. */
    vec2 limit=vec2(.00039)+.5*abs(vec2(dx.y,dy.y));
    vec2 du=clamp(vec2(dx.x,dy.x),-limit,limit);
    dx.x=du.x;dy.x=du.y;
    vec3 c=textureGrad(plate,uv,dx,dy).rgb;
    float leaves=(field>.5?smoothstep(.015,.12,c.g-c.b):1.-smoothstep(.22,.46,c.r))*(1.-smoothstep(.42,.51,uv.y));
    vec2 branch=sin(uv.yx*82.+time*1.7+sin(uv.xy*46.-time))+.32*sin(uv*407.+time*4.);
    vec2 q=uv+leaves*branch*vec2(.00038,.00019)*(field>.5?1.:.36);
    c=textureGrad(plate,q,dx,dy).rgb;
    if(sharp<1.){   /* the first, little picture, smoothed because it is stretched a lot */
      vec2 e=vec2(.0007,.0014), f=vec2(e.x,-e.y);
      c=mix((textureLod(early,q+e,0.).rgb+textureLod(early,q-e,0.).rgb+textureLod(early,q+f,0.).rgb+textureLod(early,q-f,0.).rgb)*.25,c,sharp);
    }
#ifdef NIGHT
    vec3 a=moon*view;
    if(cube<.5&&a.z>.15)face=(v*lens-vec2(0.,drop)-a.xy/a.z)*a.z;
    c=mix(c,nightview(c,normalize(view*ray),q,pixel*ray.z*ray.z),night);
#endif
    colour=vec4(c,1);
  }`;
  const blade=`#version 300 es
  ${common}
  layout(location=0) in vec4 root;
  layout(location=1) in vec4 kind;
  out vec2 uv;
  out vec3 light;
  out float along;
#ifdef NIGHT
  uniform vec3 moon;
  uniform vec4 fly[${FLIES}],lamp[${LAMPS}];
  uniform vec3 lampc[${LAMPS}];
  out vec3 spot;   /* light of the glow-worms and the player at this place */
  out vec2 lit;    /* how much the moon shines here, how far away it is */
#endif
  float gust(vec2 p,float t){
    float z=p.y,u=p.x+.28*z-1.67*t+1.22;
    float a=cos(.84*u+.34*sin(z*.97))+.31*sin(1.63*u-.83*z+2.1)+.16*sin(3.37*u+.57*z);
    return .14+.92*clamp((a-.02)*1.07,0.,1.)+.07*sin(u*5.4+z*2.3);
  }
  void main(){
    float tile=kind.x, seed=kind.y, stiffness=kind.z;
    float h=float(gl_VertexID/2)/6., side=float(gl_VertexID%2)-.5;
    along=h;
    vec2 pos=root.xy, right=normalize(vec2(pos.y,-pos.x));
    /* The flower rides on the end of the stem. Its face can nod without being stretched. */
    float neck=tile>=36.?2./3.:.5;
    float stem=tile>=12.?min(h,neck):h;
    float t=time-stem*(.09+.14*stiffness+.19*seed);
    float w=gust(pos,t);
    float phase=t*(4.6+stiffness*3.2+seed*3.)+seed*46.;
    float flutter=(sin(phase)+.33*sin(1.71*phase+seed*19.))*(.038+.061*w);
    float a=(w*(.92+.21*seed)+flutter+sin(seed*38.)*.24)*stiffness*stem;
    /* Integral of the tangent along a circular arc. Arc length is independent of wind. */
    float arc=stem*root.z, q=a*a;
    vec2 lean=vec2(.95,.31)*arc*a*(.5-q/24.+q*q/720.);
    vec2 ground=pos+lean+right*arc*stem*(flutter+.18*sin(seed*71.));
    vec3 d=vec3(ground.x,arc*(1.-q/6.+q*q/120.)-.765,ground.y);
    if(tile>=12.){
      vec3 ray=normalize(d), axis=normalize(vec3(d.z,0.,-d.x)),up=cross(ray,axis);
      float nod=.76*a*dot(right,vec2(.95,.31))+.52*flutter+.12*sin(seed*71.);
      d+=(up*cos(nod)+axis*sin(nod))*((h-stem)*root.z);
      d+=mix(vec3(right.x,0,right.y),axis*cos(nod)-up*sin(nod),smoothstep(.17,neck,h))*abs(root.w)*side;
    }else d.xz+=right*abs(root.w)*side;
    vec3 r=d*view;
    gl_Position=vec4((r.xy+vec2(0.,drop*r.z))/lens,0.,r.z);
    vec2 local=vec2(.5+side*sign(root.w),1.-h);
    local.x+=.012*flutter*sin(h*24.+seed*3.);
    uv=(vec2(mod(tile,6.),floor(tile/6.))+local)/vec2(6.,7.);
    float sun=smoothstep(-.36,.53,sin(pos.x*2.3+pos.y*1.4)+.57*sin(pos.y*4.1-pos.x*2.2)+.47*sin(dot(pos,vec2(7.8,4.)))+.29*sin(pos.y*16.+time*.33));
    float back=pow(max(dot(normalize(pos),vec2(-.34,.94)),0.),4.);
    light=mix(vec3(.63,.71,.64),vec3(1.21,1.19,.98),sun)*(.9+.19*seed)*(.89+.24*w);
    light+=vec3(.21,.16,.07)*back*h;
    if(tile>=12.)light=mix(light,max(light,vec3(.78,.77,.73)),smoothstep(.44,.75,h));
#ifdef NIGHT
    spot=vec3(0);
    for(int i=0;i<${FLIES};i++){vec3 l=fly[i].xyz-d;spot+=vec3(.60,1.,.14)*fly[i].w*.0085/(dot(l,l)+.006);}
    {vec3 l=lamp[0].xyz-d;spot+=lampc[0]*lamp[0].w*.7/(dot(l,l)+.12);}
    lit=vec2(sun*(.3+.7*h)+0.75*h*pow(max(dot(normalize(vec3(d.x,0.,d.z)),normalize(vec3(moon.x,0.,moon.z))),0.),4.),length(d));
#endif
  }`;
  const surface=`#version 300 es
  precision highp float;
  in vec2 uv; in vec3 light; in float along;
  uniform sampler2D plants;
  uniform float sharp;
#ifdef NIGHT
  uniform float night,expo,fog;
  in vec3 spot; in vec2 lit;
#endif
  out vec4 colour;
  void main(){
    vec4 p=texture(plants,uv);
    if(p.a<.018)discard;
    /* Preserve fine blades at distance. Opaque petal centres stay solid even in a mip. */
    float coverage=min(1.,p.a*(1.19+.23*smoothstep(.54,.8,along)));
    float opacity=smoothstep(.003,.095,along)*coverage/p.a;
    vec3 c=p.rgb*light*(.42+.69*sqrt(along));
    c+=max(c-.76*p.a,0.)*-.48;
    c+=p.a*vec3(.038,.039,.026);
#ifdef NIGHT
    vec3 a=pow(clamp(c/p.a,0.,1.3),vec3(2.2))*.9, grey=vec3(dot(a,vec3(.299,.587,.114)));
    vec3 n=mix(grey,a,.5)*vec3(.019,.031,.062)+mix(grey,a,.42)*vec3(.185,.24,.34)*lit.x+mix(grey,a,.74)*spot;
    n=mix(n,vec3(.015,.023,.041),1.-exp(-lit.y*fog*.35));
    c=mix(c,pow(1.-exp(-max(n-.0012,0.)*expo),vec3(1./2.05))*p.a,night);
#endif
    colour=vec4(c,p.a)*(opacity*sharp);
  }`;
  const finish=`#version 300 es
  precision highp float;
  in vec2 v; out vec4 colour;
  uniform sampler2D frame;
  uniform vec2 pixel;
  uniform float time,field;
#ifdef NIGHT
  uniform float night;
  vec3 wide(vec2 uv,float l){vec2 s=pixel*exp2(l)*.62,t=vec2(s.x,-s.y);return (textureLod(frame,uv+s,l)+textureLod(frame,uv-s,l)+textureLod(frame,uv+t,l)+textureLod(frame,uv-t,l)).rgb*.25;}
#endif
  float noise(vec2 p){vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
  void main(){
    vec2 uv=v*.5+.5;
    float edge=dot(v,v)*.5;
    vec3 c=texture(frame,uv).rgb;
    vec2 s=pixel*(field>.5?3.2:1.4);
    vec3 halo=(texture(frame,uv+s).rgb+texture(frame,uv-s).rgb+texture(frame,uv+vec2(s.x,-s.y)).rgb+texture(frame,uv-vec2(s.x,-s.y)).rgb)*.25;
    float grain=noise(gl_FragCoord.xy+floor(time*24.)*vec2(17.31,9.67))-.5;
    if(field>.5){
      c+=vec3(.17,.084,.045)*max(halo-.69,0.);
      c=c*vec3(1.,.98,.94)+vec3(.017,.013,.027);
      c-=max(c-.84,0.)*.27;
      c+=.047*grain;
    }else{
      c=mix(c,halo,edge*edge*.47);
      c=vec3(c.r+.094*grain*(.62+1.36*c.r*(1.-c.r)));
    }
    c*=1.-(field>.5?.19:.13)*edge*edge;
    c*=.68+.32*smoothstep(0.,.14,min(uv.y,1.-uv.y));
#ifdef NIGHT
    /* The night is developed differently: nothing is lifted, lamps bleed into the dark around them, and a fast film has more grain. */
    vec3 n=texture(frame,uv).rgb, shine=max(wide(uv,2.6)-.50,0.)*.42+max(wide(uv,4.4)-.32,0.)*.5+max(wide(uv,6.)-.26,0.)*.4;
    n=1.-(1.-min(n,1.))*(1.-min(shine,.9));
    if(field<.5){float k=dot(n,vec3(.299,.587,.114));n=vec3(mix(k,k*k*(3.-2.*k),.42)*1.10);}   /* the street is a print on hard paper */
    n=n+grain*(.016+.05*sqrt(clamp(n,0.,1.)))*(1.-.5*n);
    n*=1.-.3*edge*edge; n*=.78+.22*smoothstep(0.,.12,min(uv.y,1.-uv.y));
    c=mix(c,n,night);
#endif
    colour=vec4(c,1);
  }`;
  /* Glow-worms: small lights with a soft shine. Each one switches on, drifts, and goes dark again. */
  const worms=`#version 300 es
  precision highp float;
  uniform mat3 view; uniform vec2 lens; uniform float tall,night,drop; uniform vec4 fly[${FLIES}];
  out float b;
  void main(){vec4 f=fly[gl_VertexID];vec3 r=f.xyz*view;b=f.w*night;gl_Position=r.z<.12||b<.004?vec4(9,9,9,1):vec4((r.xy+vec2(0.,drop*r.z))/lens,0.,r.z);gl_PointSize=clamp(.11/max(r.z,.12)/abs(lens.y)*tall,8.,240.);}`;
  const worm=`#version 300 es
  precision highp float;
  in float b; out vec4 colour;
  void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p),k=max(1.-r,0.);colour=vec4((vec3(1.,1.,.74)*1.3*exp(-r*260.)+vec3(.66,1.,.2)*k*k*(.34*exp(-r*30.)+.11*exp(-r*5.)))*b,0.);}`;
  function swarm(t){
    const a=[];
    for(let i=0;i<FLIES;i++){
      const k=i*2.399+.7, r=1.05+2.1*((i*.618+.13)%1), h=-.48+.66*((i*.414+.2)%1), s=.13+.05*(i%4);
      const x=Math.sin(k)*r+.42*Math.sin(t*s+i*1.7)+.16*Math.sin(t*s*2.7+i), z=Math.cos(k)*r+.42*Math.cos(t*s*.83+i*2.3)+.13*Math.sin(t*s*3.1+i*5), y=h+.13*Math.sin(t*s*1.9+i*3.1)+.05*Math.sin(t*1.1+i);
      const b=Math.max(0,Math.sin(t*(.52+.05*(i%5))+i*2.1)), q=.86+.14*Math.sin(t*7+i*9);   /* on for two or three seconds, dark for as long */
      a.push(x,y,z,b*b*(3-2*b)*q)
    }
    return a
  }

  function fieldData(){
    const plants=[];
    /* Width divided by height after trimming transparent film. */
    const ratios=[.50,.55,.56,1.11,1.04,1.95,.77,.82,.93,1.4,1,1,.70,.63,.64,.60,1.37,1.47,1.35,1.33,.49,.36,.49,.47,1.29,1.81,1.67,.99,.74,.52,.65,.42,.57,.58,.66,.56,.35,.65,.61,.33,.36,.28];
    let state=238771;
    const random=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
    const pick=a=>a[Math.floor(a.length*random())];
    function plant(x,z,tile,h,w,stiffness){
      const radius=Math.hypot(x,z);
      if(radius<.345||radius>8.8)return;
      if(tile>=12){
        if(tile>=36&&radius<1.28)return;
        if((tile>=16&&tile<20||tile>=24&&tile<32)&&radius<1.25)return;
        h*=Math.min(1,.44+.36*radius);
        if(tile>=32&&tile<36)h*=radius<2?.68:.88;
        if(tile<16||tile>=20&&tile<32)h*=.89;
        w=h*ratios[tile]
      }else if(radius<.76){
        h*=.59+.47*radius;w*=.72
      }
      const u=.5+Math.atan2(x,z)/(2*Math.PI);
      plants.push({radius,rank:random(),data:[x,z,h,w*(random()<.5?-1:1),tile,random(),stiffness*(.8+.36*random()),u]})
    }
    for(let i=0;i<6500;i++){
      const a=random()*2*Math.PI,r=.35+8*random()**.76,x=Math.sin(a)*r,z=Math.cos(a)*r;
      const tuft=random()<.54, high=random()<.3;
      const h=(.23+.25*random()+.065*Math.sin(x*4+z*1.2))*(tuft?.83:high?1.35:1);
      plant(x,z,tuft?pick([3,4,5,5,8,9,10,11]):pick([0,1,2,6,7]),h,h*(tuft?1.27:.49),tuft?.75:1.04)
    }
    /* Seeds fall in loose drifts. The long axis follows each patch of open ground. */
    const cowslip=[12,13,14,15], blue=[20,21,22,23], anemone=[32,33,34,35];
    const oxeye=[36,37,38,39], gold=[16,17,19], yellow=[24,25,26], pink=[28,29,30,31];
    function drift(x,z,type,h,size,n){
      const a=random()*6.28;
      for(let i=0;i<n;i++){
        const k=pick(type), u=random()*6.28, d=Math.sqrt(random())*size;
        const l=d*Math.cos(u), r=d*Math.sin(u)*.58;
        plant(x+l*Math.cos(a)-r*Math.sin(a),z+l*Math.sin(a)+r*Math.cos(a),k,
          h*(.78+.4*random()),0,type===gold?.47:type===blue?.78:type===cowslip?.64:.75)
      }
    }
    for(let j=0;j<199;j++){
      const r=1.45+random()*6.56, a=random()*6.283;
      const type=pick(r>4.4?[anemone,anemone,anemone,oxeye,blue,yellow,cowslip,gold]:
        [blue,blue,cowslip,cowslip,oxeye,yellow,pink,gold,anemone]);
      const h=type===oxeye?.56:type===gold?.39:type===anemone?.435:.46;
      drift(r*Math.sin(a),r*Math.cos(a),type,h*(.85+.35*random()),.43+random()*.46,6+random()*11)
    }
    for(const p of [[-.87,1.29,cowslip,.48,.53,11],[.62,.95,blue,.42,.45,14],
      [-.32,.69,blue,.31,.32,8],[1.26,1.97,oxeye,.51,.54,5],[-1.37,2.36,anemone,.48,.59,12],
      [.32,.58,cowslip,.36,.3,5],[-.82,-.76,anemone,.39,.5,9],[1.2,-.48,cowslip,.46,.49,9]])drift(...p);
    for(let i=0;i<32;i++){
      const a=random()*6.283,r=1.41+random()*5;
      plant(Math.sin(a)*r,Math.cos(a)*r,pick([40,41]),.45+random()*.17,.26,.67)
    }
    return plants.filter(({rank,radius,data})=>{
      const tile=data[4];
      if(tile<12||tile>=40)return true;
      if(tile>=28&&tile<32)return rank<=.32;
      return rank<=(radius<1.2?.75:.67)
    }).sort((a,b)=>b.radius-a.radius)
  }
  const wide=aspect=>aspect<1?1.23:Math.max(.55,1.04/aspect);   /* the lens: how far it sees up from the middle of the picture */
  /* The six walls of a box round the viewer, as the graphics chip orders them: right, left, up, down, front, back.
     Each one is a camera: its columns say where right, up and ahead are. The mirrors look the world up in this box.
     It has no joint behind you, where the back of the player looks, as one wide picture of all directions would. */
  const WALLS=[[0,0,1,0,1,0,-1,0,0],[0,0,-1,0,1,0,1,0,0],[1,0,0,0,0,1,0,-1,0],[1,0,0,0,0,-1,0,1,0],[1,0,0,0,1,0,0,0,1],[-1,0,0,0,1,0,0,0,-1]];
  function renderer(early,map){
    const g=gl, objects=[];
    function program(vs,fs,dark){
      const p=g.createProgram();
      for(const [type,code] of [[g.VERTEX_SHADER,vs],[g.FRAGMENT_SHADER,fs]]){
        const shader=g.createShader(type);
        g.shaderSource(shader,dark?code.replace('#version 300 es','#version 300 es\n#define NIGHT'):code);g.compileShader(shader);
        if(!g.getShaderParameter(shader,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(shader));
        g.attachShader(p,shader);g.deleteShader(shader)
      }
      g.linkProgram(p);
      if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
      objects.push(()=>g.deleteProgram(p));
      const uniforms={};
      return ()=>{g.useProgram(p);return name=>uniforms[name]??(uniforms[name]=g.getUniformLocation(p,name))}
    }
    const sky=program(flat,background), grass=meadow&&program(blade,surface), film=program(flat,finish);
    /* The same for the night. Each is made once: in a quiet moment after the scene has come in (warm), or at the latest when night falls. */
    const made={}, make={
      sky(){
        const t=g.createTexture(), data=new Uint8Array(32768); for(let i=0;i<32768;i++)data[i]=Math.random()*256;
        objects.push(()=>g.deleteTexture(t));
        g.activeTexture(g.TEXTURE6);g.bindTexture(g.TEXTURE_3D,t);g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
        g.texParameteri(g.TEXTURE_3D,g.TEXTURE_MIN_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_3D,g.TEXTURE_MAG_FILTER,g.LINEAR);
        g.texImage3D(g.TEXTURE_3D,0,g.R8,32,32,32,0,g.RED,g.UNSIGNED_BYTE,data);
        return program(flat,background,true)
      },
      film:()=>program(flat,finish,true),
      ...(meadow?{grass:()=>program(blade,surface,true),worms:()=>program(worms,worm)}:{})
    };
    const dusk=name=>(made[name]||(made[name]=make[name]()))();
    function warm(){const n=Object.keys(make).find(n=>!made[n]); if(n)made[n]=make[n](); return !!n}
    function moonrise(u,dark,tall,lens){
      const put=(name,v)=>g.uniform1f(u(name),v);
      put('night',dark);put('eye',meadow?.765:1.53);put('expo',meadow?2.1:1.75);put('fog',meadow?.13:.05);put('clouds',meadow?.25:1);put('clear',meadow?1:.35);put('size',.036);put('pixel',2*Math.abs(lens)/tall);
      g.uniform3fv(u('moon'),MOON[current]);g.uniform3f(u('glowc'),1.15,1.15,1.15);
      g.uniform4fv(u('lamp'),lamps);g.uniform3fv(u('lampc'),lampc);g.uniform4fv(u('fly'),flies);
      g.uniform1i(u('map'),5);g.uniform1i(u('grain'),6)
    }
    /* 0 the panorama, 1 the plants, 2 the frame before the film look, 3 the little first picture, 5 the light map, 6 random numbers */
    function texture(index,img){
      const t=g.createTexture();
      objects.push(()=>g.deleteTexture(t));
      g.activeTexture(g.TEXTURE0+index);g.bindTexture(g.TEXTURE_2D,t);
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,index===0||index===3||index===5?g.REPEAT:g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,img?g.LINEAR_MIPMAP_LINEAR:g.LINEAR);
      if(img){
        g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,index===1);
        g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,img);
        g.generateMipmap(g.TEXTURE_2D)
      }
      return t
    }
    const fbo=g.createFramebuffer();
    objects.push(()=>g.deleteFramebuffer(fbo));
    let first=texture(3,early);
    if(map)texture(5,map);
    const output=texture(2);
    let full=false;
    const vao=g.createVertexArray(), buffer=g.createBuffer(), plants=meadow?fieldData():[];
    objects.push(()=>{g.deleteBuffer(buffer);g.deleteVertexArray(vao)});
    let count=0,density=0,w=0,h=0;
    g.bindVertexArray(vao); g.bindBuffer(g.ARRAY_BUFFER,buffer);
    for(let i=0;i<2;i++){
      g.enableVertexAttribArray(i); g.vertexAttribPointer(i,4,g.FLOAT,false,32,16*i);g.vertexAttribDivisor(i,1)
    }
    g.bindVertexArray(null);
    function resize(width,height){
      if(w===width&&h===height)return;
      cv.width=w=width;cv.height=h=height;g.viewport(0,0,w,h);
      g.activeTexture(g.TEXTURE2);g.bindTexture(g.TEXTURE_2D,output);
      g.texImage2D(g.TEXTURE_2D,0,g.RGBA,w,h,0,g.RGBA,g.UNSIGNED_BYTE,null);
      g.bindFramebuffer(g.FRAMEBUFFER,fbo);
      g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,output,0);
      if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('No film buffer')
    }
    /* Runs a drawing command for the whole picture, or for the four strips around the hole. */
    function strips(hole,W,H,fn){
      if(!hole)return fn();
      g.enable(g.SCISSOR_TEST);
      for(const r of [[0,0,W,hole.b],[0,hole.t,W,H-hole.t],[0,hole.b,hole.l,hole.t-hole.b],[hole.r,hole.b,W-hole.r,hole.t-hole.b]])
        if(r[2]>0&&r[3]>0){g.scissor(...r);fn()}
      g.disable(g.SCISSOR_TEST)
    }
    /* The world itself, without the film look. hole: the part the player covers anyway, nothing is drawn there. */
    function paint(camera,lensX,lensY,wall,clear,hole,W,H,dark,drop=0){
      const common=u=>{
        g.uniformMatrix3fv(u('view'),false,transpose(camera)); g.uniform2f(u('lens'),lensX,lensY); g.uniform1f(u('drop'),drop);
        g.uniform1f(u('field'),meadow?1:0);g.uniform1f(u('time'),time);g.uniform1f(u('cube'),wall?1:0);g.uniform1f(u('sharp'),clear);
        if(dark>0)moonrise(u,dark,H,lensY)
      };
      const s=dark>0?dusk('sky'):sky();common(s);g.uniform1i(s('plate'),full?0:3);g.uniform1i(s('early'),3);strips(hole,W,H,()=>g.drawArrays(g.TRIANGLES,0,3));
      if(!grass||!full||clear<=0)return;
      const level=wall?1:quality*(small?.77:1);
      g.bindVertexArray(vao);
      if(density!==level){
        density=level;
        const data=plants.filter(p=>p.rank<level||p.radius<1.7||p.data[4]>=36);
        count=data.length;
        g.bindBuffer(g.ARRAY_BUFFER,buffer);
        g.bufferData(g.ARRAY_BUFFER,new Float32Array(data.flatMap(p=>p.data)),g.STATIC_DRAW)
      }
      const u=dark>0?dusk('grass'):grass();common(u);g.uniform1i(u('plants'),1);
      g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);
      strips(hole,W,H,()=>g.drawArraysInstanced(g.TRIANGLE_STRIP,0,14,count));
      g.bindVertexArray(null);
      if(dark>0&&!wall){   /* the glow-worms. The mirrors do not get them painted into their box: they work them out live, see uFly */
        const f=dusk('worms');g.uniformMatrix3fv(f('view'),false,transpose(camera));g.uniform2f(f('lens'),lensX,lensY);g.uniform1f(f('drop'),drop);g.uniform1f(f('tall'),H);g.uniform1f(f('night'),dark);g.uniform4fv(f('fly'),flies);
        g.blendFunc(g.ONE,g.ONE);strips(hole,W,H,()=>g.drawArrays(g.POINTS,0,FLIES))
      }
      g.disable(g.BLEND)
    }
    function draw(camera,cover){
      const size=scene.clientHeight, aspect=scene.clientWidth/size;
      const seen=size-UNDER;   /* the points are counted for the part you see; what runs on behind Safari's bar comes on top */
      const scale=Math.min(devicePixelRatio,small?2:1.5,Math.sqrt((!small?3.3e6:finest>512?1.4e6:1.1e6)*seen/scene.clientWidth)/seen)*quality;
      const width=Math.round(size*aspect*scale), height=Math.round(size*scale);
      if(!width||!height)return;
      const base=size-UNDER, lens=wide(scene.clientWidth/base);   /* the view is worked out for the part you see; the picture only goes on further down */
      resize(width,height);
      g.bindFramebuffer(g.FRAMEBUFFER,fbo);
      const hole=cover&&{l:Math.round(cover.l*scale),r:Math.round(cover.r*scale),b:Math.round((size-cover.b)*scale),t:Math.round((size-cover.t)*scale)};
      const dark=map?night:0;
      paint(camera,scene.clientWidth/base*lens,lens*size/base,false,sharp,hole,w,h,dark,lens*UNDER/base);
      g.bindFramebuffer(g.FRAMEBUFFER,null);
      g.activeTexture(g.TEXTURE2);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,dark>0?g.LINEAR_MIPMAP_LINEAR:g.LINEAR);
      if(dark>0)g.generateMipmap(g.TEXTURE_2D);   /* smaller and smaller copies of the picture: from them comes the light that lamps bleed into the dark */
      const u=dark>0?dusk('film'):film();if(dark>0)g.uniform1f(u('night'),dark);g.uniform1i(u('frame'),2);g.uniform2f(u('pixel'),1/w,1/h);
      g.uniform1f(u('time'),time);g.uniform1f(u('field'),meadow?1:0);
      strips(hole,w,h,()=>g.drawArrays(g.TRIANGLES,0,3))
    }
    /* What the mirrors see: the six walls, handed to both mirror programs. One wall in each frame, so nothing stutters;
       a mirror keeps showing the box it has until the new one is complete. They are painted beside the picture, in a
       target of their own: changing the size of the canvas back and forth asked phones for far too much memory. The glass
       reflects only a few per cent and gets by with a smaller box, and so does the metal on older phones. */
    let wall=6, shade=0, side, sideTex, block;   /* shade: the time of day the walls are painted at, 0 or 1 */
    const finest=!small?1024:devicePixelRatio>=3&&Math.min(screen.width,screen.height)>=393?1024:512;
    function next(){
      if(wall>5)return false;
      const sizes=MIR.map((m,i)=>!full?128:i?finest/(small?4:2):finest), top=Math.max(...sizes);
      if(!side){
        side=g.createFramebuffer();sideTex=g.createTexture();block=new Uint8Array(top*top*4);
        g.activeTexture(g.TEXTURE4);g.bindTexture(g.TEXTURE_2D,sideTex);
        g.texImage2D(g.TEXTURE_2D,0,g.RGBA,top,top,0,g.RGBA,g.UNSIGNED_BYTE,null);
        g.bindFramebuffer(g.FRAMEBUFFER,side);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,sideTex,0);
        if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('No wall buffer')
      }
      g.bindFramebuffer(g.FRAMEBUFFER,side);
      let done=0;
      MIR.forEach((m,i)=>{
        const n=sizes[i];
        if(done!==n){   /* upside down, because the first row that is read is the lowest one */
          g.viewport(0,0,n,n);paint(WALLS[wall],1,-1,true,full?1:0,null,n,n,shade);
          g.readPixels(0,0,n,n,g.RGBA,g.UNSIGNED_BYTE,block);done=n
        }
        m.landscape(wall,n,block)
      });
      if(w)g.viewport(0,0,w,h);
      if(++wall>5){aside();painted()}
      return true
    }
    function aside(){if(side){g.deleteFramebuffer(side);g.deleteTexture(sideTex);side=sideTex=block=null}}
    objects.push(aside);
    function reflect(now,at){aside();wall=0;shade=at;if(now)while(next());dirty=true}
    return {
      draw,reflect,next,warm,
      night:!!map,
      get full(){return full},
      add(i,image){texture(i,image)},
      sharpen(){full=true},
      calm(){if(first){g.deleteTexture(first);first=null}},   /* the little picture has done its work */
      free(){objects.forEach(fn=>fn())}
    }
  }

  /* The mirrors show the world from a box. a: the time of day in the box they show, b: that of the box which is being painted or faded in,
     why: 'first' the soft view, 'sharp' the finished one, 'turn' the other time of day, 'again' after a lost graphics chip.
     Only one of them happens at a time, and what fades in the mirrors fades by the same number behind the player. */
  let box={a:0,b:null,why:'',done:false}, sharpen=false, asked=0, warmed=false, warmAt=0;
  function repaint(why,at,now){box.b=at;box.why=why;box.done=false;engine.reflect(now,at)}
  function settle(keep){MIR.forEach(m=>m.settle(keep));if(keep)box.a=box.b;box.b=null;box.why='';box.done=false}
  function painted(){
    if(box.why==='first'||box.why==='again')settle(true);
    else{box.done=true;if(box.why==='sharp'&&!sharpAt){sharpAt=performance.now();later()}}   /* now the sharp view exists on both sides: fade it in behind the player and in the mirrors at once */
  }
  const turning=()=>!!(engine&&ready&&engine.night&&(press||nightT!==box.a));   /* someone wants the other time of day */
  function boxes(){
    if(box.done){
      if(box.why==='sharp'&&(sharp>=1||turning())){sharp=1;engine.calm();settle(true)}
      else if(box.why==='turn'&&!press&&night===nightT)settle(night===box.b)
    }
    if(box.why||!ready)return;
    if(sharpen){sharpen=false;repaint('sharp',box.a,reduced.matches)}
    else if(turning())repaint('turn',1-box.a,reduced.matches||!engine.full);
    else if(engine.night&&sharp>=1&&!warmed){const t=performance.now(); if(t-input>900&&t-sharpAt>2000&&t-warmAt>350){warmAt=t;warmed=!engine.warm()}}   /* get the night ready, one piece at a time, while nobody is doing anything */
  }
  const showing=()=>box.b===null||!box.done?1:box.why==='sharp'?sharp:Math.abs(night-box.a);
  /* The lamps of the night, in metres round you. The player is one of them: turned round, its screen shines into the scene. */
  let lamps=new Float32Array(16), lampc=new Float32Array(12).fill(1), flies=new Float32Array(FLIES*4), glints=new Float32Array(40);
  function kindle(camera,yaw,pitch){
    const face=Math.cos((ry+yaw)*RAD)*Math.cos((rx+pitch)*RAD), shine=Math.max(0,-face)*.25+glow*(.07+.12*Math.max(0,face)), tone=[.80,.92,1.].map((v,i)=>.8*v+.2*bgC[i]/Math.max(...bgC,1));
    const at=[1,4,7].map(i=>camera[i]*-.06+camera[i+1]*1.3); lamps.set([...at,shine],0); lampc.set(tone,0);
    if(meadow){
      const s=swarm(time); flies.set(s);
      const near=[]; for(let i=0;i<FLIES;i++){const [x,y,z,b]=s.slice(i*4,i*4+4), d=Math.hypot(x,y,z); near.push([b/d,x,y,z,b,d])}
      near.sort((a,b)=>b[0]-a[0]).slice(0,10).forEach(([,x,y,z,b,d],i)=>{glints.set([x/d,y/d,z/d,b*Math.min(1,1.7/d)],i*4); if(i<3){lamps.set([x,y,z,.05*b],4+i*4);lampc.set([.6,1,.16],3+i*3)}})   /* the ten brightest also show in the mirrors, the three brightest light the ground */
    }else{
      const beat=.5+.5*Math.tanh(3.4*Math.sin(time*3.5)), w=.35+1.75*beat;   /* the beacons blink, as they do in London */
      lamps.set([-1.18,.672,2.36,w, 4.08,.672,10.7,w, 0,0,0,0],4); lampc.fill(1,3)
    }
  }
  function dispose(){
    engine?.free();engine=null;current='';sharp=sharpAt=0;box={a:0,b:null,why:'',done:false};sharpen=warmed=false;cv.width=cv.height=1
  }
  /* The studio again, at once and everywhere: behind the player and in the mirrors. */
  function studio(){come(0);dispose();MIR.forEach(m=>m.view(RX(0),0,0))}
  function visible(on){
    ready=on;start=performance.now();inked=0;
    root.classList.toggle('outside',on);
    hint.textContent=on?'Drag to look around · drag the frame to turn the player':studioHint;
    if(!on){
      hand=null;silence(false);
      clearTimeout(release);release=setTimeout(()=>{studio();wake()},2500)   /* frame() does it as soon as the scene has faded; this is for when no pictures are drawn */
    }
    dirty=true;later()
  }
  function fail(e){
    console.warn('Scenery unavailable',e);visible(false)
  }
  function restore(){
    if(engine)repaint('again',box.a,false); wake()
  }
  /* A first look at the picture: the darkest spot in each of 128 by 64 fields, and the colour of its upper rim. The phone's own status bar
     takes the colour of the page behind the scene, so that is the rim, as dark as the film look makes it there. */
  const sight=new Uint8Array(8192);
  function survey(img){
    const c=document.createElement('canvas'), x=c.getContext('2d',{willReadFrequently:true}); c.width=512;c.height=256; x.drawImage(img,0,0,512,256);
    const d=x.getImageData(0,0,512,256).data, sum=[0,0,0]; sight.fill(255);
    for(let i=0;i<131072;i++){
      const at=(i>>11<<7)+(i%512>>2), [r,g,b]=[d[i*4],d[i*4+1],d[i*4+2]]; sight[at]=Math.min(sight[at],.3*r+.59*g+.11*b);
      if(i>=8192&&i<32768){sum[0]+=r;sum[1]+=g;sum[2]+=b}
    }
    root.style.setProperty('--rim',`rgb(${sum.map(v=>Math.round(v/24576*.68)).join(',')})`)
  }
  /* The writing in the corners looks for itself what is behind it: dark on a bright sky, white with a soft shadow everywhere else.
     Each corner decides for itself; a thin branch across it does not count. */
  const words=['.tl','.tr','.bl','.br'].map(n=>$('.hud'+n)), tight=document.createRange(); let inked=0;
  function behind(camera,o,e){
    tight.selectNodeContents(e); const r=tight.getBoundingClientRect(), tall=o.height-UNDER, aspect=o.width/tall, lens=wide(aspect), y=(1-2*(r.top+r.height/2-o.top)/tall)*lens;
    return !r.width?[]:[0,1,2,3,4,5,6].map(i=>{
      const x=(2*(r.left+r.width*i/6-o.left)/o.width-1)*aspect*lens, [a,b,c]=[0,3,6].map(n=>camera[n]*x+camera[n+1]*y+camera[n+2]);
      return sight[Math.min(63,(.5-Math.asin(b/Math.hypot(a,b,c))/Math.PI)*64|0)*128+((.5+Math.atan2(a,c)/(2*Math.PI))*128&127)]
    })
  }
  function ink(camera){
    const o=scene.getBoundingClientRect();
    words.map(e=>behind(camera,o,e).sort((a,b)=>a-b)[1]).forEach((k,i)=>{const c=words[i].classList; c.toggle('ink',!nightT&&k>(c.contains('ink')?130:160))})
  }
  async function load(key,id){
    try{
      if(!gl){
        gl=cv.getContext('webgl2',{antialias:false,alpha:false,depth:false,stencil:false,preserveDrawingBuffer:false});
        if(gl)few=small||gl.getParameter(gl.MAX_TEXTURE_SIZE)<6144
      }
      if(!gl||gl.isContextLost()||!MIR.length||document.hidden)return;
      const [early,map]=await Promise.all([picture(key+'-p'),own(key)?picture(key+'-l').catch(()=>null):null]);
      near(key);   /* the large ones are on their way while the little one is shown */
      if(id!==revision||document.hidden)return;
      clearTimeout(release);dispose();come(0);
      meadow=key==='glade';current=key;
      time=pan=down=px=py=lookX=lookY=lastFrame=vx=vy=cost=ticks=0; quality=1;
      survey(early); engine=renderer(early,map); repaint('first',map?nightT:0,true);
      if(gl.getError()!==gl.NO_ERROR)throw Error('Texture upload');
      visible(true);
      /* One picture after the other: unpacked, handed to the graphics chip, dropped. All at once is too much for some phones. */
      const mine=engine;
      try{for(const [i,n] of parts(key).entries()){const im=await picture(n);if(id!==revision||engine!==mine)return;mine.add(i,im);im.src=''}}
      catch(e){console.warn('Only the soft view',e);return}
      engine.sharpen(); sharpen=true;
      if(gl.getError()!==gl.NO_ERROR)throw Error('Texture upload');
      dirty=true; wake()
    }catch(e){if(id===revision)fail(e)}
  }
  function choose(code,force=false){
    const key=covers[code]||'';
    if(key===wanted&&!force)return;
    wanted=key;revision++;clearTimeout(loading);
    if(ready)visible(false);
    if(!key||document.hidden)return;
    if(current===key&&engine){clearTimeout(release);visible(true);return}
    const id=revision;
    loading=setTimeout(()=>load(key,id),current&&!reduced.matches?520:90)
  }
  function reading(){
    lastFrame=0;
    if(readT){hand=null;silence(false);vx=vy=0}
    dirty=true
  }
  /* The rectangle that lies behind the player for sure, whichever way it is turned (nothing if it stands edge-on). */
  function covered(yaw,pitch){
    const a=(ry+yaw)*RAD, b=(rx+pitch)*RAD, sa=Math.abs(Math.sin(a)), sb=Math.abs(Math.sin(b));
    if(sa>.92||sb>.8)return null;
    const p=dev.getBoundingClientRect(), o=scene.getBoundingClientRect(), round=18*zm*S+8;
    const x=p.width*dev.clientHeight*sb/camD/2+round, y=p.height*dev.clientWidth*sa/camD/2+p.width*sa*sb+round;
    const c={l:p.left-o.left+x,r:p.right-o.left-x,t:Math.max(0,p.top-o.top+y),b:Math.min(o.height,p.bottom-o.top-y)};
    return c.r-c.l>40&&c.b-c.t>40&&(c.r-c.l)*(c.b-c.t)>.3*o.width*o.height?c:null   /* it costs four passes over the plants, so only where it saves a lot (phones) */
  }
  /* Standing in the scene: with tilt control on, the phone is a window. Where you point it is where you look, all the
     way round and up and down. Dragging still turns the view; that only moves the direction which counts as "ahead". */
  const windowed=true; let pose=null, held=null, north=null, stood=null, dusky=0;
  const spin=Math.sign(Math.atan2(RY(.1)[2],RY(.1)[8]))||1;   /* which way pan turns the view */
  if(windowed)addEventListener('deviceorientation',e=>{
    if(e.alpha==null||e.beta==null||e.gamma==null||!tiltOn||!ready)return;
    const a=e.alpha*RAD,b=e.beta*RAD,c=e.gamma*RAD, cA=Math.cos(a),sA=Math.sin(a),cB=Math.cos(b),sB=Math.sin(b),cG=Math.cos(c),sG=Math.sin(c);
    /* the phone's right, up and "through the back", as east, up, north */
    let r=[cA*cG-sA*sB*sG,-cB*sG,cG*sA+cA*sB*sG], u=[-cB*sA,sB,cA*cB]; const f=[-(cG*sA*sB+cA*sG),-cB*cG,-(sA*sG-cA*cG*sB)];
    const o=((screen.orientation&&screen.orientation.angle)||window.orientation||0)*RAD, co=Math.cos(o), so=Math.sin(o);
    [r,u]=[r.map((v,i)=>co*v-so*u[i]),u.map((v,i)=>co*v+so*r[i])];   /* held sideways: the picture's right and up, turned back against the screen's turn (the other way round the meadow hung upside down) */
    pose=[r,u,f]; if(!raf)wake()
  });
  function through(dt,usual){
    if(!windowed||!tiltOn||!pose||!ready||reduced.matches){held=north=stood=null;return null}
    if(readT&&stood)return stood;   /* an album is open: the view stays exactly where you held it, until you close the album */
    const k=held?1-Math.exp(-dt*14):1; held=held?held.map((v,i)=>v.map((x,j)=>x+(pose[i][j]-x)*k)):pose.map(v=>v.slice());
    let [r,u,f]=held; const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l)}, cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    f=unit(f); r=unit(cross(u,f)); u=cross(f,r);
    /* The moment it starts you keep facing the way you faced. Up and down are the real ones: held upright the phone shows the horizon,
       flat on a table it looks straight down at the ground, and the mirrors then show the sky above you. */
    if(north===null)north=Math.atan2(usual[2],usual[8])-Math.atan2(Math.abs(f[1])<.9?f[0]:u[0],Math.abs(f[1])<.9?f[2]:u[2])-spin*pan;
    const y=north+spin*pan, cy=Math.cos(y), sy=Math.sin(y), turn=v=>[v[0]*cy+v[2]*sy,v[1],-v[0]*sy+v[2]*cy];
    [r,u,f]=[turn(r),turn(u),turn(f)];
    return stood=[r[0],u[0],f[0],r[1],u[1],f[1],r[2],u[2],f[2]]
  }
  function frame(now,yaw,pitch){
    if(document.hidden||(!current&&!blend))return;
    const clock=performance.now(), delta=lastFrame?clock-lastFrame:0;
    lastFrame=clock;
    const dt=Math.min(delta,100)/1000, still=reduced.matches;
    const goal=ready?1:0;
    if(way!==goal){   /* a slow picture (the first one of a scene) does not swallow part of the fade */
      come(still?goal:clamp(way+(ready?1:-1)*Math.min(delta,50)/480,0,1));
      if(way!==goal)later();
      else if(!ready){clearTimeout(release);dispose()}
    }
    const live=ready&&!readT&&!still;
    if(sharpAt&&sharp<1){sharp=still?1:clamp((clock-sharpAt)/900,0,1);sharp=sharp*sharp*(3-2*sharp);dirty=true;if(sharp<1)later();else engine?.calm()}
    if(live){
      time+=delta/1000;
      if(!hand){
        const k=1-Math.exp(-dt*5.1), free=held?0:1;   /* as a window the phone itself is the view: no extra swaying */
        lookX+=(free*clamp(ax,-1,1)*.61-px-lookX)*k;
        lookY+=(free*clamp(ay,-1,1)*.22-py-lookY)*k;
        pan+=vx*dt;down=clamp(down+vy*dt,-1.03,.99);
        vx*=Math.exp(-dt*6);vy*=Math.exp(-dt*6)
      }
      if(delta>0&&clock-start>650&&(!sharpAt||clock-sharpAt>1500)){   /* loading does not count as slow */
        cost+=Math.min(delta,100);ticks++;
        if(ticks>=45){
          const ms=cost/ticks;
          /* A phone that saves power draws only 30 pictures a second (33 ms each). That is not slowness: there the sharpness climbs back
             step by step, and only a real miss takes it down again (then it waits 20 s before it tries once more). */
          const halved=small&&ms>31.5&&ms<35.5;
          if(ms>(small?38:21)){quality=Math.max(.64,quality-.12);roof=quality;roofAt=clock}
          else if(ms<(small?24:17.1)||(halved&&(quality<roof-.01||clock-roofAt>20000)))quality=Math.min(1,quality+.06);
          ticks=cost=0
        }
      }
    }
    const portrait=innerWidth<innerHeight,angle=pan+lookX+(portrait?(meadow?-.075:-.12):0), elevation=clamp((portrait?(meadow?.2:.12):meadow?.155:.035)+down+lookY,-1.27,1.27);
    const usual=mm(RY(angle),RX(elevation)), camera=through(dt,usual)||usual;
    if(engine?.night&&(night>0||turning()))kindle(camera,yaw,pitch);
    if(engine)boxes();
    if(night!==dusky){dusky=night;dirty=true}   /* day turns to night (or back) while the scene stands still behind an open album: paint it again all the same */
    if(ready&&(still||clock-inked>120)){inked=clock;ink(camera)}
    if(ready&&(live||dirty)){
      dirty=false;
      /* at rest the whole picture is needed: the player may still move over it */
      try{if(engine.next()){dirty=true;later()} engine.draw(camera,live&&read<.01?covered(yaw,pitch):null)}catch(e){fail(e);return}
    }
    /* Reflected rays are expressed in the rotating studio. Undo that turn first. */
    const dir=transpose(mm(camera,mm([1,0,0,0,-1,0,0,0,-1],mm(RX(pitch*RAD),RY(yaw*RAD)))));
    MIR.forEach(m=>m.view(dir,blend,meadow?.0094*Math.sin(time*2.1):0,showing(),meadow&&engine?.night&&night>0?glints:null,night));
    if(live)try{rustle(clock,held?spin*Math.atan2(camera[2],camera[8]):angle)}catch(_){silence(true)}
  }
  function grab(e){
    if(!ready||readT||e.target.closest('#dev')||!e.isPrimary||e.button!==0)return false;
    const box=dev.getBoundingClientRect();
    if(e.clientX>=box.left-6&&e.clientX<=box.right+6&&e.clientY>=box.top-5&&e.clientY<=box.bottom+6)return false;
    hand={x:e.clientX,y:e.clientY,t:performance.now(),id:e.pointerId};
    vx=vy=0;
    try{scene.setPointerCapture(e.pointerId)}catch(_){}
    return true
  }
  addEventListener('pointermove',e=>{
    if(!hand||hand.id!==e.pointerId)return;
    const t=performance.now(), ms=Math.max(12,t-hand.t), s=2.7/Math.min(innerWidth,innerHeight);
    const x=(hand.x-e.clientX)*s,y=(hand.y-e.clientY)*s;
    pan+=x; down=clamp(down+y,-1.03,.99);
    vx=.4*vx+.6*clamp(x*1000/ms,-2.7,2.7);vy=.4*vy+.6*clamp(y*1000/ms,-1.8,1.8);
    hand={x:e.clientX,y:e.clientY,t,id:e.pointerId}; dirty=true;wake()
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture'])addEventListener(name,e=>{
    if(!hand||hand.id!==e.pointerId)return;
    if(reduced.matches||performance.now()-hand.t>65||name==='pointercancel')vx=vy=0;
    hand=null;
    pan+=lookX;down+=lookY;lookX=lookY=0;
    px=clamp(ax,-1,1)*.61;py=clamp(ay,-1,1)*.22
  });
  cv.addEventListener('webglcontextlost',e=>{
    e.preventDefault();revision++;visible(false);studio()
  });
  const retry=()=>choose(wanted==='glade'?'CR':wanted?'PH':'',true);
  cv.addEventListener('webglcontextrestored',retry);
  addEventListener('resize',()=>{dirty=true});
  document.addEventListener('visibilitychange',()=>{
    lastFrame=0;
    if(document.hidden){silence(true);clearTimeout(loading);hand=null;if(small)leave()}
    else if(!ready&&wanted)retry()
  });
  /* Phones keep pages you have left in memory. Take nothing along there: the scene is back within a moment, its files are on the device. */
  function leave(){if(ready||engine){revision++;ready=false;root.classList.remove('outside');clearTimeout(release);studio()}}
  addEventListener('pagehide',leave);
  addEventListener('pageshow',e=>{if(e.persisted&&!ready&&wanted)retry()});
  reduced.addEventListener('change',()=>{calm=reduced.matches;lastFrame=0;dirty=true;silence(false);wake()});
  $('#snd').addEventListener('click',()=>{if(!snd)silence(true)});
  choose(sceneryAlbum);
  setTimeout(prepare,wanted?2500:400);
  return {choose,near,frame,grab,restore,reading,
    get windowed(){return ready&&!!held},   /* the phone is a window into the scene right now: then tilting it moves the world only, not the player */
    get dark(){return engine?.night?blend:0},   /* how far a scene that has a night of its own covers the room: there the dark film is not needed */
    get waits(){   /* the night waits for a moment, until the mirrors have it too */
      const w=turning()&&!(box.why==='turn'&&box.done), t=performance.now(); if(!w)asked=0;else if(!asked)asked=t; return w&&t-asked<2200},
    get active(){return ready},get sharp(){return sharp},get ease(){return ready&&quality<.7?.85:1}}
})();
