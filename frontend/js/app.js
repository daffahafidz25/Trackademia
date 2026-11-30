/* Trackademia · UI (diport dari Prototype v7). Data & penyimpanan lewat js/api.js */
let SUBJ={},tasks=[],R={auto:{72:true,24:true,6:true},cus:[],time:'07:00',app:true,browser:false},draftR,N=[],ME={name:'',major:''};
const LV=['Mudah','Sedang','Sulit'],MON=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const day=(d,h,m)=>{const x=new Date();x.setDate(x.getDate()+d);x.setHours(h,m||0,0,0);return x.getTime()};
let uf={s:'all',l:'all',d:999},tf={s:'all',l:'all',o:'dl',h:false};
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pct=t=>t.subs.length?Math.round(t.subs.filter(x=>x.d).length/t.subs.length*100):0;
const stat=t=>{const p=pct(t);return p===100?'Selesai':p===0?'Belum mulai':'Sedang dikerjakan'};
const fmt=ts=>{const d=new Date(ts);return d.getDate()+' '+MON[d.getMonth()]+', '+String(d.getHours()).padStart(2,'0')+'.'+String(d.getMinutes()).padStart(2,'0')};
const left=ts=>{const h=Math.round((ts-Date.now())/36e5);return h<0?['Terlambat '+Math.ceil(-h/24)+' hari',1]:h<24?['Sisa '+h+' jam',0]:['Sisa '+Math.round(h/24)+' hari',0]};
const offs=()=>[...Object.entries(R.auto).filter(e=>e[1]).map(e=>+e[0]),...R.cus.map(c=>c.h)].sort((a,b)=>b-a);
const lab=h=>h>=24&&h%24===0?'H-'+h/24:h+' jam';
const bar=t=>{const p=pct(t);return `<div class="pg"><div class="pgh"><span>${stat(t)}</span><span class="num">${p}%</span></div><div class="track" role="progressbar" aria-valuenow="${p}" aria-valuemin="0" aria-valuemax="100"><div class="fill ${p===100?'full':''}" style="width:${p}%"></div></div></div>`};
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.k);toast.k=setTimeout(()=>t.classList.remove('on'),2200)};
const addN=(i,c,m)=>{const n={i,c,m,w:'Baru saja',u:1};N.unshift(n);API.addNotif(n).then(r=>{if(r&&r.id!=null)n.id=r.id}).catch(()=>{})};
const subjOpts=sel=>{if(!sel.options.length)sel.innerHTML='<option value="all">Semua mata kuliah</option>'+Object.keys(SUBJ).map(k=>`<option>${k}</option>`).join('')};

