# seek-soc-docs

**SeekSOC** projesinin Obsidian vault reposu. SOC L1 AI agent projesinin eğitim materyalleri, mimari tasarım dokümanları ve spesifikasyonlarını içerir.

## İçerik

### 📚 Eğitim (Training)
Ekibin öğrenme süreci için hazırlanan materyaller:

| Dosya | Açıklama |
|-------|----------|
| [training/elastic-crash-course.md](training/elastic-crash-course.md) | Elasticsearch crash course — 90 dakikalık tüm ekip eğitimi |
| [training/pydantic-guide.md](training/pydantic-guide.md) | Pydantic + Elasticsearch kodlama kılavuzu (Salı–Perşembe, 4 gün) |

### 🏗️ Tasarım (Design)
Mimari ve tasarım dokümanları:

| Dosya | Açıklama |
|-------|----------|
| [Architecture.md](Architecture.md) | Mimari genel bakış diyagramı ([soc-agent.png](soc-agent.png)) |
| [design/design-chart.excalidraw.md](design/design-chart.excalidraw.md) | Mimari diyagram (Excalidraw) |
| [design/mcp-pseudo-code.md](design/mcp-pseudo-code.md) | MCP sunucusu + REST API spesifikasyonu (yetkili doküman) |
| [design/temel-yetkinlikler.md](design/temel-yetkinlikler.md) | Agent yetkinlikleri — SOC L1 analist rolü |
| [design/response-codes.md](design/response-codes.md) | HTTP response code referansı |

## Önemli Notlar

- `design/mcp-pseudo-code.md` **yetkili spesifikasyondur**. Diyagramdaki LangChain AI Agent katmanı kapsam dışıdır (bkz. [design-chart.excalidraw.md](design/design-chart.excalidraw.md)).
- Eğitim materyalleri `sky-lab-ai-soc` kod reposunu referans alır; bu vault yalnızca dokümantasyondur.
- `.obsidian/` (Obsidian konfigürasyonu ve plugin'leri) versiyon kontrolüne dahil değildir.
