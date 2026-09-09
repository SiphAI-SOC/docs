# MCP Server Tasarımı (Faz 3)

REST (FastAPI) kaldırıldı; entry point **MCP server**. Bu doküman, MCP server'ın
kurulumunu (lifespan), servis bağlama mantığını ve tool erişim desenini açıklar.

## Bağımlılık
- `mcp>=1.0` → kurulu **2.0.0** (resmi Model Context Protocol SDK).
- Yüksek seviye API: **`MCPServer`** (FastMCP değil — bu SDK'da FastMCP yok,
  `MCPServer` onun karşılığı).
- Transport: `MCPServer.run(transport='stdio' | 'sse' | 'streamable-http', **kwargs)`
  transport'u kendisi yönetir; ayrı `stdio_server` import'una gerek yok.

## Dosya yapısı
```
src/mcp/
├── server.py           # MCPServer + lifespan + transport run
├── tools/
│   └── health_check.py # @server.tool() health_check
└── handlers/
    └── errors.py       # error → MCP response + structured log
```

## Lifespan — servis kurulum mantığı

`lifespan` = "MCP server çalışırken gereken servisleri kurmak". Sıra:

1. **`setup_logging(settings)`** → merkezi structlog (JSON/console + censor).
   En başta — sonrasındaki her şey bu log formatını kullanmalı.
2. **`es.connect()`** → ES bağlantısı (`health_check` tool'u + `AggregatorService`
   bunu kullanır).
3. **`poller.start()`** → `AggregatorPoller`, alert'leri **periyodik** gruplar.

**Neden aggregator poller?** Çünkü MCP server uygulamanın **entry point'i** ve
`AggregatorPoller` **uzun süreli, periyodik** bir arka plan işi → yaşam döngüsüne
bağlı başlat/durdur gerekir. `health_check` gibi isteğe bağlı tool'lar ise çağrı
anında çalışır (başlat gerektirmez); sadece `es` (lifespan'da kurulur) yeter.

```python
@asynccontextmanager
async def lifespan(server: MCPServer):
    settings = get_settings()
    setup_logging(settings=settings)
    es = ElasticsearchService(settings=settings)
    await es.connect()
    poller = AggregatorPoller(AggregatorService(es))
    poller.start()
    try:
        yield {"es": es, "poller": poller}
    finally:
        poller.stop()
        await es.close()
```

### Tool'dan servislere erişim
Tool fonksiyonu **`context: Context`** parametresi alır; `lifespan`'da `yield`
ettiğimiz dict'e **`context.lifespan_context`** ile ulaşır:
```python
@server.tool()
async def health_check(context: Context) -> dict:
    es = context.lifespan_context["es"]     # lifespan'daki ES
    ...
```
> `Context` → `from mcp.server.context import Context`; `ctx.request_context.lifespan_context`
> değil, doğrudan `context.lifespan_context`.

## Güvenlik
`MCPServer` şunları destekler (FastMCP'e gerek yok):
- `token_verifier` / `auth_server_provider` — token/API-key doğrulama
  (`mcp.server.auth.provider.TokenVerifier`, `mcp.server.auth.middleware.bearer_auth`)
- `middleware` — logging/error/auth katmanı (`ServerMiddleware`)
- `resource_security` — path traversal / mutlak yol / null-byte koruması
- `lifespan`, `log_level`

## Doğrulama araçları
API imzalarını hızlı keşfetmek için:
```bash
uv run python -c "from mcp.server import MCPServer; import inspect; print(inspect.signature(MCPServer.__init__))"
uv run python -c "from mcp.server import MCPServer; import inspect; print(inspect.signature(MCPServer.run))"
uv run python -c "from mcp.server.context import Context; import inspect; print(inspect.signature(Context))"
```

---

## Hata Yönetimi (#16) — bulgular & karar

> **Bulgularımız:** Global middleware **asıl hata yolu DEĞİL**, beklenmeyen hatalar için son çaredir.

### Neden try/except'i kaldırmıyoruz
- Tool'ların çoğu anlamlı durumlar döner: enrichment **kısmi sonuç**, "alert bulunamadı" = **normal** sonuç (hata değil). Global catch-all bunları `isError`'a çevirip anlamsal bilgiyi siler.
- **Retry / partial-success** mantığı tool-specific; global handler bilemez.
- Global blanket, bug'ı maskeleyebilir (gerçek neden gizlenir).

### Product projesi için net karar
| Katman | Ne yapar | Durum |
|---|---|---|
| **Per-tool try/except** | Beklenen/domain hatalar + kısmi sonuç | ✅ Kalır (zorunlu) |
| **Global middleware** | Beklenmeyen hatalar → tutarlı structured error | ✅ İyi safety-net (son çare) |
| **`to_tool_error`** | İkisinin de kullandığı primitive | ✅ |

**Sonuç:** Global middleware, try/except'i **kaldırmak için değil**, **beklenmeyenleri** yakalamak için. Ekip domain hataları için try/except yazmaya devam edecek; global sadece beklenmeyenleri emniyete alır. İkisi birleşince hem anlamlı kısmi sonuçlar korunur hem tutarlılık sağlanır.

---

## Transport & Auth (token_verifier) — not

> **Karar / notlar:** `token_verifier` acil değil, iskelet çalışıyor. İleride MCP server
> elastic bulunan sunucuda olacak; oraya **http** ile istek atılacak → o zaman auth zorunlu.

- **Şimdilik:** `MCP_TRANSPORT=stdio` (yerel) → `token_verifier`/`BearerAuth` gerekmez
  (client yerel süreç, OS/kullanıcı kontrol ediyor).
- **Üretim:** MCP server, elastic'in bulunduğu sunucuda → client'lar **http** ile istek atacak.
  - `token_verifier` + `BearerAuth` **zorunlu** (hassas SOC verisine yetkisiz erişimi engeller).
  - `Api key` (örn. `MCP_API_KEY`, `.env`'ten) ile doğrulama.
- **Plan:** iskelet/stdio çalıştıktan sonra, http'e geçince güvenlik katmanını ekle.