function render(){
 const done=tasks.filter(t=>pct(t)===100).length,open=tasks.length-done,late=tasks.filter(t=>pct(t)<100&&t.dl<Date.now()).length,pc=tasks.length?Math.round(done/tasks.length*100):0;
 $('#navCount').textContent=open;
 $('#sub').innerHTML=`<span class="num">${open}</span> tugas belum selesai, <span class="num">${late}</span> terlambat.`;
 $('#sub2').innerHTML=`<span class="num">${open}</span> tugas aktif dari <span class="num">${tasks.length}</span> tugas`;
 $('#dp').textContent=pc+'%';$('#arc').setAttribute('stroke-dasharray',`${377*pc/100} 377`);
 $('#lDone').textContent=done;$('#lOpen').textContent=open;$('#lLate').textContent=late;
 const cnt={};Object.keys(SUBJ).forEach(k=>cnt[k]=tasks.filter(t=>t.s===k&&pct(t)<100).length);const mx=Math.max(...Object.values(cnt),1);
 $('#bars').innerHTML=Object.keys(SUBJ).map(k=>`<div class="br"><span>${k}</span><div class="tk" role="img" aria-label="${cnt[k]} tugas"><i style="width:${cnt[k]/mx*100}%;background:${SUBJ[k]}"></i></div><span class="num" style="font-weight:600;text-align:right">${cnt[k]}</span></div>`).join('');
 subjOpts($('#uS'));subjOpts($('#fS'));
 const o=offs(),a=tasks.filter(t=>pct(t)<100&&(uf.s==='all'||t.s===uf.s)&&(uf.l==='all'||t.lv==uf.l)&&(t.dl-Date.now())/864e5<=uf.d).sort((x,y)=>x.dl-y.dl);
 $('#urg').innerHTML=a.length?a.map(t=>{const r=left(t.dl),nx=t.rm?o.map(h=>t.dl-h*36e5).filter(x=>x>Date.now())[0]:null;return `<button class="u ${r[1]?'late':''}" type="button" data-id="${t.id}"><span class="st" style="background:${SUBJ[t.s]}"></span><span><small>${t.s}</small><b>${esc(t.t)}<span class="chip l${t.lv}">${LV[t.lv]}</span></b><span class="rm">🔔 ${!t.rm?'Pengingat nonaktif':nx?'Pengingat berikutnya '+fmt(nx):'Tidak ada pengingat tersisa'}</span></span><span class="r"><span class="num">${fmt(t.dl)}</span><small>${r[0]} · <span class="num">${pct(t)}%</span></small></span></button>`}).join(''):'<div class="empty">Tidak ada tugas yang cocok dengan filter.</div>';
 const un=N.filter(n=>n.u).length;$('#bell').textContent=un;$('#bell').style.display=un?'grid':'none';$('#nSub').innerHTML=`<span class="num">${un}</span> belum dibaca`;
 $('#nl').innerHTML=N.length?N.map((n,i)=>`<div class="n ${n.u?'un':''}"><span class="ic" style="--c:${n.c}">${n.i}</span><div><p>${esc(n.m)}</p><small>${n.w}</small></div>${n.u?'<span class="dot" title="Belum dibaca"></span>':`<button class="x" data-i="${i}" aria-label="Hapus notifikasi">✕</button>`}</div>`).join(''):'<div class="empty">Semua beres. Notifikasi baru muncul di sini.</div>';
 let b=tasks.filter(t=>(tf.s==='all'||t.s===tf.s)&&(tf.l==='all'||t.lv==tf.l)&&!(tf.h&&pct(t)===100));
 b.sort((x,y)=>tf.o==='dl'?x.dl-y.dl:tf.o==='lv'?y.lv-x.lv||x.dl-y.dl:pct(x)-pct(y));
 $('#list').innerHTML=b.length?b.map(t=>{const r=left(t.dl),p=pct(t),c=SUBJ[t.s];return `<button class="row" type="button" data-id="${t.id}"><span class="stripe" style="background:${c}"></span><span><span class="mk"><i style="background:${c}"></i>${esc(t.s)}</span><span class="tt ${p===100?'done':''}">${esc(t.t)}</span>${t.files.length?`<span class="mk" style="margin-top:4px">📎 ${t.files.length} lampiran</span>`:''}</span><span><span class="chip l${t.lv}" style="margin:0">${LV[t.lv]}</span></span><span class="dl ${r[1]&&p<100?'late':''}"><span class="num">${fmt(t.dl)}</span><small>${p===100?'Selesai':r[0]}</small></span>${bar(t)}</button>`}).join(''):'<div class="empty"><strong>Tidak ada tugas yang cocok.</strong><br>Ubah filter atau tambah tugas baru.</div>';


}

/* routing */
let curRoute='beranda';
function route(){const h=location.hash.slice(1),v=h==='tugas'?'tugas':h==='timer'?'timer':'beranda';
 const wasTimer=curRoute==='timer';curRoute=v;
 document.body.classList.toggle('on-timer-page',v==='timer');
 $$('.view').forEach(e=>e.classList.toggle('on',e.id==='v-'+v));
 $$('.nav[data-r]').forEach(e=>{const on=e.dataset.r===v&&h!=='notif';e.classList.toggle('on',on);on?e.setAttribute('aria-current','page'):e.removeAttribute('aria-current')});
 if(v==='timer'){$('#ft').hidden=true}
 else if(wasTimer&&typeof ftActive==='function'&&ftActive()){$('#ft').hidden=false;FT.mini=false;ftView()}
 if(h==='notif')$('#notif').scrollIntoView({behavior:'smooth',block:'center'});else window.scrollTo(0,0)}
addEventListener('hashchange',route);
$$('.soon').forEach(b=>b.onclick=()=>toast('Halaman ini belum tersedia'));
$('#logoutBtn').onclick=()=>toast('Sesi '+(ME.name||'kamu')+' aktif');

