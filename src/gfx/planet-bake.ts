import * as THREE from 'three';
import { NOISE } from './noise.ts';
type RepoId = string;

/**
 * Each world is baked once on the GPU into cubemaps.
 *   relief: height, mask, mask2, emissive  (half float, thrown away after the bake)
 *   ground: albedo rgb, gloss (1 = open water or polished metal)
 *   shape:  surface normal in the planet's own frame, emissive
 *   sky:    cloud cover, cloud relief slope toward local east and north, cirrus
 * A recipe is two functions: relief(p) and paint(...). p is a unit vector; +y is the pole.
 */
interface Recipe { seed: number; relief: string; paint: string; clouds?: string; bump: number }

const CRATER = /* glsl */ `
// One size class of craters. Returns height; ejecta brightness in e.
float craters(vec3 p,float f,float density,inout float e){
  vec3 q=p*f, i=floor(q), fr=q-i; float h=0.0;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){
    vec3 o=vec3(x,y,z), r=hash33(i+o+91.0); if(r.z>density) continue;
    vec3 c=o+hash33(i+o)*.8+.1-fr; float R=mix(.12,.46,r.x*r.x*r.x+.08); float d=length(c)/R;
    if(d>2.6) continue; float age=r.y;
    float bowl=d<1.0? (d*d-1.0)*.55 : 0.0; bowl=max(bowl,-.34);
    float rim=exp(-pow((d-1.0)*4.2,2.0))*.34; float ej=d>1.0?exp(-(d-1.0)*2.2)*.14:.14;
    float peak=R>.3?exp(-d*d*42.0)*.22:0.0;
    h+=(bowl+rim+ej+peak)*R*(1.0-age*.65);
    if(age<.12){ float a=atan(c.y,c.x+c.z*.7); float ray=pow(sat(.5+.5*sin(a*9.0+r.x*40.0)*sin(a*5.0)),2.0); e+=(1.0-age/.12)*exp(-d*1.1)*(.35+ray)*smoothstep(.2,1.,d+.5); }
  } return h;
}`;

