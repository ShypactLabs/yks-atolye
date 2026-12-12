# Katkı rehberi

- Hata raporunda sürüm, Windows sürümü ve tekrar adımlarını yaz. Bir PDF gerekiyorsa kendin üret ve kişisel veri içermediğini kontrol et.
- Arayüz değişikliklerinde klavye erişimini, koyu görünümü ve küçük pencere boyutunu dene. Bir iş akışını değiştiriyorsan mevcut kısayolları da kontrol et.
- Katkı göndermeden önce `npm ci`, `npm test` ve `npm run build` çalıştır. Windows masaüstü akışını `npm run test:desktop` ile kontrol et.
- Özgün sorular eklerken bağlamı, şıkları, doğru cevabı ve çözümü birlikte yaz. Zorluk düzeyi ve ders etiketi ekle. Yayıncı PDF’leri veya sınav kitapçıkları yükleme.
- Katkını gönderirken paylaşma hakkına sahip olduğun kod ve içerikleri seç. Katkıların proje lisansı altında sunulur.

## Kod nerede?

- `src/Board.tsx` PDF üzerindeki çizim ve seçim işlemleri.
- `src/recognition.ts` PDF metni ve OCR üzerinden soru bulma.
- `src/useStudyDesk.ts` soru gezintisi, notlar ve deneme.
- `src/demo.ts` özgün örnekler ve JSON paketinden PDF üretimi.
- `electron/tutor.cjs` isteğe bağlı yerel görsel model.
- `src/learning.ts` öğrenme kayıtları ve raporlama.