/* task drawer: read-only preview first, then CTA "Edit detail" */
let draft,isNew,lastF,cur;
const fileRow=(x,i)=>`<div class="file"><b>${esc((x.n.split('.').pop()||'').toUpperCase().slice(0,4))}</b><span>${esc(x.n)}</span><small class="num">${x.z}</small><button class="x" type="button" data-rf="${i}" aria-label="Hapus ${esc(x.n)}">✕</button></div>`;
function drawBody(){const d=draft,p=pct(d);
 $('#db').innerHTML=`<label class="f"><span>Judul tugas</span><input type="text" id="dTi" value="${esc(d.t)}" placeholder="Contoh: Revisi laporan praktikum"></label>
 <div class="g2"><label class="f"><span>Mata kuliah</span><select id="dS">${Object.keys(SUBJ).map(k=>`<option ${k===d.s?'selected':''}>${k}</option>`).join('')}</select></label><label class="f"><span>Tingkat kesulitan</span><select id="dL">${LV.map((l,i)=>`<option value="${i}" ${i===d.lv?'selected':''}>${l}</option>`).join('')}</select></label></div>
 <label class="f"><span>Deadline</span><input type="datetime-local" id="dD" class="num" value="${new Date(d.dl-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,16)}"></label>
 <div><div class="sec">Pengingat</div><div class="opt"><div><b>Ingatkan saya</b><small>${d.rm?offs().map(lab).join(', ')+' sebelum deadline':'Tidak ada pengingat untuk tugas ini'}</small></div><button class="tg" type="button" id="editRm">Ubah</button><input class="sw" type="checkbox" id="dRm" ${d.rm?'checked':''} aria-label="Aktifkan pengingat"></div></div>
 <div><div class="sec">Progres</div><div class="st2"><span class="big num">${p}%</span><div style="flex:1">${bar(d)}</div></div></div>
 <div><div class="sec">Sub-tugas <span class="num">(${d.subs.filter(x=>x.d).length}/${d.subs.length})</span></div>
  <div id="subs">${d.subs.map((x,i)=>`<div class="sub-i"><input type="checkbox" data-i="${i}" id="sb${i}" ${x.d?'checked':''}><span><label for="sb${i}" style="cursor:pointer">${esc(x.t)}</label></span><button class="x" type="button" data-rm="${i}" aria-label="Hapus sub-tugas ${esc(x.t)}">✕</button></div>`).join('')||'<p style="color:var(--mute);padding:6px 0">Belum ada sub-tugas. Tambahkan langkah pertamamu.</p>'}</div>
  <div class="add"><input type="text" id="newSub" placeholder="Contoh: Cari referensi" aria-label="Sub-tugas baru"><button class="btn ghost" type="button" id="addSub">Tambah</button></div></div>
 <div><div class="sec">Lampiran</div><div class="drop" id="drop"><div style="font-size:22px">⬆</div>Tarik file ke sini atau <u id="pick" tabindex="0" role="button">pilih dari perangkat</u><br><small>PDF, DOCX, atau gambar</small><input type="file" id="fi" class="vh" multiple accept=".pdf,.docx,image/*"></div><div id="files">${d.files.map(fileRow).join('')}</div></div>`;
 wire()}
const sync=()=>{draft.t=$('#dTi').value;draft.s=$('#dS').value;draft.lv=+$('#dL').value;draft.rm=$('#dRm').checked;const v=$('#dD').value;if(v)draft.dl=new Date(v).getTime()};
function wire(){
 $('#subs').onchange=e=>{const i=e.target.dataset.i;if(i!=null){sync();draft.subs[i].d=e.target.checked;drawBody();$('#sb'+i).focus()}};
 $('#subs').onclick=e=>{const r=e.target.dataset.rm;if(r!=null){sync();draft.subs.splice(r,1);drawBody()}};
 const add=()=>{const v=$('#newSub').value.trim();if(!v)return;sync();draft.subs.push({t:v,d:false});drawBody();$('#newSub').focus()};
 $('#addSub').onclick=add;$('#newSub').onkeydown=e=>{if(e.key==='Enter')add()};
 $('#dRm').onchange=()=>{sync();drawBody()};$('#editRm').onclick=openR;
 const dz=$('#drop'),fi=$('#fi'),take=fl=>{sync();[...fl].forEach(x=>draft.files.push({n:x.name,z:x.size>1e6?(x.size/1e6).toFixed(1)+' MB':Math.max(1,Math.round(x.size/1e3))+' KB',f:x}));draft.newF=(draft.newF||0)+fl.length;drawBody()};
 ['dragenter','dragover'].forEach(n=>dz.addEventListener(n,e=>{e.preventDefault();dz.classList.add('over')}));
 ['dragleave','drop'].forEach(n=>dz.addEventListener(n,e=>{e.preventDefault();dz.classList.remove('over')}));
 dz.addEventListener('drop',e=>take(e.dataTransfer.files));
 $('#pick').onclick=()=>fi.click();$('#pick').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fi.click()}};fi.onchange=()=>take(fi.files);
 $('#files').onclick=e=>{const r=e.target.dataset.rf;if(r!=null){sync();draft.files.splice(r,1);drawBody()}}}
function openT(t){lastF=document.activeElement;isNew=!t;draft=t?JSON.parse(JSON.stringify(t)):{id:null,t:'',s:Object.keys(SUBJ)[0],lv:1,dl:day(7,23,59),rm:true,subs:[],files:[]};
 $('#dT').textContent='Tugas baru';$('#drawer').classList.add('on');$('#scrim').classList.add('on');if(isNew){setFoot('edit');drawBody();$('#dTi').focus()}else{viewT(t);$('#edit').focus()}}
