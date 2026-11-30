window.TRACKADEMIA_CONFIG = {
  // Alamat REST API backend. Pakai '/api' kalau backend juga yang menyajikan folder frontend/ (satu origin).
  // Kalau beda port, isi lengkap, mis. 'http://localhost:4000/api' (backend harus mengizinkan CORS).
  API_BASE: '/api',

  // 'auto' = pakai backend, otomatis ke mode demo (data di browser) kalau backend tidak ada
  // 'api'  = selalu backend   |   'mock' = selalu mode demo
  MODE: 'auto'
};
