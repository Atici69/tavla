/**
 * Kelime Bul ve Kelime Avı için 5 harfli Türkçe kelimeler. Liste bu proje için elle hazırlandı
 * (sözlükten kopyalanmadı); yalnızca yaygın, gündelik kelimeler. Uzunluğu 5 olmayanlar elenir.
 */
const RAW = `
ARABA ASKER AYRAN BAHAR BALIK BEBEK BİBER BİLGİ BOYUN BULUT BÜYÜK CEVAP CEVİZ ÇADIR ÇANTA ÇARŞI ÇİÇEK ÇOCUK DALGA DAVUL
DENİZ DERİN DOĞRU DOLAP DOSYA DÜNYA EKMEK ELMAS EMLAK ENGEL ESNAF EVLAT FAKİR FENER FİDAN FİKİR FIRIN FİYAT GARİP GEÇİT
GÖNÜL GÜMÜŞ GÜNEŞ GÜZEL HABER HAFTA HAKEM HALAT HAMUR HASTA HAVUÇ HAYAT HEDEF HESAP HIRKA HUZUR IRMAK İNSAN İPLİK İSTEK
KABAK KADIN KAĞIT KALEM KALIP KANAT KAPAK KARAR KARGO KAVUN KAYIK KAZAK KEBAP KEMER KENAR KİRAZ KİTAP KOLAY KOMŞU KONAK
KORKU KÖPEK KÖPRÜ KUMAŞ KUZEY LİMAN LİMON MADEN MAKAS MANAV MASAL MERAK MEYVE MOTOR MUTLU NEHİR NİŞAN ORMAN ÖĞLEN ÖRNEK
ÖZGÜR PALTO PAMUK PASTA PAZAR PEMBE PERDE PİLAV RADYO RESİM ROMAN SABAH SAHİL SAKİN SALON SAMAN SEBZE SEFER SEHPA SEKİZ
SERİN SEVGİ SİHİR SİLGİ SOKAK SOĞAN ŞEHİR ŞEKER ŞİMDİ TABAK TAKSİ TARLA TAVLA TAVUK TEKNE TELAŞ TEMİZ TURŞU TÜRKÜ YATAK
YAYLA YEMEK YOLCU YÜZÜK ZAMAN ZİHİN ZEMİN AHŞAP AKŞAM ALTIN ARMUT BAKIR BALON BARIŞ BEKÇİ BELGE BEYAZ BİLET BÖCEK CADDE
CEKET ÇAYIR ÇELİK ÇORBA DAİRE DAMLA DEĞER DEMİR DİREK DÜĞÜN DÜMEN EKRAN ERKEN EŞARP FİLİZ GİTAR GÜVEN HAMAM HANIM HAVLU
HOROZ İKLİM İMKAN İNCİR KAHVE KALIN KARGA KASAP KAŞIK KAYAK KEMAN KILIÇ KİLİM KİLİT KOLYE KONUK KORNA KOYUN KUPON KURAL
KUTUP LAHNA LOKUM MAKAM MARUL MASKE MEKAN MESAJ METRO MİDYE MİMAR NOKTA ORGAN PARÇA RAKAM REÇEL ROKET SABUN SAKAL SALÇA
SANAT SARAY SAYGI SEPET SİNEK SİYAH SOFRA ŞAPKA ŞARKI ŞİFRE TAHTA TAKIM TARİH TATİL TEMEL TERZİ TOHUM UÇMAK UYGUN UZMAN
VAPUR VATAN VİDEO YAKUT YALAN YANIT YARIŞ YAZAR YEŞİL YOĞUN YORUM YÜREK ZAFER ZARİF ZEBRA BAHÇE BOYAN? KÖYLÜ ODACI
SİMİT AYRIK BEYİN BÖLGE ÇAMUR DAMAT DOKTOR DÖNEM EĞLEN FİLM? GECE? HALKA İKİZ? KAYIT KUŞAK MİNİK NAZİK OLGUN PAKET RÜZGÂR
SULTAN TOPLU UYKU? YAVRU YÜZME ÇİLEK ÇİZME GÖZLÜK? KAPLAN ASLAN ŞEFTALİ? VİŞNE KAVAK SÖĞÜT ÇINAR BADEM FINDIK? HURMA
`
const LETTERS = /^[ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZÂ]+$/

export const WORDS: string[] = [...new Set(RAW.split(/\s+/).filter((w) => !w.includes('?') && LETTERS.test(w) && [...w].length === 5))]

export const normalize = (text: string) => text.trim().toLocaleUpperCase('tr').replace(/Â/g, 'A')
export const validGuess = (text: string) => { const w = normalize(text); return [...w].length === 5 && LETTERS.test(w) }

/** Harf geri bildirimi: 2 = doğru yerde, 1 = kelimede var ama başka yerde, 0 = yok. Tekrar eden harfler doğru sayılır. */
export function score(guess: string, answer: string): number[] {
  const g = [...normalize(guess)], a = [...normalize(answer)]
  const out: number[] = g.map((ch, i) => (ch === a[i] ? 2 : 0))
  const left = new Map<string, number>()
  a.forEach((ch, i) => { if (out[i] !== 2) left.set(ch, (left.get(ch) ?? 0) + 1) })
  g.forEach((ch, i) => { if (out[i] === 0 && (left.get(ch) ?? 0) > 0) { out[i] = 1; left.set(ch, left.get(ch)! - 1) } })
  return out
}