const closeT=()=>{$('#drawer').classList.remove('on');$('#scrim').classList.remove('on');lastF&&lastF.focus()};
$('#save').onclick=async()=>{sync();if(!draft.t.trim()){$('#dTi').focus();$('#dTi').style.borderColor='#E11D48';$('#dTi').placeholder='Judul tugas wajib diisi';return}
 const i=tasks.findIndex(t=>t.id===draft.id),was=i<0?-1:pct(tasks[i]),nf=draft.newF||0;delete draft.newF;
 try{draft=await API.saveTask(draft,i<0?null:tasks[i])}catch(e){draft.newF=nf;return toast('Gagal menyimpan: '+e.message)}
 i<0?tasks.push(draft):tasks[i]=draft;
 if(i<0)addN('➕','#2563EB',`Tugas "${draft.t}" ditambahkan.`+(draft.rm?' Pengingat dijadwalkan.':''));
 if(pct(draft)===100&&was!==100)addN('✓','#10B981',`${draft.t} selesai. Kerja bagus!`);
 if(nf)addN('📎','#7C3AED',`${nf} file dilampirkan ke ${draft.t}.`);
 render();viewT(tasks.find(t=>t.id===draft.id));toast('Tugas disimpan')};
$('#del').onclick=async()=>{try{await API.deleteTask(draft.id)}catch(e){return toast('Gagal menghapus: '+e.message)}tasks=tasks.filter(t=>t.id!==draft.id);closeT();render();toast('Tugas dihapus')};
$('#close').onclick=$('#scrim').onclick=closeT;$('#cancel').onclick=()=>isNew?closeT():viewT(cur);$('#edit').onclick=editT;
$$('[data-new]').forEach(b=>b.onclick=()=>openT());
document.addEventListener('click',e=>{const r=e.target.closest('.row,.u,[data-id]');if(r&&r.dataset.id)openT(tasks.find(t=>t.id==r.dataset.id))});

/* detail view (read-only) + edit mode */
function setFoot(m){$('#del').hidden=m==='edit'&&isNew;$('#edit').hidden=m!=='view';$('#cancel').hidden=$('#save').hidden=m!=='edit'}
function viewT(t){cur=t;draft=JSON.parse(JSON.stringify(t));isNew=false;$('#dT').textContent='Detail tugas';setFoot('view');const p=pct(t),r=left(t.dl),dn=t.subs.filter(x=>x.d).length,o=offs();
$('#db').innerHTML=`<div><span class="mk"><i style="background:${SUBJ[t.s]}"></i>${esc(t.s)}</span><h2 style="font-size:22px;line-height:1.25;margin-top:4px">${esc(t.t)}</h2><div style="margin-top:8px"><span class="chip l${t.lv}" style="margin:0">${LV[t.lv]}</span></div></div>
<div class="g2"><div class="st2" style="display:block"><div class="sec" style="margin:0">Deadline</div><div class="num" style="font-weight:600">${fmt(t.dl)}</div><small style="${r[1]&&p<100?'color:var(--late);font-weight:700':'color:var(--mute)'}">${p===100?'Selesai':r[0]}</small></div><div class="st2" style="display:block"><div class="sec" style="margin:0">Pengingat</div><div style="font-weight:600">${t.rm?'Aktif':'Nonaktif'}</div><small style="color:var(--mute)">${t.rm?o.map(lab).join(', ')+' sebelum deadline':'Tidak ada pengingat'}</small></div></div>
<div><div class="sec">Progres</div><div class="st2"><span class="big num">${p}%</span><div style="flex:1">${bar(t)}</div></div></div>
<div><div class="sec">Sub-tugas <span class="num">(${dn}/${t.subs.length})</span></div>${t.subs.length?t.subs.map(x=>`<div class="sub-i"><span aria-hidden="true" style="flex:none">${x.d?'☑':'☐'}</span><span class="vh">${x.d?'Selesai: ':'Belum: '}</span><span style="${x.d?'color:var(--mute);text-decoration:line-through':''}">${esc(x.t)}</span></div>`).join(''):`<p class="sub">Belum ada sub-tugas.</p>`}</div>
<div><div class="sec">Lampiran</div>${t.files.length?t.files.map(x=>`<div class="file"><b>${esc((x.n.split('.').pop()||'').toUpperCase().slice(0,4))}</b><span>${esc(x.n)}</span><small class="num">${x.z}</small></div>`).join(''):`<p class="sub">Belum ada lampiran.</p>`}</div>`}
function editT(){draft=JSON.parse(JSON.stringify(cur));isNew=false;$('#dT').textContent='Edit detail tugas';setFoot('edit');drawBody();$('#dTi').focus()}

