# Amaç

Bu doküman, **ai-soc-project** kapsamında Elasticsearch üzerinde çalışan alert sorgulama/gruplama/triage fonksiyonlarını test etmek için yazılan senaryoları listeler. Ömer Faruk'un verdiği iki örnek senaryo (host/dest_ip/rule_name'e göre gruplama, kural bazlı istatistik) ile "SOC analistinin Elasticsearch üzerinde yapabileceği 50 aktivite" isteği baz alınarak hazırlandı. Senaryolar, `search_alerts()`, `get_alert_fields()`, `add_alert_tags()`, `update_alert_status()` ve case fonksiyonlarının test edilmesinde kullanılabilir.

# Terimler

| Terim | Tanım |
|---|---|
| `kibana.alert.status` | Kural motorunun ürettiği runtime durum: **active**, **recovered**, **flapping**, **untracked** |
| `kibana.alert.workflow_status` | Analistin triage durumu: **open**, **acknowledged**, **closed** |
| terms aggregation | Bir alanın benzersiz değerlerine göre grup sayımı yapan aggregation türü |
| date_histogram aggregation | Zaman aralıklarına göre (saatlik, günlük) grup sayımı yapan aggregation |
| composite aggregation | Birden fazla alana göre (örn. **host** + **rule**) çok boyutlu gruplama yapan aggregation |
| cardinality aggregation | Bir alandaki benzersiz değer sayısını (approx distinct count) hesaplayan aggregation |
| KQL (Kibana Query Language) | Kibana/Elasticsearch'te kullanılan basitleştirilmiş sorgu dili |
| range query | Bir alanın belirli bir sayısal/zaman aralığında olmasını filtreleyen sorgu |

# Test Senaryoları

## Zaman ve Durum Bazlı Filtreleme / Gruplama

- Son **24 saat** içinde oluşmuş ve `workflow_status = open` olan alarmları `host.name` alanına göre gruplayıp her host için alarm sayısını listele.
- Son **24 saat** içinde oluşmuş ve `workflow_status = open` olan alarmları `destination.ip` alanına göre gruplayıp her IP için alarm sayısını listele.
- Son **24 saat** içinde oluşmuş ve `workflow_status = open` olan alarmları `rule.name` alanına göre gruplayıp her kural için alarm sayısını listele.
- Son **72 saat** içinde tetiklenmiş ve `severity = critical` olan alarmların saatlik **date_histogram** ile zaman bazlı dağılımını çıkar.
- Son **7 gün** içinde açılıp henüz kapatılmamış (`workflow_status != closed`) alarmları `rule.name` + `host.name` **composite aggregation** ile ikili boyutta grupla.
- Belirli bir `source.ip` için son 24 saatte tetiklenen tüm alarmları zaman sırasına göre listele.
- Belirli bir `user.name` için son 30 günde tetiklenen alarm sayısını severity kırılımıyla göster.
- Aynı host üzerinde 1 saat içinde 5'ten fazla alarm tetiklenmiş mi kontrol et (burst detection senaryosu).
- `severity = high` veya `critical` olup 15 dakikadan uzun süredir `workflow_status = open` kalan alarmları listele (SLA ihlali senaryosu).
- Mesai dışı saatlerde tetiklenen alarmları filtrele ve `rule.name`'e göre sırala.

## Kural (Rule) Bazlı İstatistikler

- Son **72 saatte** "X kuralı" tarafından tetiklenen alarmların `severity` alanına göre dağılımını (**terms aggregation**) çıkar.
- Son 72 saatte "X kuralı" tarafından tetiklenen alarmların `risk_score` alanının ortalamasını (**avg aggregation**) hesapla.
- Son 30 günde en çok alarm üreten ilk 10 kuralı (top rules) alarm sayısına göre sırala.
- Bir kuralın tetiklendiği benzersiz host sayısını (**cardinality aggregation**) hesapla.
- Bir kuralın `false_positive` olarak kapatılma oranını (`false_positive` sayısı / toplam) hesapla.
- Bir kuralın son 7 gündeki günlük tetiklenme trendini **date_histogram** ile çıkar.

## Tag ve Not İşlemleri

- Bir alarma `"phishing"` tag'i ekle, aynı tag ikinci kez eklenmeye çalışıldığında **duplicate check** ile reddedildiğini doğrula.
- Bir alarma birden fazla tag'i (`["credential-access", "T1110"]`) tek çağrıda ekle ve mevcut tag listesiyle birleştiğini doğrula.
- Tag alanı boş olan bir alarma ilk tag'i ekle ve array'in doğru oluştuğunu doğrula.
- Var olmayan bir `alert_id`'ye tag ekleme denemesinin `False`/hata döndürdüğünü doğrula.
- `get_alert_fields()` ile bir alarmın `source.ip`, `destination.ip`, `rule.name`, `host.name`, `tags` alanlarının structured biçimde döndüğünü doğrula.
- `get_alert_fields()` ile enrichment alanı henüz yokken response'un eksik alanı `None`/boş döndürdüğünü doğrula.

