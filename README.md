# Trade Terminal

Telefonda çalışan, kişisel kullanım için TradingView tarzı trade uygulaması.
BTCUSDT, EURUSD, XAUUSD ve NAS100 için hazır ayarlı.

## Özellikler

- **Grafik**: TradingView gelişmiş grafik (gerçek veri, tüm indikatörler, çizim araçları, zaman dilimleri).
  Tek, ikili ya da 4'lü (2×2) çoklu grafik düzeni. Üstteki butonlarla sembol değiştirme.
- **Piyasa**: Canlı fiyat şeridi, Sidney / Tokyo / Londra / New York / Nasdaq seans saatleri (Türkiye saatiyle,
  yaz/kış saati otomatik), seçili sembol için teknik özet (al/sat göstergesi), ABD ve Euro bölgesi ekonomik takvimi.
- **Hesap**: Pozisyon büyüklüğü hesaplayıcı. Bakiye + risk (% ya da $) + giriş + stop → lot, risk, pip değeri,
  R:R, gerekli marjin. Tek tuşla günlüğe açık işlem olarak eklenir.
- **Günlük**: İşlem günlüğü. Kazanma oranı, net K/Z, ortalama R, sermaye eğrisi, sembole göre filtre.
  JSON yedek alma / geri yükleme ve CSV (Excel) dışa aktarma.
- **Ayarlar**: Tema, saat dilimi, varsayılan zaman dilimi, grafikte hazır açılan indikatörler,
  her enstrüman için TradingView sembolü (kendi brokerınızın beslemesi), kontrat büyüklüğü, pip, lot adımı, kaldıraç.

Tüm veriler (günlük, ayarlar) yalnızca telefondaki tarayıcıda saklanır; sunucu yoktur.

## Telefona kurulum

Uygulama GitHub Pages üzerinden yayınlandıktan sonra adresini telefonda açın:

- **iPhone (Safari)**: Paylaş düğmesi → *Ana Ekrana Ekle*.
- **Android (Chrome)**: ⋮ menü → *Uygulamayı yükle* / *Ana ekrana ekle*.

Ana ekrandaki simgeden açıldığında tam ekran, normal bir uygulama gibi çalışır.

## Varsayılan kontrat değerleri

| Enstrüman | TradingView sembolü | 1 lot | Pip |
|---|---|---|---|
| BTCUSDT | BINANCE:BTCUSDT | 1 BTC | 1 |
| EURUSD | FX:EURUSD | 100.000 EUR | 0,0001 |
| XAUUSD | OANDA:XAUUSD | 100 ons | 0,1 |
| NAS100 | OANDA:NAS100USD | 1 $ / puan | 1 |

NAS100 kontrat değeri brokera göre değişir (bazılarında 1 lot = 10 $/puan); Ayarlar'dan düzeltin.

## Dosyalar

`index.html`, `app.css`, `app.js` uygulamanın kendisi; `manifest.webmanifest` ve `sw.js` telefona kurulabilmesini
ve çevrimdışı açılmasını sağlar. Derleme adımı yoktur.