/* reminder modal: read-only preview first, then CTA "Edit detail" */
function setRFoot(m){$('#rEdit').hidden=m!=='view';$('#rcn').hidden=$('#rsv').hidden=m!=='edit'}
function viewR(){
 $('#drT').textContent='Detail pengingat';setRFoot('view');
 const autoOn=[[72,'H-3','3 hari sebelum deadline'],[24,'H-1','1 hari sebelum deadline'],[6,'6 jam','6 jam sebelum deadline']].filter(([h])=>R.auto[h]);
 const allSched=[...autoOn.map(([,a,b])=>({t:a,d:b})),...R.cus.map(c=>({t:lab(c.h),d:lab(c.h)+' sebelum deadline'}))];
 const channels=[R.app?'Di dalam aplikasi':null,R.browser?'Notifikasi browser':null].filter(Boolean);
 $('#drBody').innerHTML=`
  <div class="g2">
   <div class="st2" style="display:block"><div class="sec" style="margin:0">Jadwal aktif</div><div class="num" style="font-weight:700;font-size:18px;margin-top:2px">${allSched.length} pengingat</div><small style="color:var(--mute)">${allSched.length?allSched.map(x=>x.t).join(', '):'Tidak ada jadwal aktif'}</small></div>
   <div class="st2" style="display:block"><div class="sec" style="margin:0">Ringkasan harian</div><div class="num" style="font-weight:700;font-size:18px;margin-top:2px">${esc(R.time)}</div><small style="color:var(--mute)">Kirim daftar tugas harian</small></div>
  </div>
  <div><div class="sec">Pengingat sebelum deadline</div>${allSched.length?allSched.map(x=>`<div class="opt" style="margin-bottom:6px"><div><b>${esc(x.t)}</b><small>${esc(x.d)}</small></div><span class="chip l0" style="margin:0">Aktif</span></div>`).join(''):'<p class="sub">Belum ada pengingat yang diaktifkan.</p>'}</div>
  <div><div class="sec">Saluran notifikasi</div><div class="opt" style="margin-bottom:0"><div><b>${channels.length?channels.join(' & '):'Tidak ada saluran aktif'}</b><small>${R.browser?'Muncul di aplikasi & notifikasi browser':'Muncul di panel notifikasi aplikasi'}</small></div></div></div>
  <p style="font-size:12px;color:var(--mute)">Pengaturan ini berlaku otomatis untuk semua tugas yang pengingatnya aktif.</p>`;
}
function drawR(){
 $('#drT').textContent='Edit detail pengingat';setRFoot('edit');
 $('#drBody').innerHTML=`
  <div><div class="sec">Pengingat otomatis sebelum deadline</div><div id="auto">${[[72,'H-3','3 hari sebelum deadline'],[24,'H-1','1 hari sebelum deadline'],[6,'6 jam','6 jam sebelum deadline']].map(([h,a,b])=>`<label class="opt"><div><b>${a}</b><small>${b}</small></div><input class="sw" type="checkbox" data-h="${h}" ${draftR.auto[h]?'checked':''} aria-label="Pengingat ${a}"></label>`).join('')}</div></div>
  <div><div class="sec">Pengingat kustom</div><div id="cus">${draftR.cus.map((c,i)=>`<div class="opt"><div><b>${lab(c.h)} sebelum deadline</b></div><button class="x" data-r="${i}" aria-label="Hapus pengingat ${lab(c.h)}">✕</button></div>`).join('')}</div><div class="add"><input type="number" id="cn" min="1" max="99" value="2" aria-label="Jumlah"><select id="cu" aria-label="Satuan"><option value="1">jam</option><option value="24">hari</option></select><span>sebelum deadline</span><button class="btn ghost" id="addC" type="button">Tambah</button></div></div>
  <div><div class="sec">Jam spesifik</div><div class="opt"><div><b>Ringkasan harian</b><small>Daftar tugas hari ini dikirim pada jam ini</small></div><input type="time" id="tm" class="num" value="${esc(draftR.time)}"></div></div>
  <div><div class="sec">Kirim lewat</div><div class="opt"><div><b>Di dalam aplikasi</b><small>Muncul di panel notifikasi</small></div><input class="sw" type="checkbox" id="ap" ${draftR.app?'checked':''} aria-label="Notifikasi di aplikasi"></div><div class="opt"><div><b>Notifikasi browser</b><small>Tetap muncul saat tab ditutup</small></div><input class="sw" type="checkbox" id="bw" ${draftR.browser?'checked':''} aria-label="Notifikasi browser"></div></div>
  <p style="font-size:12px;color:var(--mute)">Berlaku sebagai default untuk semua tugas yang pengingatnya aktif.</p>`;
 $('#auto').onchange=e=>{draftR.auto[e.target.dataset.h]=e.target.checked};
 $('#cus').onclick=e=>{const r=e.target.dataset.r;if(r!=null){draftR.cus.splice(r,1);drawR()}};
 $('#addC').onclick=()=>{const h=Math.max(1,+$('#cn').value||1)*+$('#cu').value;if(!draftR.cus.some(c=>c.h===h))draftR.cus.push({h});drawR()};
 $('#tm').onchange=e=>draftR.time=e.target.value;
 $('#ap').onchange=e=>draftR.app=e.target.checked;
 $('#bw').onchange=async e=>{if(e.target.checked){try{if(await Notification.requestPermission()!=='granted'){e.target.checked=false;draftR.browser=false;toast('Izin notifikasi browser ditolak');return}}catch(_){e.target.checked=false;draftR.browser=false;toast('Browser ini tidak mendukung notifikasi');return}}draftR.browser=e.target.checked};
}
function editR(){draftR=JSON.parse(JSON.stringify(R));drawR();$('#rcl').focus()}
function openR(){lastF=document.activeElement;viewR();$('#dr').classList.add('on');$('#scrim2').classList.add('on');$('#rEdit').focus()}
const closeR=()=>{$('#dr').classList.remove('on');$('#scrim2').classList.remove('on');lastF&&lastF.focus()};
$$('[data-rm]').forEach(b=>b.onclick=openR);
$('#rEdit').onclick=editR;
$('#rcl').onclick=$('#scrim2').onclick=closeR;
$('#rcn').onclick=()=>{viewR();$('#rEdit').focus()};
$('#rsv').onclick=async()=>{try{await API.saveReminders(draftR)}catch(e){return toast('Gagal menyimpan: '+e.message)}R=draftR;if($('#drawer').classList.contains('on')){if($('#edit').hidden){sync();drawBody()}else viewT(cur)}render();viewR();$('#rEdit').focus();toast('Pengingat disimpan')};

