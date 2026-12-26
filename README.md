# Tavla

Davet linkiyle iki kişilik online tavla. Üyelik ve indirme yok. Bilgisayara karşı oynama da var.

- Zar sunucuda atılır, her hamle sunucuda doğrulanır.
- Bağlantı kopunca aynı linkle aynı koltuğa dönülür.
- Açılış zarı, mars / katmerli mars, rövanş, skor, pes etme.
- Henüz yok: katlama küpü, hamle geri alma, süre sınırı, üyelik.

## Çalıştırma
    npm install
    npm run dev      # http://localhost:8787
    npm test

## Yayınlama (Cloudflare)
Cloudflare panelinde Workers & Pages > Create > Import a repository ile bu depoyu seçin.
Build command: `npm run build` · Deploy command: `npx wrangler deploy`
Sonra Worker ayarlarından alan adını bağlayın.

## Reklam (AdSense)
1. Sitenizi AdSense'e ekleyip onay alın.
2. İki görüntülü reklam birimi oluşturun.
3. `.env.example` içindeki üç değişkeni Cloudflare'de **build** değişkeni olarak girin.
4. AdSense'in verdiği satırla `public/ads.txt` dosyasını oluşturun.
5. `public/gizlilik.html` içindeki köşeli parantezli alanı doldurun.
6. AdSense > Gizlilik ve mesajlaşma bölümünden çerez onay mesajını açın.

Reklamlar tahtadan ayrı yerdedir. Kendi reklamınıza tıklamayın; hesap kapatılabilir.
