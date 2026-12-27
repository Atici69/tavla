# Yayın, yedek ve geri dönüş planı

Bu belge platform PR'larının canlıya alınması ve bir sorun olursa geri dönülmesi içindir. main dalına her birleştirme Cloudflare Workers Builds ile ultraentegre.site'ye hemen yayın olur.

## Birleştirmeden önce

1. **Önizlemede dene:** `tavla-site-onizleme` worker'ı (ayrı veritabanı `ultra-oyun-db-onizleme`) birleştirilecek dalla kurulu olmalı. Telefonda en az şunlara bak: ana sayfa ve profil kartı, Okey ve 101 masası, Tavla hızlı oyun, bir yeni oyun, turnuva sayfası.
2. **Yedek al:** `curl -H "Authorization: Bearer $ADMIN_KEY" https://ultraentegre.site/api/admin/yedek -o yedek-$(date +%F-%H%M).json`
   Yedek Okey çip profillerini, haftalık sıralamayı, Tavla profillerini, hesapları ve platform tablolarını tek dosyada içerir. ADMIN_KEY tanımlı değilse önce Cloudflare'de gizli anahtar olarak eklenmeli.
3. **Mevcut sürümü not et:** Cloudflare > Workers & Pages > tavla-site > Deployments sayfasında en üstteki sürümün kimliği.

## Birleştirme sırası

#2 → #1 → #3 → #4 → #5 → #6 → #7 → #8 → #9 → #10. Her birleştirmeden sonra yayının bitmesini bekle ve canlıda kısa kontrol yap: ana sayfa açılıyor, Okey masasına oturulabiliyor, Tavla hızlı oyun eşleşiyor, `/api/platform/ben` yanıt veriyor.

## Geri dönüş

- **Kod:** Cloudflare > tavla-site > Deployments > önceki sürüm > **Rollback**. Dakikalar içinde eski kod çalışır. GitHub'da da ilgili birleştirme `git revert -m 1 <commit>` ile geri alınıp main'e PR olarak gönderilebilir.
- **Veritabanı (D1):** Platform tabloları yalnızca eklenir (`CREATE TABLE IF NOT EXISTS`); eski kod bu tabloları kullanmaz, bu yüzden kod geri alınınca veri silmeye gerek yoktur. Bir tablo bozulursa D1'in Time Travel özelliği son 30 güne geri döndürür: `npx wrangler d1 time-travel restore ultra-oyun-db --timestamp=<ISO zaman>`.
- **Durable Object verisi:** Okey ve Tavla profilleri Durable Object'lerde. Geri dönüş gerekirse yedek dosyası referans alınır; profil kayıtları yeni sürümlerde silinmez, yalnızca eklenir (Tavla profilleri eski tek parça kayıttan oyuncu başına anahtara kopyalanır, eski kayıt durur).
- **Durable Object sınıfları:** Yeni sınıflar (Presence, GameTable, GameDirectory) `wrangler.jsonc` göç adımlarıyla eklenir. Rollback sırasında Cloudflare göçü geri almaz; eski kod bu sınıfları çağırmadığı için sorun çıkmaz. Sınıf silen bir göç yazılmamalıdır.

## Veri kaybı olmaması için kurallar

- Hiçbir göç tablo veya kayıt silmez; yeni alanlar yalnızca eklenir.
- Çip işlemleri tekil işlem kimliğiyle yazılır; aynı işlem iki kez uygulanmaz.
- Oyuncunun kendi isteğiyle silme (KVKK) dışında oyuncu kaydı silinmez.