export const RECIPES: Record<RepoId, Recipe> = {
  // The engine everything runs on: a young world whose crust splits along branching rifts.
  smolvm: { seed: 3, bump: 1.5, relief: /* glsl */ `
    vec3 w=p+warp3(p,1.4,5)*.42; float cont=fbm(w*1.15,7,.52);
    float mt=ridged(w*2.6,9,.52); float fine=fbm(p*19.0,6,.55);
    vec3 q=p+warp3(p,2.1,6)*.22+warp3(p,9.0,4)*.03;
    vec3 a=cell(q*2.1), b=cell(q*5.2+3.7), c=cell(q*13.0+9.1), d=cell(q*31.0+1.3);
    float ea=a.y-a.x, eb=b.y-b.x, ec=c.y-c.x, ed=d.y-d.x;
    float act=smoothstep(-.20,.22,fbm(p*1.3+44.0,4,.5)+.10);
    float na=exp(-ea*8.0), nb=exp(-eb*7.0)*na, nc=exp(-ec*6.0)*nb;
    float la=smoothstep(.030,.004,ea), lb=smoothstep(.045,.006,eb)*smoothstep(.22,.62,na), lc=smoothstep(.06,.01,ec)*smoothstep(.16,.42,nb), ld=smoothstep(.09,.02,ed)*smoothstep(.10,.30,nc);
    float br=.55+.45*fbm(p*38.0,3,.5);
    float emis=act*(la*1.0+lb*.62+lc*.36+ld*.16)*br;
    float h=cont*.55+mt*.42*smoothstep(-.25,.3,cont)+fine*.05; float e=0.0;
    h+=craters(p,7.0,.25,e)*.35; h-=la*.10*act+lb*.05*act; h+=na*act*.09;
    return vec4(h,na*act,mt,emis);`,
    paint: /* glsl */ `
    float n1=fbm(p*6.0+5.0,6,.55), n2=fbm(p*40.0,4,.5);
    vec3 basalt=mix(vec3(.030,.028,.030),vec3(.085,.076,.072),sat(n1*.8+.5+n2*.25));
    vec3 rust=mix(vec3(.17,.082,.046),vec3(.26,.150,.092),sat(n2+.5));
    vec3 high=mix(vec3(.17,.155,.145),vec3(.33,.31,.29),sat(n1+.5));
    float lo=smoothstep(.05,-.30,h+n1*.12); vec3 c=mix(basalt*1.5,rust,smoothstep(-.02,.30,fbm(p*2.2+8.0,6,.5)+n2*.08)*.8);
    c=mix(c,high,smoothstep(.16,.46,h+n1*.1)); c=mix(c,basalt,lo*.8); c=mix(c,vec3(.018,.016,.016),sat(m.y*1.1)*.85);
    c*=.80+.35*slope+.12*n2; albedo=c; gloss=lo*.10;`,
    clouds: /* glsl */ `
    vec3 w=p+warp3(p,1.8,3)*.16+warp3(p,8.0,4)*.03; float a=fbm(vec3(w.x,w.y*2.4,w.z)*2.4,9,.57); float c=smoothstep(.16,.66,a); return vec2(c*.42,smoothstep(.05,.8,fbm(w*vec3(3.,10.,3.),6,.58))*.12);` },

  // The hosted service: nothing but weather. A giant whose bands are advected through jets and storms.
  giant: { seed: 11, bump: 0.0, relief: /* glsl */ `
    vec3 q=p; float lat=asin(clamp(p.y,-1.,1.)); float shear=0.0;
    for(int i=0;i<46;i++){
      float y=asin(clamp(q.y,-1.,1.)); float jet=sin(y*17.0+.6)*.62+sin(y*31.0+2.1)*.33+sin(y*7.3)*.25; float edge=abs(cos(y*17.0+.6));
      vec3 v=vec3(0); v+=cross(vec3(0,1,0),q)*jet*.55;
      float pol=smoothstep(.75,1.15,abs(y));
      v+=curl(q*vec3(5.2,8.0,5.2)+4.0,2)*(.050+.075*edge)*(1.0-pol*.5);
      v+=curl(q*vec3(15.0,21.0,15.0),2)*(.012+.022*edge);
      v+=curl(q*6.0+20.0,3)*pol*.10;
      for(int k=0;k<9;k++){ vec3 r=hash33(vec3(k,7.,3.)); float la=(r.x-.5)*1.7; if(k==0){la=-.36;r.y=.60;r.z=1.;} float lo=r.y*6.2832; vec3 c=vec3(cos(la)*cos(lo),sin(la),cos(la)*sin(lo)); float R=k==0?.20:mix(.03,.075,r.z); vec3 dd=q-c; dd.y*=1.55; float d=length(dd)/R; v+=cross(c,q)*exp(-d*d*1.1)*(k==0?2.6:4.2)*(la>0.?1.:-1.)*.6; }
      q=normalize(q-v*.022); shear+=length(v)*.02;
    }
    float y=asin(clamp(q.y,-1.,1.)); float band=.5+.5*sin(y*17.0+.6+1.2*sin(y*5.0)+fbm(vec3(0,y*9.0,0),3,.5)*2.0);
    float fil=fbm(vec3(q.x*5.0,q.y*46.0,q.z*5.0),7,.62); float det=fbm(q*vec3(22.0,44.0,22.0),6,.6);
    return vec4(band,fil,det,y);`,
    paint: /* glsl */ `
    float band=m.x, fil=m.y, det=m.z, y=m.w; float t=sat(band*.86+fil*.34+det*.13+.02);
    vec3 zone=vec3(.80,.72,.60), cream=vec3(.66,.52,.385), umber=vec3(.40,.245,.150), deep=vec3(.215,.125,.082), slate=vec3(.30,.335,.365);
    vec3 c=mix(deep,umber,smoothstep(.0,.30,t)); c=mix(c,cream,smoothstep(.24,.60,t)); c=mix(c,zone,smoothstep(.58,.98,t));
    c=mix(c,slate*(.75+.55*t),smoothstep(.40,.95,abs(y)+fil*.12)*.88);
    c=mix(c,slate*.85,smoothstep(.30,.75,fbm(vec3(y*7.0,3.,1.),3,.5)*1.4+fil*.6-.05)*.40);
    vec3 s0=vec3(cos(-.36)*cos(3.77),sin(-.36),cos(-.36)*sin(3.77)); vec3 dd=p-s0; dd.y*=1.55; float d=length(dd)/.20; c=mix(c,mix(vec3(.44,.185,.095),vec3(.62,.36,.22),sat(fil+.5)),exp(-d*d*1.5)*.85); 
    c*=.86+.24*det+.10*fil; albedo=c; gloss=0.0;` },

  // The public face: the inhabited world, lights on at night.
  living: { seed: 23, bump: 1.0, relief: /* glsl */ `
    vec3 w=p+warp3(p,1.1,6)*.50; float cont=fbm(w*1.25,9,.54)+.10*fbm(p*7.0,5,.5)-.04;
    float mt=ridged(p*3.4+warp3(p,3.0,4)*.35,9,.53); float belt=smoothstep(.05,.55,fbm(p*1.7+60.0,3,.5)+.28);
    float land=smoothstep(-.004,.012,cont); float h=cont>0.0?cont*.45+mt*belt*.55*smoothstep(.0,.22,cont):cont*.35;
    float pop=smoothstep(.10,.60,fbm(p*4.6+12.0,4,.55)+.18)*land*(1.0-smoothstep(.12,.3,h))*(1.0-smoothstep(.80,1.05,abs(p.y)*1.3));
    float coast=exp(-abs(cont-.012)*42.0)*land; vec3 cq=p+warp3(p,20.0,3)*.006; vec3 g=cell(cq*58.0), g2=cell(cq*150.0), g3=cell(cq*17.0);
    float roads=smoothstep(.055,.0,g.y-g.x)*.20+smoothstep(.022,.0,g3.y-g3.x)*.35; float towns=exp(-g.x*g.x*(16.0+80.0*g.z))*(.25+2.4*pow(g.z,5.0))+exp(-g2.x*g2.x*20.0)*.30*pow(g2.z,3.0);
    float grain=.35+.9*pow(sat(gn(p*420.0)*.5+.5),2.0);
    float lights=(pop*.75+coast*.55*smoothstep(-.1,.4,pop+.1))*(towns*(1.2+coast*2.0)+roads)*grain;
    return vec4(h,land,mt*belt,lights);`,
    paint: /* glsl */ `
    float lat=abs(p.y); float n1=fbm(p*5.0+2.0,7,.56), n2=fbm(p*34.0,5,.55); float dry=smoothstep(.02,.34,.42-abs(lat-.42)*1.9+n1*.5);
    float wet=smoothstep(-.18,.42,fbm(p*2.6+90.0,6,.55)+.25-dry*.55);
    vec3 forest=mix(vec3(.030,.052,.022),vec3(.060,.078,.032),sat(n2+.5)), steppe=mix(vec3(.17,.145,.080),vec3(.125,.120,.060),sat(n2+.5)), sand=mix(vec3(.42,.315,.195),vec3(.33,.215,.125),sat(n1+.5+n2*.3));
    vec3 c=mix(steppe,forest,wet); c=mix(c,sand,dry*(1.0-wet*.75)); c=mix(c,vec3(.17,.145,.125),smoothstep(.10,.30,h+n2*.03)*.8);
    float ice=smoothstep(.79,.86,lat+n1*.10+n2*.02+max(h,0.0)*.25); float snow=max(ice,smoothstep(.26,.38,h+lat*.12+n2*.04)); c=mix(c,vec3(.78,.81,.84),snow);
    float depth=sat(-h*9.0); vec3 sea=mix(vec3(.016,.070,.082),vec3(.0045,.0145,.034),smoothstep(.0,.55,depth)); float seaice=smoothstep(.865,.90,lat+n1*.07+n2*.03);
    sea=mix(sea,vec3(.70,.75,.80),seaice); albedo=mix(sea,c,m.y); gloss=(1.0-m.y)*(1.0-seaice);`,
    clouds: /* glsl */ `
    vec3 q=p; for(int k=0;k<15;k++){ vec3 r=hash33(vec3(k,2.,9.)); float la=(r.x>.5?1.:-1.)*mix(.35,1.0,r.z); float lo=r.y*6.2832; vec3 c=vec3(cos(la)*cos(lo),sin(la),cos(la)*sin(lo)); float R=mix(.13,.34,fract(r.x*7.0)); float d=length(q-c)/R; q=rotAxis(c,(la>0.?-1.:1.)*3.4*exp(-d*1.9)*smoothstep(0.,.10,d))*q; }
    vec3 w=q+warp3(q,1.9,3)*.16+warp3(q,7.0,4)*.035; float lat=abs(p.y);
    float zone=.16*cos(p.y*11.0)-.02+.16*smoothstep(.45,.8,lat)+.14*exp(-p.y*p.y*90.0);
    float a=fbm(w*vec3(1.9,3.0,1.9),10,.585)+zone; float cu=fbm(q*46.0,4,.6); float puff=smoothstep(-.12,.5,a+.05)*smoothstep(-.15,.55,cu)*.45;
    float c=smoothstep(.09,.50,a+cu*.10); float ci=smoothstep(.05,.7,fbm(q*vec3(3.,10.,3.)+warp3(q,3.0,3)*.5,7,.55)+zone)*.26; return vec2(max(c,puff),ci);` },

  // The CLI and SDKs: a small dry world, and one ring per language it speaks.
  smol: { seed: 41, bump: 1.25, relief: /* glsl */ `
    vec3 w=p+warp3(p,1.7,5)*.33; float b=fbm(w*1.6,8,.52); float mesa=b+.0; float t=fbm(p*3.2+6.0,6,.5); float st=floor(b*9.0+t*1.4)/9.0; float fr=fract(b*9.0+t*1.4);
    mesa=mix(b,st+smoothstep(.72,1.0,fr)/9.0,.55); vec3 cq=p+warp3(p,2.6,6)*.20; vec3 g=cell(cq*1.7+2.0); vec3 g2=cell(cq*6.3+5.0); float cany=smoothstep(.055,.0,g.y-g.x)*smoothstep(-.1,.25,t+.1); float trib=smoothstep(.05,.0,g2.y-g2.x)*exp(-(g.y-g.x)*7.0)*smoothstep(-.1,.25,t+.1);
    float dune=sin(dot(p+warp3(p,7.0,4)*.05,vec3(70.,150.,40.))+t*9.0)*.5+.5; float dm=smoothstep(.0,-.30,b);
    float e=0.0; float cr=craters(p,4.0,.30,e)*.5+craters(p,11.0,.28,e)*.4+craters(p,29.0,.25,e)*.3;
    return vec4(mesa*.75+cr*.8-cany*.16-trib*.05+dune*dm*.012,cany+trib*.6,b,dm);`,
    paint: /* glsl */ `
    float n1=fbm(p*4.0+3.0,7,.56), n2=fbm(p*30.0,5,.55); vec3 c=mix(vec3(.36,.175,.082),vec3(.52,.315,.170),sat(n1*.9+.5)); c=mix(c,vec3(.255,.105,.052),smoothstep(.0,.5,fbm(p*1.9+20.0,6,.55)+n2*.10));
    float strat=.5+.5*sin(h*95.0+n2*2.0); c*=mix(1.0,.72+.45*strat,.42*sat(slope*2.4)); c=mix(c,vec3(.60,.43,.26),smoothstep(.05,-.34,m.z)*.65); c=mix(c,vec3(.12,.055,.036),sat(m.y)*.55);
    float cap=smoothstep(.90,.945,abs(p.y)+n1*.05+n2*.015); c=mix(c,vec3(.74,.71,.67),cap); c*=.86+.26*n2+.12*n1; emis=0.0; albedo=c; gloss=0.0;`,
    clouds: /* glsl */ `
    vec3 w=p+curl(p*2.0,3)*.12; float a=fbm(w*vec3(2.0,5.0,2.0),8,.6); return vec2(smoothstep(.22,.85,a)*.30,smoothstep(.0,.8,fbm(w*vec3(3.,15.,3.),6,.62))*.13);` },

  // The record: ice that keeps every year as a line.
  docs: { seed: 57, bump: .85, relief: /* glsl */ `
    vec3 q=p+warp3(p,1.5,5)*.10; float lines=0.0,wide=0.0; for(int i=0;i<22;i++){ vec3 r=hash33(vec3(i,5.,1.)); vec3 ax=normalize(r*2.0-1.0); float off=(hash13(vec3(i,9.,2.))-.5)*1.1; float d=abs(dot(q,ax)-off+fbm(p*5.0+float(i)*3.0,4,.5)*.018); float wd=mix(.0022,.0085,r.x*r.x); float l=exp(-pow(d/wd,2.0)); float dbl=exp(-pow((d-wd*2.6)/(wd*.8),2.0)); float gate=smoothstep(-.25,.2,fbm(p*2.0+float(i)*7.0,3,.5)); lines+=(l*.7+dbl)*gate; wide+=exp(-pow(d/(wd*6.0),2.0))*gate; }
    float ch=smoothstep(.12,.42,fbm(p*2.8+30.0,6,.55)); vec3 c=cell(p*18.0+warp3(p,8.0,3)*.7); float rubble=(c.y-c.x)*.5*ch; float e=0.0; float cr=craters(p,9.0,.10,e)*.25; float roll=fbm(p*3.0,9,.5);
    return vec4(roll*.16+lines*.030+rubble*.10+cr,sat(lines),wide,ch);`,
    paint: /* glsl */ `
    float n1=fbm(p*3.0+1.0,7,.58), n2=fbm(p*26.0,5,.55); vec3 c=mix(vec3(.62,.70,.76),vec3(.82,.84,.84),sat(n1+.55)); c=mix(c,vec3(.36,.52,.62),smoothstep(.0,.55,fbm(p*5.0+70.0,6,.55))*.55);
    c=mix(c,vec3(.42,.285,.205),sat(m.y*.55+m.z*.16)); c=mix(c,vec3(.50,.42,.37),m.w*.42*sat(n2+.6)); c*=.90+.16*n2; emis=0.0; albedo=c; gloss=.10;` },

  // The library underneath smolvm: a plain, hard, much-hit moon.
  libkrun: { seed: 71, bump: 1.7, relief: /* glsl */ `
    float e=0.0; float h=fbm(p*1.4,7,.52)*.30; float mare=smoothstep(.04,.30,fbm(p*1.2+40.0,5,.5)); h-=mare*.07; float k=1.0-mare*.75;
    h+=craters(p,1.8,.45,e)*.62*k; h+=craters(p,4.3,.50,e)*.55*k; h+=craters(p,10.0,.55,e)*.5*mix(k,1.,.3); h+=craters(p,24.0,.55,e)*.42; h+=craters(p,57.0,.55,e)*.34; h+=fbm(p*60.0,4,.5)*.006; return vec4(h,mare,sat(e),0.0);`,
    paint: /* glsl */ `
    float n1=fbm(p*5.0,7,.56), n2=fbm(p*40.0,4,.5); vec3 c=mix(vec3(.150,.143,.135),vec3(.225,.213,.198),sat(n1+.5)); c=mix(c,vec3(.058,.056,.058),m.y*.85); c=mix(c,vec3(.38,.37,.355),sat(m.z)*.75); c*=.9+.2*n2; emis=0.0; albedo=c; gloss=0.0;` },

  // The guest kernel: a bare iron core.
  libkrunfw: { seed: 83, bump: 1.4, relief: /* glsl */ `
    float e=0.0; vec3 w=p+warp3(p,2.0,5)*.2; float h=ridged(w*1.8,8,.5)*.20; h+=craters(p,2.6,.5,e)*.60; h+=craters(p,7.0,.5,e)*.5; h+=craters(p,19.0,.5,e)*.4; h+=craters(p,49.0,.5,e)*.3; float sheet=smoothstep(.02,.22,fbm(w*2.4+15.0,6,.5)); return vec4(h,sheet,sat(e),0.0);`,
    paint: /* glsl */ `
    float n1=fbm(p*4.0,7,.56), n2=fbm(p*45.0,4,.5); vec3 metal=mix(vec3(.30,.275,.25),vec3(.44,.41,.375),sat(n1+.5)); vec3 dust=mix(vec3(.115,.078,.056),vec3(.19,.115,.072),sat(n1+.5)); c0=mix(dust,metal,m.y); c0=mix(c0,vec3(.40,.37,.33),sat(m.z)*.5); c0*=.88+.24*n2; emis=0.0; albedo=c0; gloss=m.y*.42;` },

  // The proving range: a throwaway rock with a target painted on it.
  range: { seed: 131, bump: 1.5, relief: /* glsl */ `
    float e=0.0; float h=fbm(p*1.1,7,.52)*.42; h+=craters(p,2.2,.4,e)*.5; h+=craters(p,6.0,.5,e)*.5; h+=craters(p,17.0,.5,e)*.4; h+=craters(p,41.0,.5,e)*.3; float a=acos(clamp(dot(p,normalize(vec3(.75,.35,.55))),-1.,1.)); float ring=step(a,.50)*step(.5,fract(a*8.0)); return vec4(h,ring,sat(e),0.0);`,
    paint: /* glsl */ `
    float n1=fbm(p*5.0,7,.56), n2=fbm(p*40.0,4,.5); vec3 c=mix(vec3(.20,.155,.11),vec3(.30,.24,.175),sat(n1+.5)); c=mix(c,vec3(.72,.70,.66),m.y*.8*smoothstep(-.35,.1,n2)); c*=.9+.2*n2; emis=0.0; albedo=c; gloss=0.0;` },

  // Storage: a world that is all volume, one ocean with weather over it.
  ocean: { seed: 97, bump: .5, relief: /* glsl */ `
    vec3 w=p+warp3(p,1.3,5)*.35; float d=fbm(w*1.6,8,.5); float shelf=smoothstep(.30,.52,d+fbm(p*9.0,5,.5)*.12); float isl=smoothstep(.53,.60,d+fbm(p*14.0,6,.55)*.14); return vec4(isl*.12+d*.02,shelf,isl,0.0);`,
    paint: /* glsl */ `
    float n1=fbm(p*3.0+5.0,7,.56), n2=fbm(p*30.0,5,.55); vec3 deep=mix(vec3(.0035,.0145,.030),vec3(.0055,.026,.044),sat(n1+.5)); vec3 c=mix(deep,vec3(.020,.105,.112),m.y*.75); vec3 land=mix(vec3(.10,.095,.075),vec3(.055,.070,.040),sat(n2+.5)); float ice=smoothstep(.80,.85,abs(p.y)+n1*.10+n2*.03); c=mix(c,land,m.z); float cr=smoothstep(.02,.0,abs(cell(p*24.0+warp3(p,9.,3)).y-cell(p*24.0+warp3(p,9.,3)).x)); c=mix(c,vec3(.70,.76,.80)*(1.0-cr*.35),ice); emis=0.0; albedo=c; gloss=(1.0-m.z)*(1.0-ice);`,
    clouds: /* glsl */ `
    vec3 q=p; float eye=1.0; for(int k=0;k<11;k++){ vec3 r=hash33(vec3(k,4.,17.)); float la=(r.x>.5?1.:-1.)*mix(.18,.85,r.z); float lo=r.y*6.2832; if(k==0){la=.34;lo=1.15;} if(k==1){la=-.42;lo=2.5;} vec3 c=vec3(cos(la)*cos(lo),sin(la),cos(la)*sin(lo)); float R=k<2?.44:mix(.14,.30,fract(r.x*5.0)); float d=length(q-c)/R; q=rotAxis(c,(la>0.?-1.:1.)*(k<2?6.4:3.8)*exp(-d*2.3))*q; if(k<2) eye*=smoothstep(.018,.045,length(p-c)); }
    vec3 w=q+warp3(q,3.0,6)*.20; float bias=.05; float st=0.0; for(int k=0;k<2;k++){ float la=k==0?.34:-.42, lo=k==0?1.15:2.5; vec3 c=vec3(cos(la)*cos(lo),sin(la),cos(la)*sin(lo)); st+=exp(-pow(length(p-c)/.21,2.0)); }
    float a=fbm(w*vec3(2.0,3.4,2.0),10,.58)+bias+st*.34; float cu=fbm(q*50.0,4,.6); float c=smoothstep(.08,.50,a+cu*.09)*eye; float puff=smoothstep(-.1,.4,a)*smoothstep(-.1,.6,cu)*.35*eye; float ci=smoothstep(.0,.7,fbm(q*vec3(4.,12.,4.),7,.62)+st*.3)*.32; return vec2(max(c,puff),ci);` },
};

