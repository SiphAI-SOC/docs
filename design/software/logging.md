# Merkezi Logging (structlog)

Projede tüm loglama **structlog** ile tek merkezden yapılandırılır. Amaç: her modülün
aynı şemada, tutarlı ve makine tarafından okunabilir çıktı üretmesi (JSON), böylece
hem geliştirici hem de izleme sistemleri tek formatı tüketir.

## Neden structlog?

- **Yapılandırılmış çıktı:** her log bir `event` + ek alanlardan oluşur; JSON olarak
  serileştirilir, izleme sistemleri (k8s/container, ELK, agent) kolayca parse eder.
- **Bağlam yayılımı:** `contextvars.bind_contextvars(...)` ile bir istek/görev
  boyunca aynı alan (örn. `alert_id`, `ioc_value`) her log satırına otomatik eklenir.
- **Merkezi seviye yönetimi:** log seviyesi tek yerden (`Settings.log_level`) ayarlanır;
  seviyeden düşük çağrılar üretilmeden elenir.

## Yapılandırma (`src/core/logging_config.py`)

`setup_logging(settings)` fonksiyonu aplikasyon/entry point başlangıcında **bir kez**
çağrılır. Sonrasında her yerde `structlog.get_logger()` tek şemayı kullanır —
mevcut servis kodunda çağrı sitelerini değiştirmek gerekmez.

### Render seçimi (JSON ↔ console)

| Ortam | Renderer | Koşul |
|-------|----------|-------|
| Prod | `JSONRenderer()` | `Settings.log_format=None` ve `debug=False` |
| Dev | `ConsoleRenderer()` | `Settings.log_format="console"` veya (`unset` + `debug=True`) |

- `Settings.log_format` değeri: `"json"` / `"console"` / `None`.
- `.env`'den `LOG_FORMAT` ile de ayarlanır (pydantic-settings otomatik eşler).
- `log_format` verilmezse `Settings.debug` belirler.
- Geliştirmede `ConsoleRenderer`, prod'da `JSONRenderer` kullanılır.
- Not: Renderer'ı değiştirmek yalnızca bu seçime dokunur; pipeline (processor)
  zinciri aynı kalır.

### Processor pipeline (işlem sırası)

`merge_contextvars → add_log_level → TimeStamper(iso, utc) → StackInfoRenderer → format_exc_info → renderer`

- `merge_contextvars`: bağlamı event dict'e taşır
- `add_log_level`: `level` alanı ekler
- `TimeStamper`: UTC ISO timestamp ekler
- `StackInfoRenderer` / `format_exc_info`: stack + exception'ları okunur yapar
- renderer (son adım): dict'i çıktıya (JSON/console) çevirir

### Level

`make_filtering_bound_logger(level)` wrapper; `level` = `Settings.log_level`
(genelde prod `INFO`, develop `DEBUG`). Seviyeden düşük log çağrıları hiç üretilmez.

### Performans

`cache_logger_on_first_use=True` ile çözülen logger önbelleğe alınır; her çağrıda
processor zinciri yeniden kurulmaz. Ayrıca `make_filtering_bound_logger` seviyeden
düşük çağrıları event dict oluşmadan eler.

## Kullanım

```python
from src.core.config.settings import get_settings
from src.core.logging_config import setup_logging
import structlog

setup_logging(get_settings())          # entry point başında bir kez

log = structlog.get_logger()
log.info("alert_processed", alert_id="a1")          # JSON/console, tek şema
structlog.contextvars.bind_contextvars(request_id="r")  # sonraki loglara otomatik
log.error("es_query_failed", alert_id="a1")
```

Mevcut servisler (`ElasticsearchService`, `AggregatorService`, …) zaten
`structlog.get_logger()` kullandığı için `setup_logging()` kurulduğunda otomatik
olarak bu yapılandırmayı kullanır.

## Test

```bash
uv run pytest tests/core/test_logging.py -v
```

Unit testler renderer seçimi, level filtering, contextvars ve tutarlı JSON çıktısını
doğrular (dış API/cluster'a dokunmaz).
