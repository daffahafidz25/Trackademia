/* Data demo (dari prototype v7) — dipakai hanya saat backend tidak terdeteksi (mode demo). */
window.MOCK_SEED=function(){
const SUBJ={'Manajemen Strategis':'#4F46E5','Statistika Bisnis':'#F59E0B','Akuntansi Biaya':'#0D9488','Hukum Bisnis':'#E11D48','Pemasaran Digital':'#7C3AED'};
const day=(d,h,m)=>{const x=new Date();x.setDate(x.getDate()+d);x.setHours(h,m||0,0,0);return x.getTime()};
const mk=(id,t,s,lv,dl,names,nd,files)=>({id,t,s,lv,dl,rm:true,subs:names.map((n,i)=>({t:n,d:i<nd})),files:files||[]});
let tasks=[
 mk(1,'Analisis studi kasus Gojek','Manajemen Strategis',2,day(1,23,59),['Cari referensi jurnal','Susun kerangka analisis','Tulis pembahasan','Finalisasi laporan'],2,[{n:'Panduan_Studi_Kasus.pdf',z:'1,2 MB'}]),
 mk(2,'Latihan regresi linear','Statistika Bisnis',1,day(2,17),['Kerjakan perhitungan','Periksa hasil di spreadsheet'],0),
 mk(3,'Rangkuman bab 4 harga standar','Akuntansi Biaya',0,day(0,21),['Baca bab 4','Buat rangkuman 1 halaman'],1),
 mk(4,'Resume putusan perjanjian dagang','Hukum Bisnis',1,day(-1,20),['Baca putusan','Tulis ringkasan','Revisi','Kirim'],1),
 mk(5,'Proposal kampanye media sosial','Pemasaran Digital',2,day(6,10),['Riset kompetitor','Tentukan target audiens','Susun kalender konten','Revisi'],1,[{n:'Moodboard.png',z:'820 KB'},{n:'Brief_Klien.docx',z:'96 KB'}]),
 mk(6,'Soal latihan distribusi sampling','Statistika Bisnis',0,day(-2,9),['Kerjakan soal','Cek jawaban'],2),
 mk(7,'Kuis analisis SWOT','Manajemen Strategis',0,day(-3,9),['Selesaikan kuis'],1),
 mk(8,'Laporan studi kasus kontrak','Hukum Bisnis',1,day(-1,9),['Draf','Revisi','Kumpulkan'],3)];
let R={auto:{72:true,24:true,6:true},cus:[{h:2}],time:'07:00',app:true,browser:false},draftR;
let N=[{i:'⏰',c:'#F59E0B',m:'Rangkuman bab 4 harga standar tenggat hari ini pukul 21.00.',w:'10 menit lalu',u:1},{i:'⚠',c:'#E11D48',m:'Resume putusan perjanjian dagang sudah lewat deadline.',w:'1 jam lalu',u:1},{i:'⏰',c:'#2563EB',m:'Analisis studi kasus Gojek: sisa 1 hari lagi (pengingat H-1).',w:'Kemarin',u:1}];
return {me:{name:'Nadia Rahma',major:'Ilmu Komputer · 2025'},SUBJ,tasks,R,N}};
