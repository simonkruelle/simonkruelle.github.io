/* Two views from a fixed point. Here Y is up and positive Z is the view at the start.
   Only the last matrix, at the mirror, has to know about the studio axes. */
window.outside=(()=>{
  const root=document.documentElement, cv=document.createElement('canvas');
  cv.id='outdoors'; cv.setAttribute('aria-hidden','true'); world.before(cv);
  const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)), transpose=m=>[m[0],m[3],m[6],m[1],m[4],m[7],m[2],m[5],m[8]];
  const small=TOUCH||innerWidth<721, reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let gl, meadow, current='', wanted='', ready=false, start=0, way=0, blend=0, time=0, lastFrame=0;
  let pan=0, down=0, lookX=0, lookY=0, vx=0, vy=0, hand, px=0, py=0, quality=1, cost=0, ticks=0;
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
  function rustle(now,angle){
    if(!meadow||!snd||!ac||!out||document.hidden||readT||!ready||reduced.matches||now-input>21000){silence(document.hidden||!snd);return}
    if(!sound){
      sound=[];
      for(const side of [-1,1])for(const high of [false,true]){
        const src=ac.createBufferSource(), g=ac.createGain(), band=ac.createBiquadFilter(), p=ac.createStereoPanner();
        const buf=ac.createBuffer(1,Math.round(ac.sampleRate*(2.6+Math.random())),ac.sampleRate), data=buf.getChannelData(0);
        let crackle=0;
        for(let i=0;i<data.length;i++){
          if(Math.random()<.0019)crackle=Math.random()**3;
          crackle*=.996;
          data[i]=(Math.random()*2-1)*(high?.13+crackle:1)
        }
        band.type='bandpass'; band.Q.value=high?.68:.49;
        src.buffer=buf; src.loop=true; p.pan.value=.79*side; g.gain.value=0;
        src.connect(band).connect(g).connect(p).connect(out);src.start();
        sound.push({src,band,g,side,high})
      }
    }
    const k=clamp((20800-(now-input))/3500,0,1);
    for(const {band,g,side,high} of sound){
      const w=gust(side*.52*Math.cos(angle),-side*.52*Math.sin(angle),time);
      band.frequency.setTargetAtTime(high?2400+2300*w:290+520*w,ac.currentTime,.1);
      g.gain.setTargetAtTime(k*(high?.063:.037)*(.12+w*w),ac.currentTime,.21)
    }
  }

  const flat=`#version 300 es
  out vec2 v;
  void main(){v=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; gl_Position=vec4(v,0,1);}`;
  const common=`precision highp float;
  uniform mat3 view;
  uniform vec2 lens;
  uniform float time, field, cube, sharp;
  uniform sampler2D plate;
  const float PI=3.14159265;
  vec2 polar(vec3 d){return vec2(.5+atan(d.x,d.z)/(2.*PI),.5-asin(clamp(d.y,-1.,1.))/PI);}`;
  const background=`#version 300 es
  ${common}
  in vec2 v;
  out vec4 colour;
  uniform sampler2D early;
  /* The beacons in street.py. Project each globe on its own tangent plane
     so that the wide lens never turns it into an ellipse. */
  vec3 beacon(vec3 ray,vec3 centre){
    vec3 axis=normalize(centre)*view;
    if(axis.z<.28)return ray;
    vec2 q=v*lens*axis.z-axis.xy;
    vec3 tangent=vec3(q,0.)-vec3(axis.xy,1.+axis.z)*(dot(axis.xy,q)/(1.+axis.z));
    float distanceToAxis=min(length(q),length(ray-axis))*length(centre);
    /* The post under the globe stays as the lens sees it, otherwise it would bend at the top. */
    vec3 w=view*ray; float level=length(w.xz), side=abs(w.x*centre.z-w.z*centre.x)/level;
    float post=(1.-smoothstep(.078,.11,side))*smoothstep(-.13,-.17,w.y/level*length(centre.xz)-centre.y);
    return mix(axis+tangent,ray,max(post,smoothstep(.166,.49,distanceToAxis)));
  }
  void main(){
    vec3 ray=normalize(vec3(v*lens,1.));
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
    colour=vec4(c,1);
  }`;
  const blade=`#version 300 es
  ${common}
  layout(location=0) in vec4 root;
  layout(location=1) in vec4 kind;
  out vec2 uv;
  out vec3 light;
  out float along;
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
    gl_Position=vec4(r.xy/lens,0.,r.z);
    vec2 local=vec2(.5+side*sign(root.w),1.-h);
    local.x+=.012*flutter*sin(h*24.+seed*3.);
    uv=(vec2(mod(tile,6.),floor(tile/6.))+local)/vec2(6.,7.);
    float sun=smoothstep(-.36,.53,sin(pos.x*2.3+pos.y*1.4)+.57*sin(pos.y*4.1-pos.x*2.2)+.47*sin(dot(pos,vec2(7.8,4.)))+.29*sin(pos.y*16.+time*.33));
    float back=pow(max(dot(normalize(pos),vec2(-.34,.94)),0.),4.);
    light=mix(vec3(.63,.71,.64),vec3(1.21,1.19,.98),sun)*(.9+.19*seed)*(.89+.24*w);
    light+=vec3(.21,.16,.07)*back*h;
    if(tile>=12.)light=mix(light,max(light,vec3(.78,.77,.73)),smoothstep(.44,.75,h));
  }`;
  const surface=`#version 300 es
  precision highp float;
  in vec2 uv; in vec3 light; in float along;
  uniform sampler2D plants;
  uniform float sharp;
  out vec4 colour;
  void main(){
    vec4 p=texture(plants,uv);
    if(p.a<.018)discard;
    /* Preserve fine blades at distance. Opaque petal centres stay solid even in a mip. */
    float coverage=min(1.,p.a*(1.19+.23*smoothstep(.54,.8,along)));
    float opacity=smoothstep(.003,.095,along)*coverage/p.a;
    vec3 c=p.rgb*light*(.42+.69*sqrt(along));
    c+=max(c-.76*p.a,0.)*-.48;
    colour=vec4(c+p.a*vec3(.038,.039,.026),p.a)*(opacity*sharp);
  }`;
  const finish=`#version 300 es
  precision highp float;
  in vec2 v; out vec4 colour;
  uniform sampler2D frame;
  uniform vec2 pixel;
  uniform float time,field;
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
    colour=vec4(c,1);
  }`;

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
  /* The six walls of a box round the viewer, as the graphics chip orders them: right, left, up, down, front, back.
     Each one is a camera: its columns say where right, up and ahead are. The mirrors look the world up in this box.
     It has no joint behind you, where the back of the player looks, as one wide picture of all directions would. */
  const WALLS=[[0,0,1,0,1,0,-1,0,0],[0,0,-1,0,1,0,1,0,0],[1,0,0,0,0,1,0,-1,0],[1,0,0,0,0,-1,0,1,0],[1,0,0,0,1,0,0,0,1],[-1,0,0,0,1,0,0,0,-1]];
  function renderer(early){
    const g=gl, objects=[];
    function program(vs,fs){
      const p=g.createProgram();
      for(const [type,code] of [[g.VERTEX_SHADER,vs],[g.FRAGMENT_SHADER,fs]]){
        const shader=g.createShader(type);
        g.shaderSource(shader,code);g.compileShader(shader);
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
    /* 0 the panorama, 1 the plants, 2 the frame before the film look, 3 the little first picture */
    function texture(index,img){
      const t=g.createTexture();
      objects.push(()=>g.deleteTexture(t));
      g.activeTexture(g.TEXTURE0+index);g.bindTexture(g.TEXTURE_2D,t);
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,index===0||index===3?g.REPEAT:g.CLAMP_TO_EDGE);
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
    function paint(camera,lensX,lensY,wall,clear,hole,W=w,H=h){
      const common=u=>{
        g.uniformMatrix3fv(u('view'),false,transpose(camera)); g.uniform2f(u('lens'),lensX,lensY);
        g.uniform1f(u('field'),meadow?1:0);g.uniform1f(u('time'),time);g.uniform1f(u('cube'),wall?1:0);g.uniform1f(u('sharp'),clear)
      };
      const s=sky();common(s);g.uniform1i(s('plate'),full?0:3);g.uniform1i(s('early'),3);strips(hole,W,H,()=>g.drawArrays(g.TRIANGLES,0,3));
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
      const u=grass();common(u);g.uniform1i(u('plants'),1);
      g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA);
      strips(hole,W,H,()=>g.drawArraysInstanced(g.TRIANGLE_STRIP,0,14,count));
      g.disable(g.BLEND);g.bindVertexArray(null)
    }
    function draw(camera,cover){
      const size=scene.clientHeight, aspect=scene.clientWidth/size;
      const scale=Math.min(devicePixelRatio,small?2:1.5,Math.sqrt((small?1.1e6:3.3e6)/aspect)/size)*quality;
      const width=Math.round(size*aspect*scale), height=Math.round(size*scale);
      if(!width||!height)return;
      const lens=aspect<1?1.23:Math.max(.55,1.04/aspect);
      resize(width,height);
      g.bindFramebuffer(g.FRAMEBUFFER,fbo);
      const hole=cover&&{l:Math.round(cover.l*scale),r:Math.round(cover.r*scale),b:Math.round((size-cover.b)*scale),t:Math.round((size-cover.t)*scale)};
      paint(camera,aspect*lens,lens,false,sharp,hole);
      g.bindFramebuffer(g.FRAMEBUFFER,null);
      const u=film();g.uniform1i(u('frame'),2);g.uniform2f(u('pixel'),1/w,1/h);
      g.uniform1f(u('time'),time);g.uniform1f(u('field'),meadow?1:0);
      strips(hole,w,h,()=>g.drawArrays(g.TRIANGLES,0,3))
    }
    /* What the mirrors see: the six walls, handed to both mirror programs. One wall in each frame, so nothing stutters;
       a mirror keeps showing the box it has until the new one is complete. They are painted beside the picture, in a
       target of their own: changing the size of the canvas back and forth asked phones for far too much memory. The glass
       reflects only a few per cent and gets by with a smaller box, and so does the metal on older phones. */
    let wall=6, side, sideTex, block;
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
          g.viewport(0,0,n,n);paint(WALLS[wall],1,-1,true,full?1:0,null,n,n);
          g.readPixels(0,0,n,n,g.RGBA,g.UNSIGNED_BYTE,block);done=n
        }
        m.landscape(wall,n,block)
      });
      if(w)g.viewport(0,0,w,h);
      if(++wall>5){aside();if(full&&!sharpAt)sharpAt=performance.now()}   /* now the sharp view exists on both sides: fade it in behind the player and in the mirrors at once */
      return true
    }
    function aside(){if(side){g.deleteFramebuffer(side);g.deleteTexture(sideTex);side=sideTex=block=null}}
    objects.push(aside);
    function reflect(now){aside();wall=0;if(now)while(next());dirty=true}
    return {
      draw,reflect,next,
      add(i,image){texture(i,image)},
      sharpen(){full=true},
      calm(){if(first){g.deleteTexture(first);first=null}},   /* the little picture has done its work */
      free(){objects.forEach(fn=>fn())}
    }
  }

  function dispose(){
    engine?.free();engine=null;current='';sharp=sharpAt=0;cv.width=cv.height=1
  }
  /* The studio again, at once and everywhere: behind the player and in the mirrors. */
  function studio(){come(0);dispose();MIR.forEach(m=>m.view(RX(0),0,0))}
  function visible(on){
    ready=on;start=performance.now();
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
    engine?.reflect(); wake()
  }
  /* The phone's own status bar takes the colour of the page behind the scene: the upper rim of the picture, as dark as the film look makes it there. */
  function rim(img){
    const c=document.createElement('canvas'), x=c.getContext('2d',{willReadFrequently:true}); c.width=32;c.height=16; x.drawImage(img,0,0,32,16);
    const d=x.getImageData(0,1,32,3).data; let r=0,gr=0,b=0; for(let i=0;i<d.length;i+=4){r+=d[i];gr+=d[i+1];b+=d[i+2]}
    const n=d.length/4/.68; root.style.setProperty('--rim',`rgb(${[r,gr,b].map(v=>Math.round(v/n)).join(',')})`)
  }
  async function load(key,id){
    try{
      if(!gl){
        gl=cv.getContext('webgl2',{antialias:false,alpha:false,depth:false,stencil:false,preserveDrawingBuffer:false});
        if(gl)few=small||gl.getParameter(gl.MAX_TEXTURE_SIZE)<6144
      }
      if(!gl||gl.isContextLost()||!MIR.length||document.hidden)return;
      const early=await picture(key+'-p');
      near(key);   /* the large ones are on their way while the little one is shown */
      if(id!==revision||document.hidden)return;
      clearTimeout(release);dispose();come(0);
      meadow=key==='glade';current=key;
      time=pan=down=px=py=lookX=lookY=lastFrame=vx=vy=cost=ticks=0; quality=1;
      rim(early); engine=renderer(early); engine.reflect(true);
      if(gl.getError()!==gl.NO_ERROR)throw Error('Texture upload');
      visible(true);
      /* One picture after the other: unpacked, handed to the graphics chip, dropped. All at once is too much for some phones. */
      const mine=engine;
      try{for(const [i,n] of parts(key).entries()){const im=await picture(n);if(id!==revision||engine!==mine)return;mine.add(i,im);im.src=''}}
      catch(e){console.warn('Only the soft view',e);return}
      engine.sharpen(); engine.reflect(reduced.matches);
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
        const k=1-Math.exp(-dt*5.1);
        lookX+=(clamp(ax,-1,1)*.61-px-lookX)*k;
        lookY+=(clamp(ay,-1,1)*.22-py-lookY)*k;
        pan+=vx*dt;down=clamp(down+vy*dt,-1.03,.99);
        vx*=Math.exp(-dt*6);vy*=Math.exp(-dt*6)
      }
      if(delta>0&&clock-start>650&&(!sharpAt||clock-sharpAt>1500)){   /* loading does not count as slow */
        cost+=Math.min(delta,100);ticks++;
        if(ticks>=45){
          const ms=cost/ticks;
          if(ms>(small?36:21))quality=Math.max(.64,quality-.12);
          else if(ms<(small?24:17.1))quality=Math.min(1,quality+.06);
          ticks=cost=0
        }
      }
    }
    const portrait=innerWidth<innerHeight,angle=pan+lookX+(portrait?(meadow?-.075:-.12):0), elevation=clamp((portrait?(meadow?.2:.12):meadow?.155:.035)+down+lookY,-1.27,1.27);
    const camera=mm(RY(angle),RX(elevation));
    if(ready&&(live||dirty)){
      dirty=false;
      /* at rest the whole picture is needed: the player may still move over it */
      try{if(engine.next()){dirty=true;later()} engine.draw(camera,live&&read<.01?covered(yaw,pitch):null)}catch(e){fail(e);return}
    }
    /* Reflected rays are expressed in the rotating studio. Undo that turn first. */
    const dir=transpose(mm(camera,mm([1,0,0,0,-1,0,0,0,-1],mm(RX(pitch*RAD),RY(yaw*RAD)))));
    MIR.forEach(m=>m.view(dir,blend,meadow?.0094*Math.sin(time*2.1):0,sharpAt?sharp:1));
    if(live)try{rustle(clock,angle)}catch(_){silence(true)}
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
  return {choose,near,frame,grab,restore,reading,get active(){return ready},get sharp(){return sharp},get ease(){return ready&&quality<.7?.85:1}}
})();
