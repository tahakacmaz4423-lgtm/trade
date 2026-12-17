# Trade Terminal

Telefonda çalışan, kişisel kullanım için TradingView tarzı trade uygulaması.
BTCUSDT, EURUSD, XAUUSD ve NAS100 için hazır ayarlı.

## Özellikler

- **Grafik (çizim modu, kalem simgesi)**: Kendi grafik motorumuz (TradingView Lightweight Charts). Trend çizgisi,
  yatay seviye, kutu, Fibonacci ve metin çizimleri **her sembol için telefonda kalıcı olarak saklanır**; zaman dilimi
  değişse ya da uygulama kapansa da yerinde kalır. Geri al, renk değiştir, sil, mıknatıs. EMA 20/50, SMA 200,
  Bollinger, hacim, RSI ve MACD. Veri: BTCUSDT Binance'ten (anahtarsız, canlı); EURUSD, XAUUSD, NAS100 Twelve Data'dan
  (ücretsiz anahtar gerekir, Ayarlar → Veri anahtarı).
- **Grafik (TradingView modu)**: TradingView gelişmiş grafik (gerçek veri, tüm indikatörler, çizim araçları; çizimler
  kaydedilmez). Tek, ikili ya da 4'lü (2×2) çoklu grafik düzeni.
- **Piyasa**: Canlı fiyat şeridi, Sidney / Tokyo / Londra / New York / Nasdaq seans saatleri (Türkiye saatiyle,
  yaz/kış saati otomatik), seçili sembol için teknik özet (al/sat göstergesi), ABD ve Euro bölgesi ekonomik takvimi.
- **Hesap**: Pozisyon büyüklüğü hesaplayıcı. Bakiye + risk (% ya da $) + giriş + stop → lot, risk, pip değeri,
  R:R, gerekli marjin. Tek tuşla günlüğe açık işlem olarak eklenir.
- **Günlük**: İşlem günlüğü. Kazanma oranı, net K/Z, ortalama R, sermaye eğrisi, sembole göre filtre.
  JSON yedek alma / geri yükleme ve CSV (Excel) dışa aktarma.
- **Yedek**: JSON yedeği günlüğü ve tüm çizimleri içerir.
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

`index.html`, `app.css`, `app.js`, `chart.js` uygulamanın kendisi; `vendor/` içinde Lightweight Charts (Apache 2.0); `manifest.webmanifest` ve `sw.js` telefona kurulabilmesini
ve çevrimdışı açılmasını sağlar. Derleme adımı yoktur.