/* a11y: Esc + focus trap on topmost drawer */
document.addEventListener('keydown',e=>{const o=$$('.drawer.on');if(!o.length||!$('#tdMod').hidden)return;const d=o[o.length-1];
 if(e.key==='Escape')d.id==='dr'?closeR():closeT();
 if(e.key==='Tab'){const q=[...d.querySelectorAll('button,input,select,[tabindex="0"]')].filter(x=>x.offsetParent!==null&&!x.classList.contains('vh')),a=q[0],z=q[q.length-1];if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}}});

/* filters, notifications, theme */
$('#uS').onchange=e=>{uf.s=e.target.value;render()};$('#uD').onchange=e=>{uf.d=+e.target.value;render()};
$('#fS').onchange=e=>{tf.s=e.target.value;render()};$('#fO').onchange=e=>{tf.o=e.target.value;render()};$('#fH').onchange=e=>{tf.h=e.target.checked;render()};
const seg=(id,f)=>$(id).onclick=e=>{const b=e.target.closest('button');if(!b)return;f.l=b.dataset.v;[...$(id).children].forEach(x=>x.setAttribute('aria-pressed',x===b));render()};
seg('#uL',uf);seg('#fL',tf);
$('#readAll').onclick=()=>{N.forEach(n=>n.u=0);API.readAll().catch(()=>{});render()};
$('#nl').onclick=e=>{const i=e.target.dataset.i;if(i!=null){const[n]=N.splice(i,1);if(n&&n.id!=null)API.deleteNotif(n.id).catch(()=>{});render()}};
$('#theme').onclick=()=>{const r=document.documentElement,d=r.dataset.theme?r.dataset.theme==='dark':matchMedia('(prefers-color-scheme:dark)').matches;r.dataset.theme=d?'light':'dark';toast('Tema diubah ke '+(r.dataset.theme==='dark'?'mode gelap':'mode terang'))};

