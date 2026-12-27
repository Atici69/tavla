# Ultra Oyun: Okey, 101 ve Tavla

Tek site, tek Cloudflare Worker (`tavla-site`, ultraentegre.site):

- `/` ana sayfa: banner slaytı, oyun kartları, ekran görüntüleri, videolar (içerik yönetim panelinden gelir).
- `/okey/` Klasik Okey ve 101 Okey (`/okey/?oyun=101` doğrudan 101 lobisini açar). Kod: `src/okey`, sunucu: `server/okey.ts`.
- `/tavla/` Tavla. Kod: `src/client`, `src/shared`, sunucu: `server/index.ts`.
- `/yonetim/` yönetim paneli: site adı, kayan duyurular, bannerlar, ekran görüntüleri, videolar (YouTube bağlantısı veya 1,9 MB'a kadar dosya). Sunucu: `server/site.ts`.

### Yönetim paneli parolası
Parola kodda yoktur. Cloudflare panelinde Workers & Pages > tavla-site > Settings > Variables and Secrets > Add > Type: Secret, Name: `ADMIN_KEY`, Value: en az 8 karakterlik parolan. Kaydedince `/yonetim/` adresinden bu parolayla girilir. Aynı parola `/admin.html` maç sayacını da açar.

Okey Arena kodu önceden ayrı depodaydı (Atici69/okey-arena); 27 Aralık 2026'da bu depoya taşındı.

## Tavla

Davet linkiyle veya rastgele rakiplerle iki kişilik online tavla. Üyelik ve indirme yok. Bilgisayara karşı oynama da var.

- Zar sunucuda atılır, her hamle sunucuda doğrulanır.
- Taşlar tıklanarak ya da basılı tutup sürüklenerek oynanır (telefon ve bilgisayar).
- Bağlantı kopunca aynı linkle aynı koltuğa dönülür.
- Açılış zarı, mars / katmerli mars, rövanş, skor, pes etme.
- Katlama küpü (×2'den ×64'e, kabul / red).

## Yeni özellikler

- **Rastgele rakip:** Ana sayfadaki "⚡ Rastgele rakip bul" düğmesi bir kuyruğa girer. İki oyuncu gelince masa otomatik açılır (`/ws/quick`, `Lobby` Durable Object).
- **Katlama küpü:** Sırası gelen oyuncu, zar atmadan önce katlar. Rakip kabul ederse küp ikiye katlanır ve onda kalır; reddederse katlayan küpün değeri kadar puan alır.
- **Hamle geri alma:** Zar atıldıktan sonra yapılan hamleler için rakibe istek gidir. Rakip kabul ederse zar sonrası duruma dönülür. Turda bir kez kullanılır. Bilgisayara karşı oyunda geri alma sınırsız ve anındadır.
- **Süre sınırı:** Her hamle için 60 saniye. Süre dolarak oynanmazsa sunucu o turu bilgisayar seviyesi "orta" ile oynar. Katlama yanıtı gelmezse katlama reddedilmiş sayılır.
- **Canlı sohbet:** Serbest metin (200 karakter, saniyede 1 mesaj), hazır mesajlar ve rakibi sessize alma.
- **Karnen ve liderlik tablosu:** Tarayıcıdaki rastgele oyuncu anahtarına bağlı anonim profil. Galibiyet, mağlubiyet, el puanı ve Elo benzeri puan (1000'den başlar). İlk 20 oyuncu tabloda görünür. E-posta veya üyelik gerekmez.
- **Sıra sende bildirimi:** Sekme arka plandayken sıra sana geldiğinde başlık değişir. Bildirim izni verirsen tarayıcı bildirimi de gelir.
- **PWA:** `manifest.webmanifest` ve simgeler ile telefon ana ekranına eklenebilir.

- **Yeni tasarım (Aralık 2026):** Tavla sayfası koyu orman yeşili, ahşap, krem ve altın tonlarında kendi tasarım sistemini kullanır (`src/client/styles.css`). Ana sayfa ve okey sayfaları etkilenmez.
- **Lobi:** "Hemen oyna" (rastgele rakip; 20 saniye bekleyince bilgisayar önerilir), arkadaşla, bilgisayara karşı, açık salonlar, canlı oyuncu sayısı (`GET /api/tavla/canli`), günlük görevler, haftalık ve puan sıralaması.
- **Masa:** oyuncu şeritleri (pip sayısı, süre halkası, çevrim içi durumu), rakibin son hamlesinin izi, bağlantı kopma ve yeniden bağlanma uyarısı (artan bekleme ve 20 saniyede bir canlılık sinyali), sonuç ekranı, masa menüsü.
- **Profil:** galibiyet oranı, toplam oyun, en çok oynanan mod, en uzun seri, mars sayısı, 10 başarı rozeti, son 10 maç, bilgisayara karşı istatistik, arkadaş listesi (bu cihazda; arkadaşın puanı herkese açık kimlikle sorulur: `GET /api/tavla/oyuncu?id=`).
- **Ayarlar:** ses efektleri, animasyonlar, 3 tahta teması, 3 zar görünümü (tarayıcıda saklanır).
- **Etkileşimli ders:** 4 adımda tahtada kendin dene (`src/shared/tutorial.ts`).
- **Profil kaydı:** her oyuncu kendi anahtarında (`p:<anahtar>`). Eski tek parça `profiles` kaydı silinmez, yalnızca okunur.

Henüz yok: turnuva.

## Çalıştırma
    npm install
    npm run dev      # http://localhost:8787
    npm test
    npm run lint
    npm run check    # TypeScript + lint + testler
    npm run build

Uçtan uca test (yerel Worker ve Durable Object'lerle):

    npm run build && npx wrangler dev --port 8787
    E2E_URL=http://127.0.0.1:8787 npx vitest run src/e2e
    E2E_URL=http://127.0.0.1:8787 E2E_PHASE=load npx vitest run src/e2e   # 40 masalık yük denemesi

## Ortak platform (Aşama 2a)
- **Veritabanı:** Cloudflare D1 `ultra-oyun-db` (`DB` bağlantısı). Tablolar ilk istekte kendiliğinden kurulur (`server/platform/db.ts`): oyuncular, oturumlar, maçlar, maç oyuncuları, oyun istatistikleri, rozetler.
- **Tek oyuncu:** Ana sayfa açılınca tarayıcının mevcut Okey ve Tavla anahtarlarıyla misafir oyuncu açılır (`POST /api/platform/misafir`), `oyuncu` çerezinde oturum tutulur. Çipler ve puanlar anahtarlara bağlı olduğu için hiçbir veri taşınmaz ya da silinmez. Google/Facebook girişi aynı oyuncuya bağlanır.
- **Profil:** `GET/PATCH /api/platform/ben` (ad, avatar), `GET /api/platform/oyuncu/<id>` (anahtarsız açık profil). Okey ve 101 elleri bitince maç geçmişine ve oyun istatistiğine yazılır; rozetler istatistikten gelir.
- **Dil:** `src/i18n` merkezi metinler (şimdilik Türkçe); Arapça seçilince sayfa sağdan sola döner.
- **Önizleme:** `wrangler.onizleme.jsonc` canlıdan ayrı `tavla-site-onizleme` worker'ı ve `ultra-oyun-db-onizleme` veritabanı içindir.

## Güvenlik ve veri
- **KVKK:** `GET /api/platform/ben/veriler` oyuncunun bütün kayıtlarını indirir; `POST /api/platform/ben/sil` (gövde `{"onay":"SIL"}`) ortak kaydı, maç geçmişini, sosyal kayıtları, Okey çip profilini ve Tavla profilini siler. Google/Facebook hesabı silinince bunlar da silinir. Ana sayfadaki profil kartında iki düğme olarak durur.
- **Yayın ve geri dönüş:** `docs/GERI-DONUS.md`.
- **Çip defteri:** Masalardan gelen her ücret ve ödeme tekil işlem kimliği taşır (`masa:el:koltuk:tür`). Aynı istek tekrar gelirse çip ikinci kez yazılmaz; yarıda kalan el sonu ödemesi 5 saniye sonra tamamlanır. İşlem kimlikleri 7 gün tutulur.
- **Sıralama:** Çip sıralaması her istekte bütün profilleri taramaz, en iyi 50 oyuncu ayrı tutulur.
- **Rastgelelik:** Okey ve 101 taşları sunucuda `crypto.getRandomValues` ile karılır.
- **Hız sınırı:** IP başına dakikada 600 API isteği ve 120 masa bağlantısı (`wrangler.jsonc` > `ratelimits`).
- **Yedek:** `GET /api/admin/yedek` (Authorization: Bearer `ADMIN_KEY`) çip defterini, haftalık sıralamayı, tavla profillerini ve hesapları tek JSON dosyası olarak indirir.
- **Oturumlar:** Süresi geçen giriş oturumları günde bir kez silinir.

## API

- `GET /api/leaderboard` — ilk 20 oyuncu (ad, puan, galibiyet, mağlubiyet, el puanı).
- `GET /api/profile?token=<oyuncu anahtarı>` — kendi profilin.
- `GET /api/stats` — yönetici sayacı (`ADMIN_KEY` gerekir).
- `WS /ws/quick?name=<ad>&token=<anahtar>` — rastgele rakip kuyruğu.
- `WS /ws/<6 haneli oda kodu>` — oyun masası.

## Yayınlama (Cloudflare)
Cloudflare panelinde Workers & Pages > Create > Import a repository ile bu depoyu seçin.
Build command: `npm run build` · Deploy command: `npx wrangler deploy`
Sonra Worker ayarlarından alan adını bağlayın. Bu depoda `wrangler.jsonc` içinde `ultraentegre.site` özel alan adı tanımlıdır.
`wrangler.jsonc` içindeki Durable Object geçişleri (v1–v4) korunmalıdır.

## Ders videoları
`scripts/lessons.json` dosyasındaki metin ve hamlelerden `python3 scripts/make_lessons.py` ile üretilir (Pillow ve ffmpeg gerekir).
`npm test`, videolardaki her hamlenin kurala uyduğunu kontrol eder.

## Maç sayacı
`/admin.html` son 30 günün kurulan masa, başlayan ve biten maç sayılarını gösterir (rövanşlar dahil, bilgisayara karşı oyunlar hariç).
Parolayı Cloudflare'de Worker > Settings > Variables and Secrets bölümünden `ADMIN_KEY` adlı **Secret** olarak ekleyin
(en az 8 karakter; uzun ve tahmin edilmesi zor olsun). Parolayı depoya yazmayın.

## Reklam (AdSense)
1. Sitenizi AdSense'e ekleyip onay alın.
2. İki görüntülü reklam birimi oluşturun.
3. `.env.example` içindeki üç değişkeni Cloudflare'de **build** değişkeni olarak girin.
4. AdSense'in verdiği satırla `public/ads.txt` dosyasını oluşturun.
5. `public/gizlilik.html` içindeki köşeli parantezli alanı doldurun.
6. AdSense > Gizlilik ve mesajlaşma bölümünden çerez onay mesajını açın.

Reklamlar tahtadan ayrı yerdedir. Kendi reklamınıza tıklamayın; hesap kapatılabilir.
