var zt={radiusMetres:1e4,surroundingsMetres:24e3};var Yn=zt.radiusMetres,yn=[-103.3429,20.6768],Jn=111320*Math.cos(yn[1]*Math.PI/180);var Ct=-43*Math.PI/180,ge=Math.cos(Ct),ve=Math.sin(Ct),Be=.65,be=.79,q=([e,t],o=0)=>[e*ge+t*ve,(e*ve-t*ge)*Be-o*be],ce=(e,t)=>[ge*e+ve*t/Be,ve*e-ge*t/Be];function Rt(e,t,o){let a=!1;for(let i=0,r=o.length-1;i<o.length;r=i++){let n=o[i],s=o[r];n[1]>t!=s[1]>t&&e<(s[0]-n[0])*(t-n[1])/(s[1]-n[1])+n[0]&&(a=!a)}return a}var wn=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City",year:"numeric",month:"numeric",day:"numeric",hour:"numeric",minute:"numeric",hourCycle:"h23"});function At(e){let{year:t,month:o,day:a,hour:i,minute:r}=Object.fromEntries(wn.formatToParts(e).filter(n=>n.type!=="literal").map(n=>[n.type,Number(n.value)]));return{year:t,month:o,day:a,weekday:new Date(Date.UTC(t,o-1,a)).getUTCDay(),minutes:i*60+r}}var je={tianguis:["Ciudad tianguis","Puestos, toldos y papel picado toman las calles."],jacarandas:["Las jacarandas","Una primavera morada todo el a\xF1o."],torres:["Ciudad vertical","Rascacielos entre portales de cantera."],jardin:["Guadalajara jard\xEDn","Huertos en las azoteas y bosques de bolsillo."],tranvia:["\xDAltimo tranv\xEDa","Los tranv\xEDas nunca dejaron de circular."],rio:["R\xEDo San Juan de Dios","Pasea en lancha bajo los puentes de la Calzada."],futuro:["Guadalajara 2077","Monorriel elevado, cristal y luces de ne\xF3n."],origen:["Guadalajara 1542","Una fundaci\xF3n imaginaria sobre la traza actual."],ruinas:["Despu\xE9s del fin","Las ra\xEDces empiezan a abrir las azoteas."],infinita:["Guadalajara infinita","Manzanas nuevas hasta donde quieras caminar."],luna:["La ciudad de las campanas","La cuarta campanada abri\xF3 una ciudad de luz."]},ae=(e,t=0,o=1)=>Math.max(t,Math.min(o,e)),U=(e,t)=>Math.hypot(e[0]-t[0],e[1]-t[1]),qe=(e,t,o)=>e.map((a,i)=>a+(t[i]-a)*o),Pe=[-301,170],Mn=[-334,189],de=q([-420,1340]),ze=e=>196+.51*e+3*Math.sin(e/85),Pt=q([ze(-130),-130]),_e=e=>e<375||e>=1140,Tt=e=>[Math.floor(e/60)%24,Math.floor(e%60)].map(t=>String(t).padStart(2,"0")).join(":"),ee={centro:["Centro Hist\xF3rico",Pe,"Portales y patios de cantera",19,0],americana:["Americana",[-1547,1616],"Casonas, jardines y caf\xE9s",13,1],providencia:["Providencia",q([-3652,2861]),"Departamentos con terrazas",32,2],andares:["Andares",q([-7169,3765]),"Cristal y plazas comerciales",75,3],santa:["Santa Tere",[-2520,762],"Mercados, talleres y color",10,0],periferia:["El Sauz",[122,5202],"Ladrillo y casas que crecen por etapas",12,1],tlaquepaque:["Tlaquepaque",[5163,540],"Talleres de barro y teja",9,0]};function Ge(e){let t=1050,o="periferia";for(let[a,[,i]]of Object.entries(ee)){let r=U(e,i);r<t&&(o=a,t=r)}return o}function te(e,t,o){let a=(e^Math.imul(374761393,t)^Math.imul(668265263,o))>>>0;return a=Math.imul(a^a>>>13,1274126177),(a^a>>>16)>>>0}function J(e){let t=e;return()=>te(t+=2654435769,t>>>8,t>>>16)/4294967296}function Et(e){let t=(u,l,f,m)=>{let p=e.get(u),R=Number(p);return p?.trim()&&Number.isFinite(R)&&R>=f&&R<=m?Math.floor(R):l},o=e.get("universo"),a=Object.hasOwn(je,o)?o:"tianguis",i=t("reloj",["futuro","luna"].includes(a)?1250:970,0,1439),r=e.get("cam")?.split(",").map(u=>u.trim()?Number(u):NaN),n=a==="infinita"?1e8:9900,s=r?.length===3&&r.every(Number.isFinite)&&Math.hypot(...ce(r[0],r[1]))<=n&&r[2]>=1&&r[2]<=10?r:null;return{id:a,seed:t("semilla",1542,0,999999),progress:t("avance",100,0,100),minutes:i,rain:e.get("lluvia")==="1",camera:s}}function It(e,t){return"#"+new URLSearchParams({universo:e.id,semilla:e.seed,avance:Math.floor(e.progress),reloj:Math.floor(e.minutes),lluvia:+e.rain,cam:[t.x,t.y,t.z].map(o=>o.toFixed(3)).join(",")})}function Lt(e,t){let{seed:o,id:a}=t,i=J(te(o,e.id,31)),r=e.district,[,,,n,s]=ee[r],u=a==="futuro"||a==="torres"||a==="luna",f=!(U(e.p,Mn)<90)&&e.w>12&&i()<(u?.51:r==="andares"?.43:.01),m=a==="origen"&&i()<.64||a==="jardin"&&i()<.34||a==="ruinas"&&i()<.19||r==="americana"&&i()<.09,p=r==="centro"?e.h:n*(.29+.65*i()),R=a==="origen"?3.5+i()*2:f?29+i()*(a==="futuro"?75:44):ae(p*(.74+i()*.52),3.8,n),w=f?3:r==="centro"?+(i()>.68):s,P=r==="tlaquepaque"?0:r==="periferia"?[0,6,1][Math.floor(3*i())]:Math.floor(i()*8),[g,h]=e.p,k=J(te(o,Math.floor(g/124),Math.floor(h/94))),v=.36*Math.min(1,U(e.p,ee[r][1])/295)+.37*k()+.18*i();return{...e,size:R,material:w,roof:P,tower:f,garden:m,born:v,aw:i(),paint:Math.floor(i()*6)}}var dt=(e,t)=>1-(1-ae((t-e.born)/.086))**3;function Qe(e,t,o){let a=1/0,i=-1/0,r=1/0,n=-1/0;for(let f of e)for(let m of f){let[p,R]=q(m);a=Math.min(a,p),i=Math.max(i,p),r=Math.min(r,R),n=Math.max(n,R)}let s=[(a+i)/2,(r+n)/2],u=i-a,l=te(Math.round(u*10),Math.round(s[0]*16),Math.round(s[1]*16));return{type:"house",outer:e,inner:t,h:o,id:l,p:s,w:u,depth:s[1],district:Ge(s),bounds:[a,r-93,i,n]}}var ct=(e,t,o,a)=>[[e,t],[e+o,t],[e+o,t+a],[e,t+a],[e,t]],Ae=112;function Dt(e,t,o){let a=J(te(o,e,t)),i=e*Ae,r=t*Ae,n=[],s=[],u=[[[i,r],[i+Ae,r]],[[i,r],[i,r+Ae]]],l=a()<.12;if(!l){let f=2+Math.floor(2*a()),m=3+Math.floor(4*a()),p=96/m,R=96/f;for(let w=0;w<m;w++)for(let P=0;P<f;P++){let g=1+a()*3,h=i+8+w*p,k=r+8+P*R,c=p>22&&a()<.55?[ct(h+9,k+9,p-16,9)]:[];n.push(Qe([ct(h+g,k+1,p-g-1,R-3)],c,4+a()*18))}}for(let f=0;f<(l?36:9);f++)s.push([i+6+a()*100,r+(l?6+a()*100:5)]);return{plots:n,trees:s,roads:u,park:l?ct(i+7,r+7,98,98):null}}function $t(e,t){return 3+12*ae((t-e)/30)}function Ze(e=new Date){let{year:t,month:o,day:a}=At(e);return Date.UTC(t,o-1,a)/864e5}var kn={residential:8,primary:14,secondary:11,service:4,pedestrian:6,footway:2.5,path:2.2,busway:7},Nt=([e,t,o,a],[i,r,n,s])=>e<=n&&o>=i&&t<=s&&a>=r;function Ue(e,t,o,a){let i=o.map(l=>q(l)),r=1/0,n=1/0,s=-1/0,u=-1/0;for(let[l,f]of i)r=Math.min(r,l),n=Math.min(n,f),s=Math.max(s,l),u=Math.max(u,f);return{type:e,kind:t,p:i,w:a||kn[t]||6,walk:["pedestrian","footway","path"].includes(t),bounds:[r-12,n-12,s+12,u+12]}}function pt(e){let t=q(e),[o,a]=t;return{type:"tree",p:t,id:te(0,o*8,a*8),bounds:[o-12,a-24,o+12,a+2]}}var Sn=e=>e[0][0]===e.at(-1)[0]&&e[0][1]===e.at(-1)[1]?e:[...e,e[0]],tt=(e,t,o)=>{let[a,i,r,n]=e;for(let s=Math.floor(a/t);s<=Math.floor(r/t);s++)for(let u=Math.floor(i/t);u<=Math.floor(n/t);u++)o(s,u)};function jn([e,t,o,a]){let i=ce(e,a),r=ce(o,t),n=ce(o,a),s=ce(e,t);return[i[0],n[1],r[0],s[1]]}function zn(e){let t=new Map;function o(a){tt(a.bounds,144,(i,r)=>{let n=i+","+r;t.has(n)||t.set(n,[]),t.get(n).push(a)})}for(let[a,i,r,,n,s]of e.buildings)!n&&!s&&r>=1&&o(Qe(a,i,r));for(let[a,i]of e.streets)o(Ue("road",a,i));for(let[a,i]of e.areas)o(Ue("area",a,i));for(let a of e.trees)o(pt(a));return(a,i)=>{let r=new Set;tt(a,144,(n,s)=>{for(let u of t.get(n+","+s)||[])r.has(u)||(r.add(u),i(u))})}}var et;async function Bt(e){let t=new Image;return t.src=e,await t.decode(),t}function Cn(e){return et||(et=Promise.all([e.readManifest(e.resources.map),Promise.all(Object.entries(e.resources.sprites).map(async([t,o])=>[t,await Bt(e.resourceURL(o))]))]).then(([t,o])=>({select:zn(t),plates:t.plates,kiosk:t.kiosk,bounds:t.bounds,art:Object.fromEntries(o)})).catch(t=>{throw et=null,t})),et}function qt(e,t,o){let{metro:a,metroCell:i,roadWidths:r}=e,[[n,s],[u,l]]=t.bounds,f=([c,v])=>c>n&&c<u&&v>s&&v<l,m=new WeakMap,p=new Map,R=new Set,w={...t.art},P,g;function h(c){let v=m.get(c);if(!v||v.trees!==c.trees){let D=[];for(let S of c.models){if(f(S.mid)||S.openShelter)continue;let[z,...y]=S.rings.map(Sn);D.push(Qe([z],y,S.h))}for(let[S,z]of c.roads)S.length>1&&!S.every(f)&&D.push(Ue("road",z>=10?"footway":"street",S,r[z]));for(let S of c.trees)f(S)||D.push(pt(S));v={list:D,trees:c.trees},m.set(c,v)}return v.list}function k(c,v,D){let S=c+","+v;if(!p.has(S)){let{plots:z,trees:y,roads:E,park:C}=Dt(c,v,D),M=[...z,...y.map(pt),...E.map(I=>Ue("road","residential",I,10))];C&&M.push(Ue("area","green",C)),p.set(S,M),p.size>220&&p.delete(p.keys().next().value)}return p.get(S)}return(c,v)=>{P!==v.id+v.seed&&(P=v.id+v.seed,g=new WeakMap,p.clear());let D={art:w,house:[],road:[],area:[],tree:[],place:[]};function S(b){if(!Nt(b.bounds,c))return;let A=g.get(b);if(!A){if(A=b,b.type==="house"&&(A=Lt(b,v)),b.type==="tree"){let $=J(b.id^v.seed),H=v.id==="jacarandas"?.95:v.id==="jardin"?.48:.12;A={...b,depth:b.p[1],born:$()*.85,w:(6+$()*6)*(v.id==="ruinas"?1.6:1),key:$()<H?"jacaranda":$()<.57?"laurel":$()<.92?"citrus":"palm"}}g.set(b,A)}if(v.id==="rio"&&(b.type==="house"||b.type==="tree")){let[$,H]=ce(...b.p);if(Math.abs($-ze(H))<17&&Math.abs(H)<900)return}D[A.type].push(A)}let[z,y,E,C]=c,M=jn([z-30,y-30,E+30,C+110]);if(v.id==="infinita")return tt(M,Ae,(b,A)=>k(b,A,v.seed).forEach(S)),D;if(t.select(c,S),e.beginFrame(),tt(M,512,(b,A)=>{if(f([b*512,A*512])&&f([b*512+512,A*512+512]))return;let $=i(b,A);$?.ready&&h($).forEach(S)}),e.trim(),v.id==="origen")return D;function I(b,A,$,H,ne){Nt([A,$,A+H,$+ne],c)&&(!w[b]&&!R.has(b)&&a.art[b]&&(R.add(b),Bt(e.resourceURL(a.art[b])).then(le=>{w[b]=le,o()}).catch(()=>R.delete(b))),w[b]&&D.place.push({type:"place",key:b,x:A,y:$,w:H,h:ne,depth:$+ne*.79}))}for(let[b,A]of Object.entries(t.plates))I(b,A.left,A.top,A.width,A.height);let[G,d]=q(t.kiosk),j=14*w.kiosk.height/w.kiosk.width;I("kiosk",G-7,d-j,14,j);for(let b of["minerva","jalisco","estadio-akron","basilica","expiatorio","parian","arcos","musa"])a.plates[b]&&I(b,...a.plates[b]);return D}}function Rn(e,t,o){let a=!1,i=1/0;for(let r of o){Rt(e,t,r)&&(a=!a);for(let n=0,s=r.length-1;n<r.length;s=n++){let[u,l]=r[s],f=r[n][0]-u,m=r[n][1]-l,p=Math.min(1,Math.max(0,((e-u)*f+(t-l)*m)/(f*f+m*m||1)));i=Math.min(i,(e-u-p*f)**2+(t-l-p*m)**2)}}return a?Math.sqrt(i):0}function An(e){let t=0,o=[1,0];for(let a=0,i=e.length-1;a<e.length;i=a++){let r=e[a][0]-e[i][0],n=e[a][1]-e[i][1],s=Math.hypot(r,n);s>t&&(o=[r/s,n/s],t=s)}return o}var Pn={room:3.6,skylight:2.8,vent:1.5,tank:1.05};function Tn(e,t,o,a){return e===0&&t>4.5&&(o||a%3===0)?"room":t>3.5&&(a+e)%4===0?"skylight":o||(a+e)%3===1?"vent":"tank"}function _t(e,t,o){let a=[],i=An(e[0]);if(t<3.3)return{fixtures:a,axis:i};let r=t>=19,n=[],s=1/0,u=1/0,l=-1/0,f=-1/0;for(let[w,P]of e[0])s=Math.min(s,w),u=Math.min(u,P),l=Math.max(l,w),f=Math.max(f,P);let m=(l-s)*(f-u);if(m<19||m<135&&!r&&o%3===1)return{fixtures:a,axis:i};let p=r?4+o%3:m>850?3+o%2:m>280?2:1,R=p*6+5;for(let w=0;w<R;w++){let P=s+(l-s)*((w*.754878+o*.13+.39)%1),g=u+(f-u)*((w*.56984+o*.17+.62)%1),h=Rn(P,g,e);h>1.8&&n.push({point:[P,g],space:h})}n.sort((w,P)=>Math.min(P.space,5.2)-Math.min(w.space,5.2));for(let{point:w,space:P}of n){let g=a.length,h=Tn(g,P,r,o),k=Pn[h];if(!(P<k+.45||a.some(c=>Math.hypot(c.point[0]-w[0],c.point[1]-w[1])<c.radius+k+2))&&(a.push({type:h,point:w,radius:k}),a.length===p))break}return a.sort((w,P)=>(w.point[0]-P.point[0])*ve-(w.point[1]-P.point[1])*ge),{fixtures:a,axis:i}}function Gt(e,t,o,a,i){let r=(g,h,k)=>[o*g+a*h,(a*g-o*h)*Be-k*be],n=(g,h,k)=>{e.beginPath();for(let c of g)e.lineTo(...c);e.closePath(),e.fillStyle=h,e.fill(),k&&(e.lineWidth=.14,e.strokeStyle=k,e.stroke())},s=(g,h,k,c,v)=>{e.fillStyle=v,e.beginPath(),e.ellipse(g,h,k,c,0,0,Math.PI*2),e.fill()};if(t==="tank"){s(.9,.35,1.35,.69,"#352d2b73"),s(0,0,.82,.5,"#49453e"),e.fillStyle="#3e4141",e.fillRect(-.82,-1.13,1.64,1.13),e.fillStyle="#706c5e",e.fillRect(-.67,-1.2,.42,1.34),s(0,-1.13,.82,.49,"#979182"),s(0,-1.3,.46,.28,"#434340");return}let u=t==="room",l=t==="vent",[f,m,p]=u?[2.2+i%3*.32,1.55+i%4*.19,2.65]:l?[1.02,.81,.96]:[2.15,1.3,.65],R=g=>[r(-f,-m,g),r(f,-m,g),r(f,m,g),r(-f,m,g)],w=R(0),P=R(p);n(w.map(([g,h])=>[g+p*.88,h+p*.38]),"#342d2c70");for(let g=0;g<4;g++){let h=(g+1)%4;if(w[h][0]<w[g][0])continue;let k=w[h][1]>w[g][1];if(n([w[g],w[h],P[h],P[g]],k?"#b69674":"#74665a","#66564899"),u){let c=(v,D)=>[w[g][0]+(w[h][0]-w[g][0])*v,w[g][1]+(w[h][1]-w[g][1])*v-D*be];n([c(.2,0),c(.44,0),c(.44,2.04),c(.2,2.04)],"#575554","#dfc79d")}}if(n(P,u?["#d6c6ad","#c5856b","#a8aba4"][i%3]:l?"#bbb8a8":"#73868a","#f4e6c9"),u&&i%2===0&&(s(0,-p*be,.75,.48,"#665348"),s(0,-p*be-.45,.67,.41,"#959485"),s(0,-p*be-.56,.35,.21,"#3d4344")),l&&s(0,-p*be,.6,.38,"#545650"),t==="skylight"){e.beginPath();for(let g=-1;g<=1;g++)e.moveTo(...r(g*f/2,-m,p)),e.lineTo(...r(g*f/2,m,p));e.strokeStyle="#d6ddcf",e.lineWidth=.16,e.stroke()}}var[O,En,Te,pe,Ot,Vt,nt,Oe,xe]=["#584a3e","#908a82","#bbab92","#ecdfc6","#fabe47","#609fa1","#8b9d69","#403742","#fff2cb"],Wt=["#bd7255","#c29c7e","#d2ba9a","#b99a86","#cab19b","#9b9e93","#bf8571","#d8c7aa"],Ce=[Ot,"#c64230",Vt,xe,"#b54c65","#375f4c"];function Ee(e,t,o=!0){e.moveTo(...t[0]);for(let a=1;a<t.length;a++)e.lineTo(...t[a]);o&&e.closePath()}function X(e,t,o,a,i=.22){e.beginPath(),Ee(e,t),e.fillStyle=o,e.fill(),a&&(e.lineWidth=i,e.strokeStyle=a,e.stroke())}function B(e,t,o,a){e.beginPath(),Ee(e,t,!1),e.lineWidth=a,e.strokeStyle=o,e.stroke()}function L(e,t,o,a,i,r){e.beginPath(),e.ellipse(t,o,a,i,0,0,Math.PI*2),e.fillStyle=r,e.fill()}function ht(e,t,o){e.save(),e.globalAlpha*=t,o(),e.restore()}function In(e,t,o,a,i,r,n){let s=i.windows.has(t.id),u=new Path2D,l=new Path2D;r.push({kind:"house",o:t,h:o,cover:l,silhouette:u});let f=J(t.id+40),m=[...t.outer,...t.inner],p=o*.79,R=m.map(k=>k.map(c=>q(c,o)));for(let k of R)Ee(l,k);let w=a["facade"+t.material],P=[];for(let k=0;k<R.length;k++){let c=R[k],v=m[k],S=v.reduce((z,y,E)=>E===0?z:z+v[E-1][0]*y[1]-v[E-1][1]*y[0],0)>0!==k>=t.outer.length;for(let z=1;z<c.length;z++){let y=c[z-1],E=c[z];if(E[0]>y[0]!==S||Math.abs(y[0]-E[0])<.04)continue;y[0]>E[0]&&([y,E]=[E,y]);let C=U(v[z-1],v[z]);if(Ee(u,[y,E,[E[0],E[1]+p],[y[0],y[1]+p]]),e.save(),e.transform((E[0]-y[0])/C,(E[1]-y[1])/C,0,1,y[0],y[1]),e.fillStyle=Te,e.fillRect(0,0,C,p),i.id==="origen"){e.fillStyle="#f1d69f",e.fillRect(0,0,C,p),e.fillStyle=O;for(let M=1;M<C-1;M+=6)e.fillRect(M,p-1.9,1.1,1.9)}else if(C>1.9&&(!n||C>5)){let M=n?1:Math.max(1,Math.round(C/22)),I=n?1:Math.max(1,Math.round(p/9.6));for(let G=0;G<M;G++)for(let d=0;d<I;d++)e.drawImage(w,G*C/M,d*p/I,C/M+.04,p/I+.04)}if(t.tower&&i.id!=="origen"){e.fillStyle=i.id==="futuro"?"#223c5dbb":"#6d939b99",e.fillRect(0,0,C,p),e.fillStyle="#eee6da70";for(let M=0;M<p;M+=3.5)e.fillRect(0,M,C,.35)}else i.id!=="origen"&&(t.district==="santa"||t.district==="tlaquepaque"||t.district==="periferia")&&(e.fillStyle=t.district==="periferia"?"#bc4b1a4c":Ce[t.paint]+"75",e.fillRect(0,0,C,p));if(E[1]<y[1]&&ht(e,.25,()=>{e.fillStyle=Oe,e.fillRect(0,0,C,p)}),(i.id==="tianguis"||t.district==="americana"||t.district==="santa")&&C>5&&p>3&&t.aw>.24){let M=p-2.3;for(let I=0;I<C-.65;I+=.82)e.fillStyle=Math.round(I/.82)%2?pe:Ce[t.paint],e.fillRect(I,M,.84,1.01)}if(i.night&&ht(e,.49,()=>{e.fillStyle=Oe,e.fillRect(0,0,C,p)}),!n&&(i.night||s)&&C>4)for(let M=2.7;M<p;M+=3.6)for(let I=1.9;I<C-1;I+=3)(s||f()>.51)&&P.push([y[0]+I*(E[0]-y[0])/C,y[1]+I*(E[1]-y[1])/C+M]);e.restore()}}e.save(),e.beginPath();for(let k of R)Ee(e,k);e.clip("evenodd"),e.fillStyle=i.id==="futuro"?"#5a6486":i.id==="origen"?"#c5764e":Wt[t.roof],e.fill("evenodd"),e.lineWidth=1.8,e.strokeStyle=O,e.stroke(),e.lineWidth=.95,e.strokeStyle=pe,e.stroke();let g=t.p[0],h=t.p[1]-p;if(!n&&i.id!=="origen"){for(let D=0;D<35;D++)e.fillStyle=D%2?"#fff6c239":"#573d3538",e.fillRect(g+(f()-.5)*43,h+(f()-.5)*33,.78,.36);let{fixtures:k,axis:[c,v]}=t.layout??=_t(m,t.size,t.id);for(let{point:D,type:S}of k){let[z,y]=q(D,o);if(i.id==="jardin"){L(e,z,y,2.9,1.85,nt),L(e,z-1,y-.6,1.45,.8,"#bccc6f");continue}e.save(),e.translate(z,y),Gt(e,S,c*ge+v*ve,c*ve-v*ge,t.id),e.restore(),S==="tank"&&r.push({x:z,y:y-1,kind:"tank",index:r.length})}i.id==="ruinas"&&t.aw>.15&&(e.drawImage(a.laurel,g-6,h-9,12,11),B(e,[[g-7,h],[g,h-1],[g-1,h+1],[g+8,h+4]],O,.37))}if(e.restore(),i.night||s)for(let k of P)L(e,k[0],k[1],.55,.85,i.id==="futuro"?t.paint%2?"#62fdf7":"#ff80dd":"#fff4a4");if(i.id==="futuro"||i.id==="luna")for(let k of R)B(e,k,t.id%2?"#a2ffff":"#ff8ac9",.5);if(i.saved.roofs.includes(t.id)){B(e,[[g,h],[g,h-6]],O,.35),X(e,[[g,h-6],[g+5,h-5],[g,h-3]],"#cf362f",xe);for(let k=-2;k<=2;k++)L(e,g+k*1.5,h,1.1,1,nt)}}function Ln(e,t,o){let[a,i]=t.p,r=Ce[t.color];L(e,a+.4,i+.3,2.6,1,O),e.fillStyle=O,e.fillRect(a-1.72,i-2.2,3.44,2.25),e.fillStyle=r,e.fillRect(a-1.9,i-1,3.8,1.1);for(let s=0;s<5;s++)L(e,a-1.5+s*.7,i-1.12,.33,.25,s%2?Ot:"#ff633a");let n=[[a-2.5,i-2.1],[a,i-3.44],[a+2.5,i-2.1],[a,i-.78]];X(e,n,r,Oe,.2),X(e,[n[0],[a,i-4.19],n[1]],pe),X(e,[n[1],[a,i-4.19],n[2]],r),X(e,[n[2],[a,i-4.19],n[3]],xe),X(e,[n[3],[a,i-4.19],n[0]],r),o.push([a,i-.76])}function Ut(e,t,o,a){let i=r=>[t[0]+(o[0]-t[0])*r,t[1]+(o[1]-t[1])*r+3*Math.sin(Math.PI*r)];B(e,Array.from({length:17},(r,n)=>i(n/16)),O,.18);for(let r=1;r<16;r++){let[n,s]=i(r/16);X(e,[[n-1.18,s],[n+1.18,s],[n+.77,s+1.95],[n,s+1.55],[n-.77,s+1.95]],Ce[r%6]),r%4===0&&a.push([n,s])}}var ot=[[-460,-26],[-401,-24],...Array.from({length:10},(e,t)=>{let o=Math.PI*t/18;return[-400+20*Math.sin(o),-44+20*Math.cos(o)]}),[-377,-94]].map(e=>q(e)),Fe=Array.from({length:121},(e,t)=>{let o=t*15-900;return q([ze(o),o])}),Ht=[-480,-320,-160,-18,110,255,420,650];function Dn(e,t){let o=ze(t),a=q([o-25,t]),i=q([o+25,t]);B(e,[a,i],Oe,7),B(e,[a,i],pe,5.5),B(e,[a,i],Te,3.6);for(let r of[a,i])B(e,[r,[r[0],r[1]-4]],O,.46),L(e,r[0],r[1]-4,.8,.8,xe)}function Xt(e){return Ht.some(t=>U(e,q([ze(t),t]))<5)}function $n(e,t){for(let[a,i]of[[30,O],[28,pe],[22,"#506965"],[20,"#62aaaa"],[15,"#53a0a6"]])B(e,Fe,i,a);let o=J(190);for(let a=0;a<Fe.length;a++){let[i,r]=Fe[a];for(let n=0;n<8;n++)L(e,i+(o()-.5)*15,r+(o()-.5)*9,o()*1.9,.13,"#daf9dd8a");if(a%5===1&&t.push([i+11,r]),a%13===0)for(let n=0;n<9;n++)B(e,[[i-12+n*.81,r],[i-12+n*.81,r+4]],n%2?O:"#aa7146",.9)}for(let a of Ht)Dn(e,a)}function Ft(e,t){let o=ot.map(([i,r])=>[i,r-(t?14:0)]),a=0;for(let i=1;i<o.length;i++){let r=o[i-1],n=o[i],s=U(r,n);for(;a<s;){let[u,l]=qe(r,n,a/s);a+=23,t?B(e,[[u,l],[u,l+15]],"#565c77",2.6):B(e,[[u+2,l+2],[u,l-7]],O,.44)}a-=s}t&&B(e,o,"#554966",5);for(let i of[-1,1])B(e,o.map(([r,n])=>[r,n+i*.86]),t?"#7afcff":O,.42);t||B(e,o.map(([i,r])=>[i,r-7]),O,.22)}function Nn(e,t){for(let o of t.outer)X(e,o.map(a=>{let[i,r]=q(a);return[i+t.shadow*t.height,r+.28*t.height]}),Oe)}function Bn(e,t,o){let a=J(t),i=[];for(let[s,u]of[[-420,12],[-371,11],[-330,11],[-274,15],[-228,19],[-180,21],[-455,-65],[-424,-66],[-359,-61],[-316,-60],[-274,-66]]){let l=a();if(o<l*.63)continue;let f=7+l*5,m=6+a()*3,p=(4.2+a()*2)*Math.min(1,(o-l*.63)*12);i.push({x:s,y:u,w:f,d:m,h:p,depth:q([s,u])[1]})}i.sort((s,u)=>s.depth-u.depth);for(let{x:s,y:u,w:l,d:f,h:m}of i){let p=(k,c,v=0)=>q([s+k,u+c],v),R=p(-l,-f,m),w=p(l,-f,m),P=p(-l,f,m),g=p(-l,0,m+3),h=p(l,0,m+3);X(e,[p(-l,-f),p(l,-f),p(l+6,f),p(-l+5,f)],"#59371955"),X(e,[R,w,p(l,-f),p(-l,-f)],"#fae1ad",O,.13),X(e,[R,P,p(-l,f),p(-l,-f)],"#c89e76",O,.13),X(e,[R,g,P],"#edcc94"),X(e,[P,g,h,p(l,f,m)],"#99462c",O,.22),X(e,[g,h,p(l+1,-f-1,m),p(-l-1,-f-1,m)],"#b76039",O,.21);for(let k=-l;k<=l;k+=.85)B(e,[p(k,0,m+3),p(k,-f-1,m)],"#f4b466",.21);for(let k of[-1,0,1]){let c=k*4,v=k?1.25:0;X(e,[p(c-1,-f,v),p(c+1,-f,v),p(c+1,-f,3.1),p(c-1,-f,3.1)],O)}}let[r,n]=Pe;L(e,r,n,9,4.5,"#867347"),L(e,r,n-.7,8.8,4.6,"#b99662"),B(e,[[r,n],[r,n-15]],O,1.12),B(e,[[r-4,n-11],[r+4,n-11]],O,1.12)}function qn(e,t,o,a){let i=J(a);for(let r=0;r<4;r++)for(let n=0;n<22;n++){let s=i()>.87,u=.2+i()*.62,l=Math.floor(i()*6);if(s||o<u)continue;let f=q([-316+7*n,13+10*r]);e.push({type:"stall",p:f,depth:f[1],color:l}),n%5===0&&t.push(f)}}function Yt(e,t,o,a,i){let{art:r,road:n,house:s,area:u,tree:l,place:f}=o,{id:m,seed:p,night:R,saved:w}=a,P=a.progress/100,g=Ze(),{left:h,top:k,width:c,height:v}=t,D=[],S=[],z=[],y=[],E=m==="ruinas",C=m==="origen",M=m==="jardin",I=m==="tianguis";e.lineJoin="round",e.lineCap="round",e.fillStyle=C?"#d5b77a":E?"#84955c":Te,e.fillRect(h,k,c,v);for(let d of u)X(e,d.p,d.kind==="green"?nt:d.kind==="water"?Vt:C?"#c9a76e":pe,Te,.45);for(let d of[!0,!1])for(let j of n)B(e,j.p,d?C?Te:xe:C?"#c59766":j.walk?pe:E?"#999979":En,j.w*.78+(d?1.9:0));function G(d,j,b,A=0){D.push({p:d,depth:d[1],w:j,key:b,type:"tree",born:A})}for(let d of s)if(!(C&&d.garden)){e.beginPath();for(let j of[...d.outer,...d.inner])Ee(e,j.map(b=>q(b)));if(e.fillStyle=d.garden?nt:Wt[d.roof],e.fill("evenodd"),e.strokeStyle=C?Te:pe,e.lineWidth=.45,e.stroke(),!(P<=d.born))if(d.garden){let j=J(d.id^p);for(let b=0;b<6;b++)G([d.p[0]+j()*16-8,d.p[1]+j()*9-4],8+j()*6,j()<.27?"jacaranda":"laurel",d.born)}else{let j=dt(d,P);d.shadow=R?.3:(Math.floor(a.minutes/30)*30-780)/550,d.height=Math.max(.2,d.size*(d.district==="periferia"?Math.ceil(3*j)/3:j)),D.push(d)}}for(let d of n)for(let j=1;j<d.p.length;j++){let b=d.p[j-1],A=d.p[j],$=U(b,A);if($<3)continue;$>10&&$<350&&y.push({a:b,b:A,walk:d.walk,width:d.w});let H=I?7:11;if(!d.walk&&!M&&!E&&m!=="jacarandas"&&!I)continue;let ne=Math.max(2,U([h+c/2,k+v/2],b)-c-v);for(let le=Math.floor(ne/H)*H+3;le<$-2&&le<ne+3*(c+v);le+=H){let Y=qe(b,A,le/$);if(Y[0]<h-15||Y[0]>h+c+15||Y[1]<k-10||Y[1]>k+v+18)continue;let oe=J(te(p,Y[0]*100,Y[1]*100)),K=.08+oe()*.8;P<=K||(I&&(d.kind==="pedestrian"||!d.walk&&oe()<.22)&&oe()<.88?D.push({p:Y,depth:Y[1],type:"stall",color:Math.floor(oe()*6)}):(M||E||m==="jacarandas")&&(Y[0]+=(le%2?1:-1)*(E?1:d.w*.48+1),G(Y,8+oe()*5,m==="jacarandas"?"jacaranda":E?"laurel":oe()<.5?"citrus":"laurel",K)))}}if(m==="rio"&&$n(e,z),m==="tranvia"&&Ft(e,!1),C&&P>.04&&Bn(e,p,P),I&&U([h+c/2,k+v/2],Pe)<c+v+200){qn(D,z,P,p);for(let d=0;d<4;d++){let j=-317+d*35;y.unshift({a:q([j,9]),b:q([j+30,47]),walk:!0,width:4})}}D.push(...l.filter(d=>P>d.born),...f);for(let d of w.items){let{p:j,kind:b,day:A}=d;b==="tree"?G(j,$t(A,g),"jacaranda",-1):D.push({p:j,type:b,depth:j[1],color:1})}w.cafe&&m!=="infinita"&&D.push({p:[-247,186],depth:186,type:"cafe",color:4}),i||ht(e,.31,()=>{for(let d of D)d.type==="house"&&Nn(e,d)}),D.sort((d,j)=>d.depth-j.depth);for(let d of D){if(d.type==="house"){In(e,d,d.height,r,a,S,i);continue}if(d.type==="place"){L(e,d.x+d.w*.55,d.y+d.h*.82,d.w*.43,d.h*.16,"#362c2926"),e.drawImage(r[d.key],d.x,d.y,d.w,d.h),S.push({kind:"place",...d}),z.push([d.x+d.w*.5,d.y+d.h*.7,21]);continue}let[j,b]=d.p;if(d.type==="tree"){let A=d.w*dt(d,P),$=r[d.key],H=A*$.height/$.width;L(e,j+A*.24,b,A*.51,A*.19,"#322a3242"),e.drawImage($,j-A/2,b-H,A,H)}else if(d.type==="bike"){for(let A of[-1.2,1.2])L(e,j+A,b-.8,.86,.86,O),L(e,j+A,b-.8,.58,.58,xe);B(e,[[j-1.2,b-.8],[j,b-2],[j+1.2,b-.8],[j-1.2,b-.8]],"#cc3120",.32)}else Ln(e,d,z),d.type==="cafe"&&(e.fillStyle=O,e.fillRect(j-5,b-7,10,3),e.fillStyle=xe,e.font="bold 2px sans-serif",e.fillText("CAF\xC9",j-3,b-4.8))}if(I&&P>.45){for(let d of[-310,-282,-254,-226,-198,-170]){let j=q([d,10],6),b=q([d,49],6);for(let[A,$]of[j,b])B(e,[[A,$],[A,$+5]],O,.3);Ut(e,j,b,z)}Ut(e,[-307,207],[-259,184],z)}if(m==="futuro"&&Ft(e,!0),!C&&m!=="infinita"&&U(de,[h+c/2,k+v/2])<c+v){let[d,j]=de;for(let b=0;b<12;b++){let A=d+6*(b%4)-9,$=j+Math.floor(b/4)*4;B(e,[[A,$],[A,$-3]],pe,.7),B(e,[[A-1,$-2],[A+1,$-2]],pe,.7)}}if(e.save(),R){e.globalCompositeOperation="multiply",e.fillStyle=m==="luna"?"#7462b8":"#6575ae",e.fillRect(h,k,c,v),e.globalCompositeOperation="lighter";for(let[d,j,b=6]of z){let A=e.createRadialGradient(d,j,0,d,j,b);A.addColorStop(0,m==="luna"?"#80f6ffbf":"#ffb647a3"),A.addColorStop(1,"#ffba4100"),L(e,d,j,b,b,A),L(e,d,j,.8,.8,xe)}}else(a.minutes>=1030||a.minutes<480)&&(e.fillStyle="#ff8e3229",e.fillRect(h,k,c,v));return a.rain&&(e.fillStyle="#40547944",e.fillRect(h,k,c,v)),e.restore(),{hits:S,routes:y}}function Ve(e,t,o,a,i,r=!1){for(let n=t.length-1;n>=0;n--){let s=t[n];if(s.kind==="tank"&&!r&&Math.hypot(s.x-o,s.y-a)<i||s.kind==="place"&&o>=s.x&&a>=s.y&&o<s.x+s.w&&a<s.y+s.h)return s;if(s.kind==="house"){let[u,l,f,m]=s.o.bounds;if(o>=u&&o<=f&&a>=l&&a<=m&&(e.isPointInPath(s.cover,o,a,"evenodd")||e.isPointInPath(s.silhouette,o,a)))return s}}}var gt=["Lupita","Don Chuy","Nora","To\xF1o","Ximena","Beto","Carmen","Memo","Rosita","Sof\xEDa","Fer","Mago","Ana","Ramiro","Quique","Ema"],vt=["barista","jubilado","estudiante","taquero","artesana","florista","m\xE9dica","m\xFAsico","librera","panadera","gu\xEDa","pintora"],_n=[[[-276,221],[-249,202],[-247,186]],[[-298,236],[-271,215],[-253,197],[-238,170],[-211,161]],[[-218,165],[-253,196],[-275,220],[-254,245]],[[-384,255],[-349,238],[-306,219],[-277,201]]],We=_n.map((e,t)=>({name:gt[t],job:vt[t],path:e,id:t,area:"Centro",start:[8,7,7,19][t],end:[18,21,16,24][t]})),ie={id:"gas",name:"El gas",job:"cami\xF3n repartidor",path:ot},bt={id:"rail",name:"El \xFAltimo tranv\xEDa",job:"vuelta por el Centro",path:ot},Gn={...bt,name:"Monorriel 2077"},xt={id:"boat",name:"La Perla",job:"paseo por el r\xEDo",path:Fe},at=e=>e==="rio"?xt:e==="futuro"?Gn:e==="tranvia"?bt:ie;function Zt(e,t){let o=[];for(let{a,b:i,walk:r,width:n}of e){let s=te(te(t,a[0]*16,a[1]*16),i[0]*16,i[1]*16),u=J(s),l=U(a,i),f=[(a[1]-i[1])/l,(i[0]-a[0])/l],m=ee[Ge(a)][0];for(let p=0;p<Math.min(r?8:4,Math.ceil(l/(r?10:26)));p++){let R=(p%2?-1:1)*(r?u()*1.4:n*.4),w=[a,i].map(P=>P.map((g,h)=>g+f[h]*R));o.push({id:te(s,p,44)+10,name:gt[Math.floor(u()*gt.length)],job:vt[Math.floor(u()*vt.length)],path:w,area:m,start:6+Math.floor(6*u()),end:16+Math.floor(8*u())})}}return o}var Jt=new WeakMap;function mt(e,t){let o=Jt.get(e);if(!o){o=[0];for(let r=1;r<e.length;r++)o.push(o[r-1]+U(e[r-1],e[r]));Jt.set(e,o)}let a=ae(t)*o.at(-1),i=1;for(;o[i]<a&&i<o.length-1;)i++;return qe(e[i-1],e[i],(a-o[i-1])/(o[i]-o[i-1]||1))}function Ie(e,t){let{minutes:o,rain:a,saved:i}=t,{id:r,start:n,end:s,path:u}=e,l=R=>1-Math.abs(R%2-1),f,m;if(typeof r=="string"){let R=r==="boat"?.43:.21;f=l(t.time/(r==="boat"?126:r==="rail"?28:32)+R),m=e.job}else a&&o>=n*60-35&&o<s*60+35?(f=.96,m="se refugia bajo un portal"):o<n*60-35||o>=s*60+35?(f=0,m="en casa"):o<n*60?(f=1-(n*60-o)/35,m=r===2?"corre al tren":"va al trabajo"):o>=s*60?(f=1-(o-s*60)/35,m="regresa a casa"):(f=.8+.2*l(t.time/12+r%21),m=r===0&&i.cafe?"sirve caf\xE9 de olla":r===0?"sue\xF1a con abrir un caf\xE9":r===1?"pasea a su perro":r===2?"va al tren":r===3?"vende tacos al pastor":"en el trabajo",(r===1||r===2||r>3)&&(f=l(t.time/(r===2?17:36)+r%97+o/120)));let p=mt(u,f);if(r==="rail"&&t.id==="futuro"&&(p[1]-=14),typeof r=="string"){let R=mt(u,f-.045),w=mt(u,f+.045);return{p,action:m,angle:Math.atan2(w[1]-R[1],w[0]-R[0])}}return{p,action:m}}var it=[[-274,176],[-388,231],[-211,96],[-329,323],[-452,124],[-133,187],[-248,289]];function Kt(e,t,o,a){L(e,t,o,a,a*.54,"#853021"),L(e,t,o-.15*a,a*.98,a*.43,"#fac459"),L(e,t,o,a*.99,a*.17,"#d23513"),L(e,t,o-.3*a,a*.91,a*.28,"#eca445");for(let i of[-1,0,1])B(e,[[t+a*i*.4,o-a*.51],[t+a*(i*.4-.17),o-a*.26]],"#ffe8a3",a*.11)}function Qt(e,t,o,a){L(e,t,o,1.6,.39,"#3627216e");for(let i of[-1,1])B(e,[[t+i*.8,o-.85],[t+i*.8+Math.sin(a*8)*.28,o]],"#603d27",.38);L(e,t,o-1,1.3,.55,"#ab5b27"),L(e,t+1.1,o-1.65,.6,.59,"#e5ac66"),L(e,t+.8,o-1.5,.32,.56,"#653519"),B(e,[[t-1,o-1],[t-1.6,o-2+Math.sin(a*9)*.38]],"#88501d",.34)}function Un(e,t,o,a,i){let[r,n]=o;if(e.save(),e.translate(r,n),t===xt){e.rotate(a),L(e,0,0,6.6,2.23,"#eff7c3"),L(e,0,0,6,1.82,"#8a4028"),L(e,0,0,4.6,1.26,"#dfbd78");for(let s=-1;s<=1;s++)L(e,s*2,0,.74,.78,"#5c3c2f")}else{e.transform(Math.cos(a),Math.sin(a),0,1,0,0);let s=t===ie,u=i.id==="futuro",l=s?10:15;L(e,0,0,l*.61,1.34,"#33211666");for(let f of[-1,1])L(e,f*l*.34,0,1,1,"#302625");if(e.fillStyle=s?"#1698af":u?"#80ddff":"#b63520",e.fillRect(-l/2,-4,l,3.83),e.fillStyle=u?"#cc52d3":"#ffeac1",e.fillRect(-l/2,-4.55,l,1.05),!s){e.fillStyle=u?"#00efff":"#f6cd88",e.fillRect(-l/2,-1.3,l,.42);for(let f of[-1,1])L(e,f*(l/2-.5),-.8,.4,.38,"#fff7b1")}e.fillStyle="#303740";for(let f=1;f<l-1;f+=2)e.fillRect(f-l/2,-3.65,1.56,1.98);s?(e.fillStyle="#ffecd0",e.fillRect(-5,-5,7,4),e.font="bold 2.6px sans-serif",e.fillStyle="#215777",e.fillText("GAS",-4.3,-2)):B(e,[[0,-4.6],[-2,-6.9],[1,-6.9]],"#443934",.36)}e.restore()}function en(e,t,o,a,i,r,n){let{time:s,minutes:u,following:l,saved:f,id:m}=o,{w:p,h:R}=i,w=a.z,P=p/2-a.x*w,g=R/2-a.y*w,h=([S,z])=>Math.abs(S-a.x)<p/(2*w)+8&&Math.abs(z-a.y)<R/(2*w)+8,k=[],c=[a.x,a.y],v=[];function D(S,z,y=!1,E=!1){let C=P+S[0]*w,M=g+S[1]*w;t.add(C,M,Math.max(y?9:4,w*(y?4:2.7)),z%6+(E?0:Math.floor(s*5+z)%2)*6)}if(o.progress>12){let S=m==="infinita"?[]:[...We],z=new Set;l&&typeof l.id=="number"&&S.unshift(l);for(let y of S.concat(r.people)){if(z.size>165||z.has(y.id))continue;let{p:E,action:C}=Ie(y,o),[M,I]=E;h(E)&&(y.id>3&&l?.id!==y.id&&Ve(r.pick,r.hits,M,I-1,0,!0)||(z.add(y.id),D(E,y.id,y.id<4||y.id===l?.id,C==="en casa"||o.rain),k.push({kind:"person",p:E,person:y}),y.id===1&&C==="pasea a su perro"&&v.push(()=>Qt(e,M+2.2,I,s)),y.id===3&&C==="vende tacos al pastor"&&v.push(()=>{L(e,M+3,I-1,2,1,"#f5be72"),L(e,M+3,I-3,1.3,1.8,"#af351a")}),o.rain&&v.push(()=>L(e,M,I-2.9,1.25,.56,"#ce5b38"))))}if(m!=="infinita"){let C=function(M,I,G){if(h(M))for(let d=0;d<I;d++){let j=d*2.4,b=G?100+d%11*2+(u-1260)/1.5:6+d%8+Math.max(0,15-s)*.7;D([M[0]+b*Math.cos(j),M[1]+b*Math.sin(j)*.64],d)}},y=at(m);for(let M of y===ie?[ie]:[ie,y]){let{p:I,angle:G}=Ie(M,o);if(!(!h(I)||M===xt&&Xt(I)&&l!==M||M===ie&&["origen","tranvia","futuro"].includes(m)&&l!==ie||Ve(r.pick,r.hits,I[0],I[1]-1,0,!0)?.kind==="house"&&l!==M&&m!=="futuro")&&(v.push(()=>Un(e,M,I,G,o)),k.push({kind:"person",p:I,person:M}),M===bt&&m==="tranvia"&&s>o.nextChime&&(o.nextChime=s+15,n.sound.note(1175,1.1,.1,0),n.sound.note(1175,1.1,.1,0,.35)),M===ie&&s>o.nextGas)){o.nextGas=s+12;for(let[j,b]of[392,523,659,523,392].entries())n.sound.note(b,.32,.13,0,j*.2)}}let E=[-258,195];if(!o.rain&&u>=1080&&u<1260){C(E,36,!1);for(let M=0;M<4;M++)D([E[0]+M*1.8,E[1]],5,!0);if(v.push(()=>{for(let M=0;M<4;M++)L(e,E[0]+M*1.8,E[1]-3.1,1.15,.47,"#563821")}),h(E)&&s>=o.nextSong){o.nextSong=s+10;for(let[M,I]of[523,659,784,880,784,659,587,523].entries())n.sound.note(I,.31,.11,0,M*.18)}}if(u>=1260&&u<1350&&!o.rain&&C(q(n.scene.metroPlaces.jalisco.point),110,!0),u<60&&h(de))for(let M=0;M<8;M++)v.push(()=>{let I=de[0]+Math.cos(s*.45+M*3)*15,G=de[1]+Math.sin(s+M)*4-7;L(e,I,G,1.6,2.6,"#e6ffffbe"),L(e,I-.5,G-.3,.28,.4,"#444256"),L(e,I+.5,G-.3,.28,.4,"#444256")})}}t.flush(e,p,R),e.save(),e.translate(P,g),e.scale(w,w);for(let S of v)S();if(f.dog&&Qt(e,c[0]-4+Math.sin(s)*2,c[1]+3,s),o.vendor){let[S,z]=o.vendor;L(e,S,z,2.6,1,"#845231"),L(e,S,z-2,1.9,2.5,"#bb6529"),L(e,S,z-4,3.8,1,"#fdb744"),k.push({kind:"vendor",p:o.vendor})}o.hunt&&it.forEach((S,z)=>{f.found.includes(z)||(Kt(e,...S,Math.max(3,10/w)),k.push({kind:"torta",p:S,i:z}))});for(let S of o.flocks){let z=s-S.t;for(let y=0;y<14;y++){let E=S.p[0]+z*10*Math.sin(y*3.6),C=S.p[1]-z*(4+y),M=Math.sin(s*15+y)*1.3;B(e,[[E-1.5,C-M],[E,C],[E+1.5,C-M]],"#fffceb",.5)}}if(l){let{p:S}=Ie(l,o);L(e,S[0],S[1]-7,1.5,1.5,"#fff5ca"),L(e,S[0],S[1]-7,.95,.95,"#b93926")}if(e.restore(),o.rain||o.bread>s||m==="luna"||m==="jacarandas"){let S=J(122),z=o.bread>s;for(let y=0;y<(z?68:o.rain?220:82);y++){let E=o.rain?440:z?140:22,C=(S()*R+s*E*(.5+S()))%(R+30)-15,M=(S()*p+Math.cos(s+y)*8-C*.23+p)%p;z?Kt(e,M,C,10):o.rain?B(e,[[M,C],[M-2,C+10]],"#bdedff90",1.2):L(e,M,C,1.8,1.17,m==="luna"?"#fffbbc":"#c89cee")}}return k}function Fn(){let e=document.createElement("canvas");e.width=24*Ce.length,e.height=72;let t=e.getContext("2d");return t.lineCap="round",Ce.forEach((o,a)=>{for(let i=0;i<2;i++){t.save(),t.translate(a*24+12,i*36+31),L(t,1,0,9,3,"#33242377");for(let r of[-1,1])B(t,[[r*2,-12],[r*(i?5:2),-2]],"#363039",3),B(t,[[r*4,-18],[r*7,-11]],"#8c5236",3);B(t,[[0,-19],[0,-11]],o,10),L(t,0,-24,5,6,"#bf8159"),L(t,-1,-27,5.6,3.8,"#402b21"),t.restore()}}),e}function On(e,t){let o=e.createProgram();function a(s,u){let l=e.createShader(s);e.shaderSource(l,`#version 300 es
`+u),e.compileShader(l),e.attachShader(o,l),e.deleteShader(l)}if(a(e.VERTEX_SHADER,`
 layout(location=0) in vec4 sprite;
 uniform vec2 resolution;
 out vec2 uv;
 void main(){
   vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1);
   vec2 point=sprite.xy+(p-vec2(.5,.86))*vec2(.667,1.)*sprite.z;
   gl_Position=vec4((point/resolution*2.-1.)*vec2(1.,-1.),0.,1.);
   uv=(vec2(mod(sprite.w,6.),floor(sprite.w/6.))+p)/vec2(6.,2.);
 }`),a(e.FRAGMENT_SHADER,`
 precision mediump float;
 uniform sampler2D atlas;
 in vec2 uv;
 out vec4 pixel;
 void main(){pixel=texture(atlas,uv);}
 `),e.linkProgram(o),!e.getProgramParameter(o,e.LINK_STATUS))throw Error(e.getProgramInfoLog(o));e.useProgram(o);let i=e.getUniformLocation(o,"resolution"),r=e.createTexture();e.bindTexture(e.TEXTURE_2D,r),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,t);let n=e.createBuffer();return e.bindBuffer(e.ARRAY_BUFFER,n),e.enableVertexAttribArray(0),e.vertexAttribPointer(0,4,e.FLOAT,!1,0,0),e.vertexAttribDivisor(0,1),e.enable(e.BLEND),e.blendFunc(e.ONE,e.ONE_MINUS_SRC_ALPHA),{draw(s,u,l,f){e.viewport(0,0,e.canvas.width,e.canvas.height),e.clear(e.COLOR_BUFFER_BIT),e.uniform2f(i,l,f),u&&(e.bufferData(e.ARRAY_BUFFER,s,e.STREAM_DRAW,0,4*u),e.drawArraysInstanced(e.TRIANGLE_STRIP,0,4,u))},dispose(){e.deleteProgram(o),e.deleteBuffer(n),e.deleteTexture(r)}}}function tn(e){let t=Fn(),o=new Float32Array(4*350),a,i=0;try{let r=e.getContext("webgl2",{depth:!1,antialias:!1,failIfMajorPerformanceCaveat:!0});r&&(a=On(r,t))}catch{}return e.onwebglcontextlost=()=>{a=null},{add(r,n,s,u){i>=350||(o[i*4]=r,o[i*4+1]=n,o[i*4+2]=s,o[i*4+3]=u,i++)},flush(r,n,s){if(a)a.draw(o,i,n,s);else for(let u=0;u<i*4;u+=4){let l=o[u+2],f=o[u+3];r.drawImage(t,f%6*24,Math.floor(f/6)*36,24,36,o[u]-l/3,o[u+1]-l*.86,l*2/3,l)}i=0},dispose(){a?.dispose(),e.onwebglcontextlost=null}}}var nn="smallgdl.worlds.v1.",rt=new Map;function on(e){if(rt.has(e))return rt.get(e);try{return JSON.parse(window.localStorage.getItem(nn+e))}catch{return rt.get(e)}}function yt(e,t){rt.set(e,t);try{return window.localStorage.setItem(nn+e,JSON.stringify(t)),!0}catch{return!1}}var an=()=>on("luna")===!0,wt=({id:e,seed:t})=>e+"."+t;function rn(e){let t=on(wt(e)),o=(i,r,n)=>Array.isArray(i)?i.filter(r).slice(-n):[],a=i=>Array.isArray(i)&&i.length===2&&i.every(r=>Number.isFinite(r)&&Math.abs(r)<1e8);return{dog:t?.dog===!0,cafe:t?.cafe===!0,found:[...new Set(o(t?.found,i=>Number.isInteger(i)&&i>=0&&i<7,7))],roofs:o(t?.roofs,Number.isInteger,48),items:o(t?.items,i=>a(i?.p)&&["tree","bike"].includes(i.kind)&&Number.isInteger(i.day),80),last:a(t?.last)?t.last:null}}function sn(e,t,o,a,i,{tap:r,move:n,release:s,bark:u}){let l=new Map,f,m=!1,p=0,R=0,w=0,P=()=>{let[c,v]=l.values();return v?[(c[0]+v[0])/2,(c[1]+v[1])/2,U(c,v)]:[...c,0]};function g(){t.z=ae(t.z,Math.min(10,Math.max(1.25,o.w/880,o.h/625)),10);let c=Math.hypot(...ce(t.x,t.y)),v=a.id==="infinita"?9e7:9760;c>v&&(t.x*=v/c,t.y*=v/c)}function h(c,v=o.w/2,D=o.h/2){let S=t.z;t.z*=c,g(),t.x+=(v-o.w/2)*(1/S-1/t.z),t.y+=(D-o.h/2)*(1/S-1/t.z),g(),n(!0)}e.addEventListener("pointerdown",c=>{c.button!==0||l.size===2||(e.setPointerCapture(c.pointerId),l.set(c.pointerId,[c.clientX,c.clientY]),m=l.size>1,f=P())},{signal:i}),e.addEventListener("pointermove",c=>{if(!l.has(c.pointerId))return;let v=P();l.set(c.pointerId,[c.clientX,c.clientY]);let[D,S,z]=P();if(!m&&U(f,[D,S])<4)return;let[y,E]=m?v:f;if(m=!0,t.x-=(D-y)/t.z,t.y-=(S-E)/t.z,v[2]>5&&z>5&&h(z/v[2],D,S),Math.abs(D-y)>6&&Math.sign(D-y)!==p){let C=performance.now();p=Math.sign(D-y),R=C-w<380?R+1:1,w=C,R===5&&(u(),R=0)}g(),n(!1)},{signal:i});function k(c){l.delete(c.pointerId)&&(l.size||(c.type==="pointerup"&&!m&&U(f,[c.clientX,c.clientY])<6&&r([t.x+(c.clientX-o.w/2)/t.z,t.y+(c.clientY-o.h/2)/t.z]),s()))}for(let c of["pointerup","pointercancel","lostpointercapture"])e.addEventListener(c,k,{signal:i});return e.addEventListener("wheel",c=>{c.preventDefault(),h(Math.exp(-ae(c.deltaY*(c.deltaMode?15:1),-150,150)*.0026),c.clientX,c.clientY)},{passive:!1,signal:i}),e.addEventListener("keydown",c=>{let v={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[c.key];v?(c.preventDefault(),t.x+=v[0]*46/t.z,t.y+=v[1]*46/t.z,g(),n(!1)):c.key==="+"||c.key==="="?h(1.3):c.key==="-"&&h(1/1.3)},{signal:i}),{zoom:h,constrain:g}}var Vn={share:'<circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="5" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.7l7.4-4.3M8.3 13.3l7.4 4.3"/>',seed:'<g transform="rotate(-12 12 12)"><rect x="4" y="4" width="16" height="16" rx="3"/><path stroke-width="3" d="M8 8h0m4 4h0m4 4h0M8 16h0m8-8h0"/></g>',location:'<circle cx="12" cy="12" r="8"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/><circle cx="12" cy="12" r="2"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',pin:'<path d="M12 22S4 14 4 9a8 8 0 0 1 16 0c0 5-8 13-8 13Z"/><circle cx="12" cy="9" r="2.5"/>',arrow:'<path d="m10 5-7 7 7 7M4 12h17"/>',down:'<path d="m5 9 7 7 7-7"/>',sprout:'<path d="M12 21v-8Q12 4 22 4q0 11-10 10M12 16Q12 7 2 8q0 9 10 8"/>'},ye=e=>'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+Vn[e]+"</svg>",N=(e,t,o=e,a="")=>'<button type="button" data-do="'+e+'" aria-label="'+o+'" title="'+o+'" '+a+">"+t+"</button>",ln=(e,t)=>Object.entries(e).map(([o,[a,,i]])=>N(t+":"+o,"<b>"+a+"</b><small>"+i+"</small>",a)).join(""),Le=(e,t,o)=>'<section id="u-'+e+'" class="u-panel u-paper" aria-label="'+t+'" hidden><header><h2>'+t+"</h2>"+N("hide","\xD7","Cerrar")+"</header>"+o+"</section>";function fn(e){let t=Object.fromEntries(Object.entries(je).filter(([o])=>e||o!=="luna").map(([o,[a,i]])=>[o,[a,0,i]]));return`<style></style>
 <div class="u-view" tabindex="0" aria-label="Ciudad alternativa. Mueve con las flechas, acerca con + y aleja con \u2212.">
 <canvas class="u-city"></canvas><canvas class="u-motion"></canvas><canvas class="u-people"></canvas>
 </div>
 <div class="u-top">
  <div class="u-paper u-title">
   ${N("exit",ye("arrow")+"<span>Guadalajara real</span>","Volver a Guadalajara real")}
   ${N("worlds","<span><small>Universos alternativos</small><strong></strong></span>"+ye("down"),"Cambiar universo")}
  </div>
  <div class="u-actions u-paper">
   ${N("places",ye("pin")+"<span></span>","Ir a un barrio")}
   ${N("clock",ye("clock")+"<span></span>","Hora y clima")}
   ${N("share",ye("share"),"Compartir universo")}
  </div>
 </div>
 <div class="u-bottom">
   <nav class="u-paper" aria-label="Explorar">${N("garden",ye("sprout")+" Mi barrio","Mi barrio")}${N("people","Vecinos","Vecinos")}${N("secrets","Gui\xF1os","Gui\xF1os")}</nav>
   <div class="u-paper u-controls">
    <label>Semilla<input id="u-seed" aria-label="Semilla" type="number" inputmode="numeric" min="0" max="999999"></label>
    ${N("dice",ye("seed"),"Otra semilla")}
    ${N("grow","Ver crecer","Ver crecer")}
    <input type="range" min="0" max="100" id="u-progress" aria-label="Crecimiento de la ciudad"><output for="u-progress"></output>
   </div>
 </div>
 <div class="u-paper u-zoom">${N("plus","+","Acercar")}${N("minus","\u2212","Alejar")}${N("fit",ye("location"),"Vista inicial del universo")}</div>
 <div class="u-msg" role="status" hidden></div>
 <div class="u-paper u-follow" hidden><span></span>${N("stop","\xD7","Dejar de seguir")}</div>
 <div class="u-paper u-tool" hidden><span></span>${N("cancel","\xD7","Cancelar")}</div>
 <input class="u-paper u-link" readonly hidden aria-label="Enlace al universo">
 ${Le("worlds","Elige tu Guadalajara",'<div class="u-grid">'+ln(t,"world")+"</div><p>Son ciudades imaginarias. Puedes volver al mapa real cuando quieras.</p>")}
 ${Le("places","Saltar a un barrio",ln(ee,"area")+"<p>En la ciudad infinita, los barrios tambi\xE9n son inventados.</p>")}
 ${Le("clock","Un d\xEDa tapat\xEDo",`
 <div class="u-row">${N("play","Pausar","Movimiento")}${N("speed","1\xD7","Velocidad del reloj")}<b id="u-time"></b></div>
 <input type="range" min="0" max="1439" id="u-min" aria-label="Minuto del d\xEDa">
 <div class="u-row">${N("day","D\xEDa","D\xEDa")}${N("night","Noche","Noche")}${N("rain","Lluvia","Lluvia")}</div>
 ${N("sound","Activar sonido","Sonido")}
 <p>Al caer la tarde se encienden las ventanas y los vecinos vuelven a casa.</p>`)}
 ${Le("people","Un d\xEDa en la calle",`<p>Toca a un peat\xF3n para acompa\xF1arlo o elige a alguien. Arrastra el mapa para dejar de seguirlo.</p>
 ${We.map((o,a)=>N("follow:"+a,"<b>"+o.name+"</b><small>"+o.job+" \xB7 "+o.start+":00 a "+o.end+":00</small>",o.name)).join("")}
 ${N("gas","Seguir al cami\xF3n del gas","Seguir al cami\xF3n del gas")}
 ${N("ride","Subir al tranv\xEDa","Subir al transporte")}`)}
 ${Le("garden","Mi barrio",`<p>Deja tu huella en este universo y esta semilla.</p>
 ${N("tree","Plantar una jacaranda","Plantar una jacaranda")}
 ${N("bike","Estacionar mi bici","Estacionar mi bici")}
 ${N("roof","Decorar una azotea","Decorar una azotea")}
 ${N("dog","Adoptar a Birote","Birote")}
 ${N("memory","Ir a mi \xFAltima parada","Ir a mi \xFAltima parada")}
 <p id="u-saved"></p>`)}
 ${Le("secrets","Pistas tapat\xEDas",`
 ${N("hunt","Buscar las siete tortas","Buscar tortas")}
 ${N("music","Mariachi en la plaza \xB7 18:00","Mariachi en la plaza")}
 ${N("game","Salida del Jalisco \xB7 21:00","Salida del estadio Jalisco")}
 ${N("ghost","Pante\xF3n de Bel\xE9n \xB7 00:00","Fantasmas del Pante\xF3n de Bel\xE9n")}
 <p>Toca un tinaco, enciende un edificio de noche o espera en una esquina. Mueve r\xE1pido el mapa de lado a lado con el sonido activo.</p>
 <p>En el mapa real busca \xABya merito\xBB, anima tres veces a la Minerva o toca las campanas de la Catedral en este orden. Grave, aguda, aguda, grave.</p>`)}
 `}var un=`#universes {
  --gap: clamp(10px, 1.7vw, 23px);
  --leaf: #294e41;
  --rust: #a33d27;
  --sep: #d3c8b2;
  --u-top: calc(var(--gap) + 67px);
  --u-base: calc(var(--gap) + 63px);
  user-select: none;
}
#universes [hidden] {
  display: none !important;
}
#universes :focus-visible {
  outline: 3px solid #c37428;
  outline-offset: -3px;
}
#universes .u-view {
  position: absolute;
  inset: 0;
  cursor: grab;
  touch-action: none;
  outline: none;
  overflow: hidden;
}
.u-view:active {
  cursor: grabbing;
}
.u-view canvas {
  pointer-events: none;
  position: absolute;
  left: 0;
  top: 0;
  transform-origin: 0 0;
}
.u-city {
  will-change: transform;
}
#universes .u-paper,
.u-msg {
  position: absolute;
  border-radius: 9px;
  background: #fcf8ed;
  color: var(--ink);
  box-shadow:
    0 3px 12px #36261430,
    0 0 0 1px #53351b20;
}
#universes button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border: 0;
  cursor: pointer;
  padding: 0 13px;
  min-height: 40px;
  color: var(--leaf);
  background: none;
  font: 650 13px var(--sans);
  white-space: nowrap;
  border-radius: 6px;
}
#universes button:hover:not([data-do="grow"]),
#universes [aria-expanded="true"] {
  background: #efe8d8;
}
#universes button[aria-pressed="true"],
#universes [data-do="grow"] {
  background: var(--leaf);
  color: #fff9eb;
}
#universes button:disabled {
  opacity: 0.46;
  cursor: default;
}
#universes .u-top,
#universes .u-bottom {
  position: absolute;
  left: var(--gap);
  right: var(--gap);
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 9px;
  pointer-events: none;
}
#universes .u-top {
  top: var(--gap);
}
#universes .u-bottom {
  bottom: var(--gap);
  justify-content: flex-start;
  align-items: end;
}
#universes :is(.u-top, .u-bottom) .u-paper {
  position: relative;
  display: flex;
  padding: 4px;
  align-items: center;
  pointer-events: auto;
}
#universes [data-do="worlds"] {
  padding: 2px 12px 2px 16px;
  gap: 19px;
  height: 50px;
  text-align: left;
  border-left: 1px solid var(--sep);
  border-radius: 0 7px 7px 0;
}
#universes [data-do="worlds"] small {
  display: block;
  color: var(--rust);
  text-transform: uppercase;
  letter-spacing: 1.55px;
  font: 700 9px var(--sans);
}
#universes strong,
#universes h2 {
  font: 650 22px/1.16 var(--display);
  letter-spacing: -0.4px;
  color: #37291e;
}
#universes .u-actions button + button,
#universes nav button + button {
  border-left: 1px solid var(--sep);
  border-radius: 0;
}
#universes .u-zoom {
  right: var(--gap);
  bottom: var(--gap);
  padding: 3px;
}
#universes .u-zoom button {
  font-size: 23px;
  width: 39px;
}
#universes input[type="range"] {
  accent-color: var(--leaf);
  cursor: pointer;
  margin: 0 9px;
  width: clamp(85px, 13vw, 200px);
}
#universes .u-controls label {
  display: flex;
  gap: 6px;
  align-items: center;
  padding-left: 10px;
  font: 600 12px var(--sans);
  color: #665b50;
}
#universes [type="number"] {
  font: 700 14px var(--sans);
  color: var(--rust);
  padding: 5px 2px;
  border: none;
  border-bottom: 1px solid var(--sep);
  width: 58px;
  background: none;
  text-align: center;
  appearance: textfield;
}
#universes input::-webkit-inner-spin-button {
  appearance: none;
}
#universes [data-do="dice"] {
  padding: 0 10px;
  margin-right: 5px;
}
#universes output {
  font: 650 13px var(--sans);
  color: var(--leaf);
  width: 44px;
}
#universes .u-panel {
  left: var(--gap);
  bottom: var(--u-base);
  width: min(330px, 100% - var(--gap) * 2);
  padding: 13px;
  max-height: calc(100% - var(--u-top) - var(--u-base));
  overflow: auto;
  overscroll-behavior: contain;
}
#universes :is(#u-places, #u-clock, #u-worlds) {
  bottom: auto;
  top: var(--u-top);
}
#universes :is(#u-places, #u-clock) {
  left: auto;
  right: var(--gap);
}
#universes #u-worlds {
  width: min(525px, 100% - var(--gap) * 2);
}
#universes header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 3px 6px;
}
#universes h2 {
  margin: 0;
  font-size: 25px;
}
#universes [data-do="hide"],
#universes [data-do="stop"],
#universes [data-do="cancel"] {
  font-size: 21px;
  padding: 0 11px;
}
#universes .u-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 5px;
}
#universes .u-panel :is(.u-grid, section) > button,
#universes .u-panel > button {
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
  white-space: normal;
  gap: 4px;
  width: 100%;
  padding: 10px;
  border: 1px solid #d6cbb780;
  margin-bottom: 3px;
}
#universes .u-panel small,
#universes p {
  font: 500 12.5px/1.42 var(--sans);
  color: #72634f;
}
#universes .u-panel button[aria-pressed="true"] small {
  color: #ede2c9;
}
#universes .u-panel b {
  font-size: 14px;
}
#universes p {
  margin: 8px 5px;
}
#universes .u-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 4px 0;
}
#universes #u-min {
  width: 95%;
  margin: 12px 3%;
}
#universes .u-msg,
#universes .u-follow,
#universes .u-tool,
#universes .u-link {
  display: flex;
  align-items: center;
  padding-left: 15px;
  left: 50%;
  bottom: var(--u-base);
  transform: translateX(-50%);
  width: max-content;
  max-width: calc(100% - 130px);
  font: 600 13px var(--sans);
}
#universes .u-msg {
  color: #fff6df;
  background: #203e34ed;
  pointer-events: none;
  text-align: center;
  max-width: min(480px, 100% - 30px);
  padding: 11px 16px;
  bottom: calc(var(--u-base) + 53px);
}
#universes .u-link {
  width: 480px;
  padding: 11px;
  border: none;
}
@media (max-width: 900px) {
  #universes {
    --u-base: calc(var(--gap) + 113px);
  }
  #universes .u-bottom {
    align-items: flex-start;
    flex-direction: column;
  }
  #universes .u-actions button {
    padding: 0 9px;
  }
  #universes [data-do="exit"] span {
    display: none;
  }
}
@media (max-width: 650px) {
  #universes {
    --u-top: 106px;
    --u-base: 119px;
  }
  #universes [data-do="exit"] span {
    display: inline;
    font-size: 12px;
  }
  #universes [data-do="worlds"] {
    gap: 7px;
    padding: 0 7px;
    height: 41px;
    flex: 1;
    justify-content: space-between;
  }
  #universes strong {
    font-size: 18px;
  }
  #universes [data-do="worlds"] small {
    font-size: 8px;
  }
  #universes .u-top {
    flex-direction: column;
    gap: 6px;
  }
  #universes .u-title {
    width: 100%;
  }
  #universes .u-top .u-actions {
    padding: 1px 3px;
  }
  #universes .u-actions button {
    min-height: 34px;
    font-size: 12px;
  }
  #universes .u-bottom {
    gap: 6px;
  }
  #universes .u-bottom button {
    padding: 0 10px;
    font-size: 12px;
  }
  #universes .u-bottom .u-controls {
    width: 100%;
  }
  #universes .u-controls label {
    padding-left: 4px;
    gap: 2px;
    font-size: 11px;
  }
  #universes [type="number"] {
    width: 51px;
    font-size: 13px;
  }
  #universes .u-controls [data-do="dice"] {
    padding: 0 6px;
    margin-right: 2px;
  }
  #universes .u-controls input[type="range"] {
    width: 0;
    min-width: 28px;
    flex: 1;
    margin: 0 6px;
  }
  #universes .u-controls output {
    font-size: 12px;
    width: 34px;
  }
  #universes .u-zoom {
    bottom: 65px;
  }
  #universes .u-follow,
  #universes .u-tool,
  #universes .u-link {
    left: var(--gap);
    transform: none;
    max-width: calc(100% - 75px);
  }
  #universes .u-panel {
    padding: 8px;
  }
  #universes .u-panel small {
    font-size: 11.5px;
  }
  #universes .u-grid button {
    padding: 8px;
  }
}
@media (max-height: 510px) {
  #universes .u-panel,
  #universes :is(#u-places, #u-clock, #u-worlds) {
    top: 8px;
    bottom: auto;
    max-height: calc(100% - 16px);
  }
}
@media (max-width: 375px) {
  #universes [data-do="exit"] span {
    display: none;
  }
}
`;function No(e,t,o,a){let i=new AbortController,r=i.signal,n={...Et(a),time:0,speed:1,playing:!matchMedia("(prefers-reduced-motion: reduce)").matches,growing:!1,windows:new Set,flocks:[],bread:0,nextGas:0};n.id==="luna"&&yt("luna",!0),e.innerHTML=fn(an());let s=x=>e.querySelector(x),u=x=>s('[data-do="'+x+'"]');s("style").textContent=un;let l=s(".u-view"),f=s(".u-city"),m=s(".u-motion"),p=s(".u-people"),R=f.getContext("2d",{alpha:!1}),w=m.getContext("2d"),P=tn(p),g={w:e.clientWidth,h:e.clientHeight},h={x:0,y:0,z:3},k=document.createElement("canvas").getContext("2d"),{zoom:c,constrain:v}=sn(l,h,g,n,r,{tap:pn,move:cn,release:dn,bark:Mt}),D=qt(t,o,se),S=s(".u-msg"),z=s(".u-follow"),y=s(".u-link"),E=s(".u-tool"),C=s("#u-progress"),M=s("#u-seed"),I=s("#u-min"),G=!0,d,j,b=[],A=0,$=0,H,ne=0,le=0,Y=0,oe=0,K=null,st=!0;function re(){!A&&!document.hidden&&!r.aborted&&(clearTimeout($),A=requestAnimationFrame(vn))}function se(){G=!0,re()}t.invalidate(se);function F(x,T=3300){clearTimeout(H),S.textContent=x,S.hidden=!1,H=setTimeout(()=>S.hidden=!0,T)}function He(){st=yt(wt(n),n.saved),st||F("Este navegador solo conserva los cambios durante la sesi\xF3n."),De(),se()}function De(){let{id:x,saved:T,playing:_,growing:V,rain:W,hunt:fe}=n;s("strong").textContent=je[x][0],M.value=n.seed,u("play").textContent=_?"Pausar":"Reproducir",u("speed").textContent=n.speed+"\xD7",u("rain").setAttribute("aria-pressed",W),u("sound").textContent=t.sound.enabled?"Silenciar":"Activar sonido",u("grow").textContent=V?"Detener":"Ver crecer",u("dog").textContent=T.dog?"Birote ya vive aqu\xED \u2713":"Adoptar a Birote",u("dog").disabled=T.dog,u("memory").disabled=!T.last,u("hunt").textContent=T.found.length===7?"Lluvia de birote":(fe?"Siguiente torta":"Buscar tortas")+" \xB7 "+T.found.length+"/7",u("ride").textContent=x==="rio"?"Pasear en lancha":x==="futuro"?"Tomar el monorriel":"Subir al tranv\xEDa",s("#u-saved").textContent=(st?"Se guarda en este navegador. ":"Solo en esta sesi\xF3n. ")+"Las jacarandas crecen durante 30 d\xEDas reales.";for(let ue of s("#u-worlds").querySelectorAll("button[data-do^='world:']"))ue.setAttribute("aria-pressed",ue.dataset.do==="world:"+x);lt()}function lt(){let x=Tt(n.minutes);s("#u-time").textContent!==x&&(s("#u-time").textContent=x,u("clock").querySelector("span").textContent=x,I.value=Math.floor(n.minutes));let T=Math.floor(n.progress);s("output").textContent!==T+"%"&&(s("output").textContent=T+"%",C.value=T)}function $e(x){K&&(s("#u-"+K).hidden=!0,u(K).setAttribute("aria-expanded","false")),K=K===x?null:x,K&&(s("#u-"+K).hidden=!1,u(K).setAttribute("aria-expanded","true"),S.hidden=!0,y.hidden=!0,Re())}function Ne(){n.following=null,z.hidden=!0}function Re(){n.tool=null,E.hidden=!0}function Xe(){n.saved=rn(n),n.hunt=!1,n.windows.clear(),n.nextGas=0,n.nextSong=0,n.nextChime=0,n.flocks=[],n.bread=0,n.vendor=null,oe=0,n.night=_e(n.minutes),n.growing=!1,Ne(),Re(),De(),se()}function he(x,T=h.z){Ne(),h.x=x[0],h.y=x[1],h.z=T,v(),oe=0,n.vendor=null,se()}function ft(){he(n.id==="rio"?Pt:n.id==="infinita"?[0,0]:n.id==="tianguis"?[-270,155]:Pe,ae(Math.min(g.h/223,g.w/318),1.95,5))}function Ye(x){let T=n.id;n.id=x,x==="futuro"||x==="luna"?n.minutes=1220:(T==="futuro"||T==="luna")&&_e(n.minutes)&&(n.minutes=970),n.progress=100,Xe(),(["infinita","origen","rio","tranvia","futuro"].includes(x)||["infinita","rio"].includes(T))&&ft(),F(je[x][1])}function we(x,T=!0){let _=V=>_e(V)?0:Math.floor(V/30)+(V>=1030||V<480?60:0);_(x)!==_(n.minutes)&&(G=!0),n.minutes=x,n.night=_e(x),lt(),T&&re()}function Je(x){(n.id==="infinita"||n.id==="origen")&&(x.id<4||x===ie)&&Ye("tianguis"),n.progress<15&&(n.progress=100,se()),he(Ie(x,n).p,Math.max(5,h.z)),n.following=x,z.hidden=!1,n.playing||F("La ciudad est\xE1 en pausa. Pulsa Reproducir en el reloj."),re()}function Mt(){for(let x=0;x<3;x++)t.sound.note(340+x*30,.21,.24,-.5+x*.4,x*.24,98);F("\xA1Guau, guau! Ya despertaste a los perros.")}function cn(x){x||Ne(),n.vendor=null,oe=0,y.hidden=!0,K&&$e(null),Y=performance.now()+120,re()}function dn(){Y=0,re()}function kt(){if(n.saved.found.length===7){n.bread=n.time+11,n.hunt=!1,F("\xA1Lluvia de birote!"),re();return}n.hunt=!0;let x=it.findIndex((V,W)=>!n.saved.found.includes(W)),[T,_]=it[x];he([T+20,_+12],3.35),F("Busca el birote con salsa y t\xF3calo. Llevas "+n.saved.found.length+" de 7.")}function pn(x){if(K){$e(null);return}if(!j)return;y.hidden=!0;let T=Ve(k,j.hits,...x,Math.max(2,8/h.z),n.tool==="roof"),{saved:_}=n;if(n.tool){if(n.tool==="roof"){if(T?.kind!=="house"){F("Elige una casa o un edificio sin monumento.");return}_.roofs.includes(T.o.id)||_.roofs.push(T.o.id),F("\xA1Azotea lista para la fiesta!")}else{if(T){F("Elige una banqueta o plaza libre.");return}n.tool==="bike"&&(_.items=_.items.filter(W=>W.kind!=="bike")),_.items.push({p:x,kind:n.tool,day:Ze()}),F(n.tool==="bike"?"Bici estacionada.":"Tu jacaranda ya ech\xF3 ra\xEDces.")}_.last=x,Re(),He();return}let V=b.findLast(W=>U(x,W.p)<Math.max(3,(W.kind==="person"?8:14)/h.z));if(V?.kind==="torta")_.found.push(V.i),He(),_.found.length===7?kt():F("\xA1Con todo! "+_.found.length+"/7 \xB7 Ve a Gui\xF1os para la siguiente pista.");else if(V?.kind==="person")Je(V.person);else if(V?.kind==="vendor")F("\xA1Tejuino con nieve de lim\xF3n y sal!");else if(T?.kind==="tank")n.flocks.push({p:x,t:n.time}),t.sound.note(720,.27,.18,0,0,1410),F("\xA1Volaron las palomas!"),re();else if(T?.kind==="house")if(n.night){let W=T.o.id;n.windows.has(W)?n.windows.delete(W):n.windows.add(W),se()}else F(ee[T.o.district][2]+" \xB7 "+Math.round(T.h)+" m. Vuelve de noche para encender las ventanas.");else T?.key==="cathedral"?t.sound.bell(0):n.following&&Ne()}async function hn(){let x=location.href.split("#")[0]+It(n,h);try{await navigator.clipboard.writeText(x),F("Enlace copiado con mundo, semilla, hora y encuadre.")}catch{y.value=x,y.hidden=!1,y.focus(),y.select()}}function mn(x){let[T,_]=x.split(":");if(["worlds","places","clock","garden","people","secrets"].includes(T)){$e(T);return}switch(["play","speed","day","night","rain","sound"].includes(T)||$e(null),T){case"exit":e.close();return;case"world":Ye(_);break;case"area":he(ee[_][1],3),F(ee[_][2]);break;case"fit":ft();break;case"plus":c(1.3);break;case"minus":c(1/1.3);break;case"stop":Ne();break;case"cancel":Re();break;case"share":hn();break;case"play":n.playing=!n.playing,ne=0;break;case"speed":n.speed=n.speed===1?10:n.speed===10?60:1;break;case"day":we(780);break;case"night":we(1230);break;case"rain":n.rain=!n.rain,se();break;case"sound":t.sound.toggleSound(),n.nextGas=0,n.nextSong=0,n.nextChime=0;break;case"dice":n.seed=(n.seed+1+Math.floor(Math.random()*999999))%1e6,Xe();break;case"grow":!n.growing&&n.progress>=100&&(n.progress=0),n.growing=!n.growing,se();break;case"tree":case"bike":case"roof":Re(),n.tool=T,E.hidden=!1,E.querySelector("span").textContent={tree:"Toca el suelo para plantar",bike:"Elige d\xF3nde dejar la bici",roof:"Toca una azotea para decorarla"}[T];break;case"memory":n.saved.last&&he(n.saved.last,6);break;case"dog":n.saved.dog=!0,He(),Mt(),F("Birote va contigo a todas partes.");break;case"follow":Je(We[Number(_)]);break;case"gas":Je(ie);break;case"ride":at(n.id)===ie&&Ye("tranvia"),Je(at(n.id));break;case"hunt":case"music":case"game":case"ghost":{if((n.id==="infinita"||n.id==="origen")&&Ye("tianguis"),T==="hunt"){kt();break}n.rain=!1,n.progress=100,n.speed=1,T==="music"&&(we(1080),he([-258,195],6),F("\xA1Que empiecen los sones!")),T==="game"&&(we(1260),he(q(t.scene.metroPlaces.jalisco.point),3.7),F("\xA1Se acab\xF3 el partido!")),T==="ghost"&&(we(0),he(de,6),F("Bel\xE9n a medianoche. \xBFViste qui\xE9n anda ah\xED?"));break}}De(),re()}e.addEventListener("cancel",x=>{(K||n.tool)&&(x.preventDefault(),$e(null),Re())},{signal:r}),e.addEventListener("click",x=>{let T=x.target.closest("[data-do]");T&&mn(T.dataset.do)},{signal:r}),M.onchange=()=>{n.seed=ae(Math.floor(Number(M.value)||0),0,999999),Xe()},I.oninput=()=>we(Number(I.value)),C.oninput=()=>{n.growing=!1,n.progress=Number(C.value),De(),se()};function St(){g.w=e.clientWidth,g.h=e.clientHeight,g.dpr=Math.min(devicePixelRatio,1.75,Math.sqrt(32e5/(g.w*g.h)));for(let x of[p,m])x.width=Math.ceil(g.w*g.dpr),x.height=Math.ceil(g.h*g.dpr),x.style.width=g.w+"px",x.style.height=g.h+"px";v(),se()}function gn(x){let{w:T,h:_,dpr:V}=g,W=n.growing||Y>x,fe=Math.ceil(T*1.24),ue=Math.ceil(_*1.24),me=W?Math.min(1,V):V,Me=fe/h.z,ke=ue/h.z,Q=h.x-Me/2,Z=h.y-ke/2;(f.width!==Math.round(fe*me)||f.height!==Math.round(ue*me))&&(f.width=Math.round(fe*me),f.height=Math.round(ue*me),f.style.width=fe+"px",f.style.height=ue+"px");let Se=f.width/Me,Ke=f.height/ke;R.setTransform(Se,0,0,Ke,-Q*Se,-Z*Ke),d={left:Q,top:Z,width:Me,height:ke,z:h.z,preview:W},G=!1;let ut=D([Q,Z,Q+Me,Z+ke],n);j=Yt(R,d,ut,n,W),j.people=Zt(j.routes,n.seed),le=x}function vn(x){if(A=0,document.hidden||r.aborted||!e.open)return;let T=ne?ae((x-ne)/1e3,0,.16):0;ne=x;let{w:_,h:V,dpr:W}=g,fe=n.playing;if((fe||n.flocks.length||n.bread>n.time)&&(n.time+=T,n.flocks=n.flocks.filter(Q=>n.time-Q.t<3)),fe&&(we((n.minutes+T*n.speed)%1440,!1),oe+=T,oe>15&&!n.vendor&&!n.following&&j&&n.progress>80)){let Q=j.routes.map(Z=>Z.a).find(Z=>U(Z,[h.x,h.y])<Math.min(_,V)*.28/h.z);Q&&(n.vendor=Q,F("Lleg\xF3 el tejuino a la esquina. Busca el carrito amarillo."))}if(n.growing&&(n.progress=Math.min(100,n.progress+T*8.333),n.progress>=100&&(n.growing=!1,De()),(!n.growing||x-le>85)&&(G=!0),lt()),n.following){let{p:Q,action:Z}=Ie(n.following,n);[h.x,h.y]=Q;let Se=n.following.name+(n.following.area?" \xB7 "+n.following.job+" en "+n.following.area:"")+" \xB7 "+Z;z.firstChild.textContent!==Se&&(z.firstChild.textContent=Se),n.following.id===0&&!n.rain&&n.minutes>=480&&n.minutes<1080&&!n.saved.cafe&&(n.saved.cafe=!0,He(),F("\xA1Lupita inaugur\xF3 su caf\xE9 en la plaza!"))}let ue=Y>x;if(d){let{left:Q,top:Z,width:Se,height:Ke,z:ut,preview:bn}=d;(h.x-_/(2*h.z)<Q||h.y-V/(2*h.z)<Z||h.x+_/(2*h.z)>Q+Se||h.y+V/(2*h.z)>Z+Ke||!ue&&(ut!==h.z||bn&&!n.growing))&&(G=!0)}G&&gn(x),f.style.transform="translate3d("+(_/2+(d.left-h.x)*h.z)+"px,"+(V/2+(d.top-h.y)*h.z)+"px,0) scale("+h.z/d.z+")";let me=[h.x,h.y],Me=Ge(me),ke=n.id==="infinita"?"Sin fin":U(me,de)<180?"Bel\xE9n":U(me,q(t.scene.metroPlaces.jalisco.point))<200?"Estadio Jalisco":Me==="periferia"&&U(me,ee.periferia[1])>990?"Periferia":ee[Me][0];u("places").lastChild.textContent!==ke&&(u("places").lastChild.textContent=ke),w.setTransform(1,0,0,1,0,0),w.clearRect(0,0,m.width,m.height),j.pick=k,w.setTransform(W,0,0,W,0,0),b=en(w,P,n,h,g,j,t),w.setTransform(1,0,0,1,0,0),ue?re():(fe||n.growing||n.flocks.length||n.time<n.bread)&&($=setTimeout(re,22))}if(document.addEventListener("visibilitychange",()=>{ne=0,re()},{signal:r}),Xe(),St(),n.camera){let[x,T,_]=n.camera;he([x,T],_)}else ft();let jt=new ResizeObserver(St);return jt.observe(e),l.focus({preventScroll:!0}),F(je[n.id][1]),()=>{i.abort(),cancelAnimationFrame(A),clearTimeout($),clearTimeout(H),jt.disconnect(),P.dispose();for(let x of[f,m,p])x.width=x.height=1}}export{Cn as loadAtlas,No as start};