const FACE = /* glsl */ `
uniform int uFace; uniform float uSize; uniform float uSeed;
vec3 faceDir(vec2 fc){ vec2 u=fc/uSize*2.0-1.0; vec3 d; if(uFace==0)d=vec3(1,-u.y,-u.x); else if(uFace==1)d=vec3(-1,-u.y,u.x); else if(uFace==2)d=vec3(u.x,1,u.y); else if(uFace==3)d=vec3(u.x,-1,-u.y); else if(uFace==4)d=vec3(u.x,-u.y,1); else d=vec3(-u.x,-u.y,-1); return normalize(d); }
void basis(vec3 n,out vec3 e,out vec3 t){ e=normalize(cross(abs(n.y)<.999?vec3(0,1,0):vec3(1,0,0),n)); t=cross(n,e); }
`;
const VERT = `void main(){ gl_Position=vec4(position.xy,0.0,1.0); }`;

export interface PlanetMaps { ground: THREE.WebGLCubeRenderTarget; shape: THREE.WebGLCubeRenderTarget; sky: THREE.WebGLCubeRenderTarget | null; height: THREE.WebGLCubeRenderTarget; size: number; dispose(): void }

const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

function cube(size: number, half: boolean, mips: boolean) {
  return new THREE.WebGLCubeRenderTarget(size, { type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, format: THREE.RGBAFormat, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, anisotropy: 8 });
}
/** Bakes in small steps (one face of one pass at a time) so a flight can go on while it runs. */
export function* bakePlanet(renderer: THREE.WebGLRenderer, id: keyof typeof RECIPES, size: number): Generator<number, PlanetMaps> {
  const r = RECIPES[id];
  const u = { uFace: { value: 0 }, uSize: { value: size }, uSeed: { value: r.seed }, tR: { value: null as THREE.Texture | null }, uBump: { value: r.bump } };
  const mk = (fs: string) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: `precision highp float; precision highp int; precision highp samplerCube;\n${NOISE}${CRATER}${FACE}${fs}`, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
  const seed = `p+${r.seed.toFixed(1)}*0.0`;
  const height = cube(192, true, false); const relief = cube(size, true, false), ground = cube(size, false, true), shape = cube(size, false, true);
  const sky0 = r.clouds ? cube(size, true, false) : null, sky = r.clouds ? cube(size, false, true) : null;
  const mats: [THREE.ShaderMaterial, THREE.WebGLCubeRenderTarget][] = [
    [mk(`vec4 relief(vec3 p){${r.relief}} void main(){ vec3 p=faceDir(gl_FragCoord.xy); gl_FragColor=relief(${seed}); }`), relief],
    [mk(`uniform samplerCube tR; uniform float uBump;
      void main(){ vec3 p=faceDir(gl_FragCoord.xy); vec4 m=textureCube(tR,p); float h=m.x; vec3 e,t; basis(p,e,t); float s=1.6/uSize; vec2 g=vec2(textureCube(tR,p+e*s).x-textureCube(tR,p-e*s).x,textureCube(tR,p+t*s).x-textureCube(tR,p-t*s).x)/(2.0*s)*.022*uBump; float slope=sat(length(g)*1.6);
      vec3 albedo=vec3(0),c0=vec3(0); float gloss=0.0,emis=0.0; {${r.paint}} gl_FragColor=vec4(sqrt(sat(albedo)),sat(gloss)); }`), ground],
    [mk(`uniform samplerCube tR; uniform float uBump;
      void main(){ vec3 p=faceDir(gl_FragCoord.xy); vec4 m=textureCube(tR,p); vec3 e,t; basis(p,e,t); float s=1.6/uSize; vec2 g=vec2(textureCube(tR,p+e*s).x-textureCube(tR,p-e*s).x,textureCube(tR,p+t*s).x-textureCube(tR,p-t*s).x)/(2.0*s)*.022*uBump; vec3 n=normalize(p-e*g.x-t*g.y); gl_FragColor=vec4(n*.5+.5,${id === 'smolvm' || id === 'living' ? 'sat(m.w*.5)' : '0.0'}); }`), shape],
    [mk(`uniform samplerCube tR; void main(){ vec3 p=faceDir(gl_FragCoord.xy); vec3 e,t; basis(p,e,t); float s=1.0/uSize; float h=0.0; for(int i=0;i<4;i++){ vec2 k=vec2(i%2==0?-.5:.5,i<2?-.5:.5)*s; h+=textureCube(tR,normalize(p+e*k.x+t*k.y)).x*.25; } gl_FragColor=vec4(h,0,0,1); }`), height],
  ];
  if (r.clouds && sky0 && sky) {
    mats.push([mk(`vec2 clouds(vec3 p){${r.clouds}} void main(){ vec3 p=faceDir(gl_FragCoord.xy); gl_FragColor=vec4(clouds(p),0,1); }`), sky0]);
    mats.push([mk(`uniform samplerCube tR; void main(){ vec3 p=faceDir(gl_FragCoord.xy); vec3 e,t; basis(p,e,t); float s=2.2/uSize; vec4 c=textureCube(tR,p); vec2 g=vec2(textureCube(tR,p+e*s).x-textureCube(tR,p-e*s).x,textureCube(tR,p+t*s).x-textureCube(tR,p-t*s).x)/(2.0*s)*.020; gl_FragColor=vec4(sat(c.x),clamp(g*.5+.5,0.0,1.0),sat(c.y)); }`), sky]);
  }
  const scene = new THREE.Scene(); const mesh = new THREE.Mesh(tri); mesh.frustumCulled = false; scene.add(mesh);
  let k = 0; const total = mats.length * 6;
  for (const [mat, rt] of mats) {
    const last = rt === sky;
    u.tR.value = last ? sky0!.texture : relief.texture; mesh.material = mat;
    for (let f = 0; f < 6; f++) {
      // Mipmaps are made when the target is unbound, so only ask for them on the last face.
      const want = rt.texture.generateMipmaps; rt.texture.generateMipmaps = want && f === 5;
      // A large face is painted in tiles, so no single frame waits for all of it.
      const n = Math.ceil(rt.width / 205), side = Math.ceil(rt.width / n); if (rt.width <= 512) { u.uFace.value = f; u.uSize.value = rt.width; const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt, f); renderer.render(scene, cam); renderer.setRenderTarget(prev); }
      else { rt.scissorTest = true; for (let q = 0; q < n * n; q++) { u.tR.value = last ? sky0!.texture : relief.texture; u.uFace.value = f; u.uSize.value = rt.width; rt.scissor.set(q % n * side, Math.floor(q / n) * side, side, side); rt.texture.generateMipmaps = want && f === 5 && q === n * n - 1; const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt, f); renderer.render(scene, cam); renderer.setRenderTarget(prev); if (q < n * n - 1) yield k / total; } rt.scissorTest = false; }
      rt.texture.generateMipmaps = want; yield ++k / total;
    }
    mat.dispose();
  }
  relief.dispose(); sky0?.dispose();
  return { ground, shape, sky, height, size, dispose() { height.dispose(); ground.dispose(); shape.dispose(); sky?.dispose(); } };
}
export function bakeNow<T>(g: Generator<number, T>): T { for (;;) { const s = g.next(); if (s.done) return s.value; } }