/* Focus Timer */
const FT={mode:'pomo',phase:'focus',custom:45,total:1500,left:1500,running:false,end:0,mini:false,cfg:{focus:25,break:5,long:15}},BASE=document.title;
const durOf=()=>(FT.mode==='pomo'?(FT.phase==='focus'?FT.cfg.focus:FT.cfg.break):FT.mode==='long'?FT.cfg.long:Math.max(1,Math.min(180,FT.custom||1)))*60;
const mmss=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
const lblOf=()=>FT.mode==='pomo'?(FT.phase==='focus'?'Fokus':'Istirahat'):FT.mode==='long'?'Long break':'Fokus kustom';
const ftActive=()=>FT.running||(FT.left>0&&FT.left<FT.total);
function ftSet(){FT.total=FT.left=durOf();FT.running=false;ftDraw()}
function ftView(){$('#ftP').hidden=FT.mini;$('#ftM').hidden=!FT.mini}
function ftDraw(){const t=mmss(FT.left),a=ftActive(),dash=`${440*FT.left/FT.total} 440`,goTxt=FT.running?'Pause':a?'Lanjut':'Start';
 $('#ftT').textContent=$('#ftMt').textContent=$('#ftPT').textContent=t;$('#ftL').textContent=$('#ftMl').textContent=$('#ftPL').textContent=lblOf();
 $('#ftArc').setAttribute('stroke-dasharray',dash);$('#ftPArc').setAttribute('stroke-dasharray',dash);
 $('#ftGo').textContent=$('#ftPGo').textContent=goTxt;
 $('#ftMg').textContent=FT.running?'⏸':'▶';$('#ftMg').setAttribute('aria-label',FT.running?'Pause timer':'Start timer');
 $$('#ftModes button,#ftPModes button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m===FT.mode));
 $$('#ftPh button,#ftPPh button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.p===FT.phase));
 $$('#ftModes button,#ftPh button,#ftPModes button,#ftPPh button').forEach(b=>b.disabled=FT.running);
 $$('#ftCf input,#ftCn,#ftPCf input,#ftPCn').forEach(b=>b.disabled=ftActive());
 $('#ftPh').hidden=$('#ftPPh').hidden=FT.mode!=='pomo';
 $('#ftCu').hidden=$('#ftPCu').hidden=FT.mode!=='custom';
 $('#ftCf').hidden=$('#ftPCf').hidden=FT.mode==='custom';
 $$('#ftCf label,#ftPCf label').forEach(l=>l.hidden=l.dataset.for!==FT.mode);
 const pb2=$$('#ftPh button'),ppb2=$$('#ftPPh button');
 pb2[0].textContent=ppb2[0].textContent=`Fokus ${FT.cfg.focus} mnt`;
 pb2[1].textContent=ppb2[1].textContent=`Istirahat ${FT.cfg.break} mnt`;
 document.title=FT.running?`${t} · ${lblOf()} — Trackademia`:a?`⏸ ${t} · ${lblOf()} — Trackademia`:FT.left===0?'⏰ Waktu habis — Trackademia':BASE}
let AC,alarmT,tdF;
function ac(){try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume()}catch(e){}return AC}
function beep(){const a=ac();if(!a)return;[0,.22,.44].forEach(d=>{const o=a.createOscillator(),g=a.createGain(),t=a.currentTime+d;o.type='sine';o.frequency.value=880;o.connect(g);g.connect(a.destination);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.25,t+.02);g.gain.linearRampToValueAtTime(0,t+.18);o.start(t);o.stop(t+.2)})}
function stopAlarm(){clearInterval(alarmT);alarmT=0}
function startAlarm(){stopAlarm();let n=0;beep();alarmT=setInterval(()=>{beep();if(++n>=12)stopAlarm()},1200)}
function ftDone(){FT.running=false;FT.left=0;if(curRoute!=='timer')$('#ft').hidden=false;ftDraw();startAlarm();
 const m=Math.round(FT.total/60),pf=FT.mode==='pomo'&&FT.phase==='focus',pb=FT.mode==='pomo'&&FT.phase==='break',msg=`Sesi ${lblOf().toLowerCase()} ${m} menit selesai.`;
 addN('⏱','#2563EB',msg);render();
 $('#tdT').textContent=pf?'Sesi fokus selesai!':pb?'Istirahat selesai!':'Waktu habis!';
 $('#tdD').textContent=pf?`Kerja bagus! Ambil napas dulu, istirahat ${FT.cfg.break} menit.`:pb?`Siap kembali fokus ${FT.cfg.focus} menit?`:msg;
 $('#tdP').textContent=pf?'Mulai istirahat':pb?'Fokus lagi':'Ulangi';
 tdF=document.activeElement;$('#tdMod').hidden=false;$('#tdP').focus();
 try{if(Notification.permission==='granted')new Notification('Focus Timer',{body:msg})}catch(e){}}
