## Ne işe yarıyor

`src/core/interfaces/alert_provider.py` — Kibana'nın `.alerts-*` sistem index'inden alert sorgulamak için soyut sözleşme (`AlertProvider`, ABC) + Elasticsearch implementasyonu (`ElasticsearchAlertProvider`). Bu doküman modülün kendisini kapsar; `scripts/query_alerts.py` dev CLI'ı bu issue kapsamında kaldırıldı, yerini `tests/core/interfaces/test_alert_provider.py`'deki unit testler aldı — canlı Kibana'ya karşı elle test için bkz. [[AlertProvider - query_alerts.py Kullanımı]] (arşiv, güncel değil).

## Sorumluluk

İki metod bu görevin kapsamında:

- **`search_alerts(kql_query, severity, status, time_range_start, time_range_end, page, page_size)`** — filtrelerden bir ES bool query kurar (`_build_query`), `.alerts-*` üzerinde arar, `@timestamp desc` sıralar, sayfalar. Dönen her hit `{"_id": ..., **_source}` olarak düzleştirilir.
- **`get_alert_by_id(alert_id)`** — tek alert'i `_id` ile getirir. `.alerts-*` bir wildcard olduğu için `client.get()` kullanılamaz (get API wildcard desteklemiyor); bunun yerine `{"ids": {"values": [alert_id]}}` query'siyle `client.search(size=1)` kullanılır. Bulunamazsa `None` döner.

Modüldeki diğer metodlar (`get_alert_fields`, `update_alert_status`, `add_alert_tags`) bu görevin kapsamı dışında — kendi test/docs görevleri ayrı (bkz. issue #27 görev dağılımı).

## Kullanım örneği

```python
from src.core.config.settings import get_settings
from src.integrations.elasticsearch.service import ElasticsearchService
from src.core.interfaces.alert_provider import ElasticsearchAlertProvider

es = ElasticsearchService(get_settings())
await es.connect()
provider = ElasticsearchAlertProvider(es)

# son 24 saatteki kritik/açık alert'ler
result = await provider.search_alerts(
    severity="critical",
    status="open",
    time_range_start="now-24h",
    page=1,
    page_size=20,
)
# result == {"alerts": [...], "total": N, "page": 1, "page_size": 20}

alert = await provider.get_alert_by_id("<kibana.alert.uuid>")
# alert is None if not found
```

`alert_id`, Kibana dokümanının `kibana.alert.uuid` alanı — `kibana.alert.rule.uuid` (rule ID) ile karıştırılmamalı, bkz. [[AlertProvider - query_alerts.py Kullanımı]].

## Gerekli env değişkenleri / bağımlılıklar

- `ELASTICSEARCH_HOST` zorunlu; auth için `ELASTICSEARCH_API_KEY` **veya** `ELASTICSEARCH_USERNAME`/`ELASTICSEARCH_PASSWORD`
- ES API key'inin `.alerts-*` üzerinde `read` privilege'ı olmalı — yoksa hata fırlamaz, sessizce boş/`null` döner
- Bağımlılık: `src.integrations.elasticsearch.service.ElasticsearchService` (bağlı, `.client` dolu olmalı)

## Testler

`tests/core/interfaces/test_alert_provider.py`, iki katman:

**Unit (9 test, varsayılan `uv run pytest` koşusunda çalışır)** — `es_service.client.search` mock'lanır, gerçek ES'e çağrı gitmez:
- `search_alerts`: filtresiz `match_all`, severity/status/time-range term+range filtreleri, KQL'in `must` clause'una eklenmesi, KQL + filtre kombinasyonu (`bool` içinde hem `filter` hem `must` dolu), sayfalama (`from_` hesabı), hit → alert düzleştirme
- `get_alert_by_id`: bulundu/bulunamadı, `ids` query kullanıldığının doğrulanması (wildcard `get()` yerine)

**Integration (3 test, `@pytest.mark.integration`, varsayılan koşuda `tests/core/interfaces/conftest.py` tarafından otomatik atlanır)** — `get_settings()` ile gerçek `.env`'den bağlanıp, gerçek `.alerts-*` cluster'ına karşı çalışır (Faruk'un telegram testlerindeki aynı skip-unless-marker pattern'i):
- `search_alerts` gerçek cluster'dan dönen response'un beklenen şekilde olduğunu doğrular (`total`/`alerts`/`page`/`page_size`)
- `get_alert_by_id`, gerçek aramadan alınan bir `_id` ile eşleşen alert'i buluyor mu, uydurma id ile `None` dönüyor mu doğrular (cluster boşsa `skip`)

Çalıştırma:

```bash
uv run pytest tests/core/interfaces/test_alert_provider.py -v              # sadece unit (9)
uv run pytest tests/core/interfaces/test_alert_provider.py -v -m integration  # sadece gerçek ES (3)
```

Integration testler için `.env`'de `ELASTICSEARCH_HOST` + auth (`ELASTICSEARCH_API_KEY` veya USERNAME/PASSWORD) dolu, cluster erişilebilir olmalı.

## Bilinen sınırlamalar

- Yetkisiz/yanlış index privilege'ı durumunda ES hata fırlatmaz, sessizce boş sonuç döner — çağıran taraf bunu ayırt edemez
- `_build_query`'nin kendisi ayrıca birim test edilmedi, davranışı `search_alerts` üzerinden dolaylı doğrulandı (tüm dalları — filtresiz, sadece filtre, sadece KQL, KQL+filtre — kapsanıyor)
- Integration testler gerçek/paylaşılan cluster'a bağlanıyor — CI'da veya ES erişimi olmayan bir makinede `-m integration` ile çalıştırılırsa `.env` eksikse bağlantı hatasıyla patlar (skip değil, fail)