## Status / Triage İşlemleri

- Bir alarmın status'unu `new`'dan `in_progress`'e güncelle ve `updated_at` alanının değiştiğini doğrula.
- Bir alarmı `resolved` olarak işaretlerken `comment` alanı doğru kaydediliyor mu doğrula.
- Bir alarmı `false_positive` olarak işaretle ve bu alarmın ilgili kuralın false-positive istatistiğine yansıdığını doğrula.
- Var olmayan bir `alert_id` için `update_alert_status()` çağrısının `False` döndürdüğünü doğrula.
- Aynı alarma art arda iki farklı status güncellemesi gönderildiğinde son güncellemenin geçerli olduğunu doğrula.
- `status` filtresiyle `search_alerts()` çağrısının yalnızca istenen status'taki alarmları döndürdüğünü doğrula.

## Case Senaryoları

- Birden fazla alarmı tek bir case altında birleştirip `create_case()` ile case oluştur.
- Var olan bir case'e `add_alerts_to_case()` ile yeni alarm ekle ve case'in `related_alerts` listesinin güncellendiğini doğrula.
- Bir case'e `add_case_note()` ile analist notu ekle ve `notes` array'ine `author`/`content`/`created_at` ile eklendiğini doğrula.
- `get_case()` ile bir case'in tüm detaylarının (`title`, `severity`, `related_alerts`, `notes`) doğru döndüğünü doğrula.
- Aynı host'tan gelen ve aynı `rule.name`'e sahip birden fazla alarmı otomatik olarak tek case'te gruplama senaryosunu test et (aggregator/dedup mantığı).
- Kapatılmış (`closed`) bir case'e yeni alarm eklenmeye çalışıldığında davranışın (izin/red) ne olduğunu doğrula.

## Genel SOC Analist - Elasticsearch Sorgu Becerileri

Ömer Faruk'un "SOC analistinin Elasticsearch üzerinde yapabileceği aktiviteler" isteğine karşılık gelen genel sorgu senaryoları:

- KQL ile serbest metin arama yaparak `message` alanında belirli bir anahtar kelimeyi (örn. "encoded command") içeren alarmları bulma.
- **Wildcard** sorgu ile `process.command_line` alanında belirli bir pattern'i (örn. `*-enc*`) arama.
- IP aralığı (**CIDR**) sorgusu ile belirli bir subnet'ten gelen alarmları filtreleme.
- Birden fazla severity değerini (`high`, `critical`) **terms filtresi**yle aynı anda sorgulama.
- Belirli bir MITRE ATT&CK `technique.id`'sine (örn. `T1059.001`) göre alarmları filtreleme.
- **exists query** ile `threat` alanı dolu olan (MITRE eşlemesi yapılmış) alarmları bulma.
- Belirli bir alan için missing/null değer kontrolü yaparak eksik veri kalitesi sorunlarını tespit etme.
- `sort` ile alarmları `risk_score`'a göre azalan sırada listeleme.
- Pagination (`page`, `page_size`) ile büyük sonuç setlerini sayfalara bölerek gezme.
- Bir alarmın `_id`'sine göre tekil belge getirme (`get_alert_by_id`).
- Birden fazla index/pattern (`.alerts-*`) üzerinde tek sorguyla arama yapma.
- Belirli bir zaman aralığında oluşan alarm sayısını **count API** ile hızlıca öğrenme.
- Aggregation sonucunu belirli bir eşik değerine göre filtreleme (örn. sadece 10'dan fazla alarm üreten host'ları listeleme).
- **significant_terms** benzeri bir yaklaşımla normalden sapan (nadir görülen) `rule.name`-`host.name` kombinasyonlarını tespit etme.
- Aynı `source.ip`'nin farklı host'lara kısa sürede bağlanma paternini (lateral movement şüphesi) sorgulama.
- Belirli bir kullanıcı hesabının (`user.name`) hem başarılı hem başarısız login alarmlarını yan yana karşılaştırma.

# Açık Sorular

- `AlertStatus` enum'undaki (`new`, `in_progress`, `resolved`, `false_positive`) değerler gerçek Kibana alanlarıyla (`kibana.alert.workflow_status`: `open`/`acknowledged`/`closed`) birebir örtüşmüyor. Status/Triage senaryoları bu enum'a göre yazıldı; ekiple hangi alanın (workflow_status mi yoksa proje-özel bir status alanı mı) kullanılacağı netleşmeli.