function tdClose(next){stopAlarm();$('#tdMod').hidden=true;if(next&&FT.mode==='pomo')FT.phase=FT.phase==='focus'?'break':'focus';ftSet();if(next){FT.end=Date.now()+FT.left*1000;FT.running=true;ftDraw()}if(tdF&&tdF.focus)tdF.focus()}
$('#tdC').onclick=()=>tdClose(false);$('#tdP').onclick=()=>tdClose(true);
$('#tdMod').addEventListener('keydown',e=>{if(e.key==='Escape')tdClose(false);if(e.key==='Tab'){const a=$('#tdC'),z=$('#tdP');if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}}});
$$('[data-ft]').forEach(b=>b.onclick=()=>{if(curRoute==='timer')return;$('#ft').hidden=false;FT.mini=false;ftView();$('#ftGo').focus()});
$('#ftMin').onclick=()=>{FT.mini=true;ftView();$('#ftMg').focus()};
$('#ftMx').onclick=()=>{FT.mini=false;ftView();$('#ftGo').focus()};
$('#ftX').onclick=()=>{if(ftActive()){FT.mini=true;ftView();toast('Timer tetap aktif di pojok layar')}else $('#ft').hidden=true};
const setMode=e=>{const b=e.target.closest('button');if(!b||FT.running)return;FT.mode=b.dataset.m;FT.phase='focus';ftSet()};
$('#ftModes').onclick=$('#ftPModes').onclick=setMode;
const setPhase=e=>{const b=e.target.closest('button');if(!b||FT.running)return;FT.phase=b.dataset.p;ftSet()};
$('#ftPh').onclick=$('#ftPPh').onclick=setPhase;
const setCustom=e=>{FT.custom=Math.max(1,Math.min(180,+e.target.value||1));$('#ftCn').value=$('#ftPCn').value=FT.custom;ftSet()};
$('#ftCn').onchange=$('#ftPCn').onchange=setCustom;
$('#ftGo').onclick=$('#ftMg').onclick=$('#ftPGo').onclick=()=>{ac();if(FT.running){FT.left=Math.max(0,Math.ceil((FT.end-Date.now())/1000));FT.running=false}else{if(FT.left<=0)ftSet();FT.end=Date.now()+FT.left*1000;FT.running=true}ftDraw()};
$('#ftRs').onclick=$('#ftPRs').onclick=()=>ftSet();
setInterval(()=>{if(!FT.running)return;FT.left=Math.max(0,Math.ceil((FT.end-Date.now())/1000));FT.left===0?ftDone():ftDraw()},250);
addEventListener('hashchange',()=>{if(curRoute!=='timer'&&!$('#ft').hidden&&ftActive()){FT.mini=true;ftView()}});
ftDraw();
try{const s=JSON.parse((localStorage.getItem('trackademia.ft')||localStorage.getItem('kuliahku.ft'))||'{}');['focus','break','long'].forEach(k=>{if(s[k]>=1&&s[k]<=180)FT.cfg[k]=Math.round(s[k])})}catch(e){}
$('#ftF').value=$('#ftPF').value=FT.cfg.focus;$('#ftB').value=$('#ftPB').value=FT.cfg.break;$('#ftLg').value=$('#ftPLg').value=FT.cfg.long;
const setCfg=e=>{const k={ftF:'focus',ftB:'break',ftLg:'long',ftPF:'focus',ftPB:'break',ftPLg:'long'}[e.target.id];if(!k||ftActive())return;const v=Math.max(1,Math.min(+e.target.max||180,Math.round(+e.target.value)||FT.cfg[k]));FT.cfg[k]=v;$('#ftF').value=$('#ftPF').value=FT.cfg.focus;$('#ftB').value=$('#ftPB').value=FT.cfg.break;$('#ftLg').value=$('#ftPLg').value=FT.cfg.long;try{localStorage.setItem('trackademia.ft',JSON.stringify(FT.cfg))}catch(_){}ftSet()};
$('#ftCf').onchange=$('#ftPCf').onchange=setCfg;
document.addEventListener('keydown',e=>{if(e.key!=='Escape'||$$('.drawer.on').length||!$('#tdMod').hidden||$('#ft').hidden||FT.mini)return;$('#ftX').click()});
ftSet();
const applyMe=()=>{if(!ME.name)return;const w=ME.name.trim().split(/\s+/);$('#meFirst').textContent=w[0];$('#meName').textContent=ME.name;$('#meMajor').textContent=ME.major||'';$('#meAv').textContent=w.slice(0,2).map(x=>x[0]).join('').toUpperCase()};
(async()=>{try{const d=await API.load();ME=d.me||ME;SUBJ=d.SUBJ;tasks=d.tasks;R=d.R;N=d.N}catch(e){toast('Gagal memuat data: '+e.message)}
 applyMe();render();route();
 if(API.mode==='mock')toast('Mode demo: backend tidak terdeteksi, data tersimpan di browser')})();
