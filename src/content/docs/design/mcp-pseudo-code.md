---
title: mcp-pseudo-code
---

```tree
project_root/
├── core/                          # Çekirdek modüller (bağımsız)
│   ├── __init__.py
│   ├── models/                    # Veri modelleri (Pydantic)
│   │   ├── __init__.py
│   │   ├── alert.py
│   │   ├── case.py
│   │   └── enrichment.py
│   ├── services/                  # İş servisleri
│   │   ├── __init__.py
│   │   ├── elasticsearch_client.py
│   │   ├── external_clients.py
│   │   ├── aggregator.py
│   │   └── cache_manager.py
│   ├── config/                    # Konfigürasyon
│   │   ├── __init__.py
│   │   ├── settings.py
│   │   └── rate_limiter.py
│   └── interfaces/                # Interface tanımları
│       ├── __init__.py
│       ├── alert_provider.py
│       ├── enrichment_provider.py
│       └── case_provider.py
│
├── mcp_adapter/                   # MCP adaptörü
│   ├── __init__.py
│   ├── server.py                  # MCP sunucu implementasyonu
│   ├── tool_definitions.py        # MCP tool tanımları
│   ├── converters.py              # Model dönüştürücüler
│   └── handlers/                  # MCP handler'ları
│       ├── __init__.py
│       ├── alert_handlers.py
│       ├── case_handlers.py
│       └── enrichment_handlers.py
│
├── rest_api/                      # REST API adaptörü
│   ├── __init__.py
│   ├── app.py                     # FastAPI/Flask uygulaması
│   ├── routers/                   # API route'ları
│   │   ├── __init__.py
│   │   ├── alerts.py
│   │   ├── cases.py
│   │   └── enrichment.py
│   ├── schemas/                   # API request/response şemaları
│   │   ├── __init__.py
│   │   └── api_schemas.py
│   └── dependencies.py            # Dependency injection
│
├── cli_tool/                      # CLI aracı (opsiyonel)
│   ├── __init__.py
│   └── main.py
│
├── tests/                         # Testler
│   ├── unit/
│   │   ├── core/
│   │   ├── mcp_adapter/
│   │   └── rest_api/
│   └── integration/
│
├── scripts/                       # Yardımcı scriptler
│   ├── setup_mcp.py
│   ├── setup_rest_api.py
│   └── migrate_data.py
│
├── requirements/
│   ├── core.txt
│   ├── mcp.txt
│   ├── rest_api.txt
│   └── dev.txt
│
├── docker/
│   ├── Dockerfile.mcp
│   ├── Dockerfile.rest
│   └── docker-compose.yml
│
├── .env.example
├── pyproject.toml
└── README.md
```

---

## 1. Core Modüller (Bağımsız)

### core/interfaces/alert_provider.py

```python
# core/interfaces/alert_provider.py

from abc import ABC, abstractmethod
from typing import List, Dict, Any, Optional
from datetime import datetime

class AlertProvider(ABC):
    """Alert provider interface - herhangi bir implementasyon bu interface'i kullanır"""
    
    @abstractmethod
    async def get_alerts(
        self,
        time_range: str = "24h",
        severity: Optional[List[str]] = None,
        status: str = "open",
        limit: int = 50,
        **filters
    ) -> List[Dict[str, Any]]:
        """Get alerts with filters"""
        pass
    
    @abstractmethod
    async def get_alert_by_id(self, alert_id: str) -> Dict[str, Any]:
        """Get single alert by ID"""
        pass
    
    @abstractmethod
    async def update_alert_status(
        self,
        alert_ids: List[str],
        status: str,
        comment: Optional[str] = None
    ) -> Dict[str, Any]:
        """Update alert workflow status"""
        pass
    
    @abstractmethod
    async def add_alert_tag(
        self,
        alert_id: str,
        tag: str,
        metadata: Optional[Dict[str, Any]] = None
    ) -> bool:
        """Add tag to alert"""
        pass
    
    @abstractmethod
    async def get_alert_statistics(self, time_range: str = "24h") -> Dict[str, Any]:
        """Get alert statistics"""
        pass
    
    @abstractmethod
    async def health_check(self) -> bool:
        """Check if provider is healthy"""
        pass
```

### core/interfaces/enrichment_provider.py

```python
# core/interfaces/enrichment_provider.py

from abc import ABC, abstractmethod
from typing import Dict, Any, Optional, List

class EnrichmentProvider(ABC):
    """Enrichment provider interface"""
    
    @abstractmethod
    async def enrich_ip(self, ip: str) -> Dict[str, Any]:
        """Enrich IP address"""
        pass
    
    @abstractmethod
    async def enrich_hash(self, file_hash: str) -> Dict[str, Any]:
        """Enrich file hash"""
        pass
    
    @abstractmethod
    async def enrich_domain(self, domain: str) -> Dict[str, Any]:
        """Enrich domain"""
        pass
    
    @abstractmethod
    async def enrich_url(self, url: str) -> Dict[str, Any]:
        """Enrich URL"""
        pass
    
    @abstractmethod
    async def bulk_enrich(self, iocs: Dict[str, List[str]]) -> Dict[str, Any]:
        """Bulk enrich multiple IOCs"""
        pass
    
    @abstractmethod
    async def health_check(self) -> bool:
        """Check if enrichment provider is healthy"""
        pass

class AggregatorInterface(ABC):
    """Aggregator interface for combining multiple enrichment sources"""
    
    @abstractmethod
    async def enrich_alert(self, alert: Dict[str, Any]) -> Dict[str, Any]:
        """Enrich alert with all available sources"""
        pass
    
    @abstractmethod
    def calculate_risk(self, enrichment_results: Dict[str, Any]) -> int:
        """Calculate aggregate risk score"""
        pass
    
    @abstractmethod
    def extract_tags(self, enrichment_results: Dict[str, Any]) -> List[str]:
        """Extract intelligence tags"""
        pass
```

### core/services/elasticsearch_client.py

```python
# core/services/elasticsearch_client.py

from typing import List, Dict, Any, Optional
from datetime import datetime, timedelta
import aiohttp
import asyncio
import logging
from core.interfaces.alert_provider import AlertProvider
from core.config.settings import Settings
from core.models.alert import Alert, AlertDetail

logger = logging.getLogger(__name__)

class ElasticsearchClient(AlertProvider):
    """Elasticsearch implementation of AlertProvider"""
    
    def __init__(self, config: Settings = None):
        self.config = config or Settings()
        self.host = self.config.ELASTICSEARCH_URL
        self.api_key = self.config.ELASTICSEARCH_API_KEY
        self.max_retries = self.config.MAX_RETRIES
        self.timeout = self.config.REQUEST_TIMEOUT
        self._session: Optional[aiohttp.ClientSession] = None
    
    async def _get_session(self) -> aiohttp.ClientSession:
        """Get or create session"""
        if self._session is None or self._session.closed:
            self._session = aiohttp.ClientSession()
        return self._session
    
    async def _request(self, method: str, path: str, data: dict = None) -> dict:
        """Generic request with retry logic"""
        url = f"{self.host}/{path}"
        headers = {
            "Authorization": f"ApiKey {self.api_key}",
            "Content-Type": "application/json"
        }
        
        session = await self._get_session()
        
        for attempt in range(self.max_retries):
            try:
                async with session.request(
                    method, url, json=data, headers=headers, 
                    timeout=aiohttp.ClientTimeout(total=self.timeout)
                ) as resp:
                    resp.raise_for_status()
                    return await resp.json()
            except aiohttp.ClientError as e:
                if attempt == self.max_retries - 1:
                    logger.error(f"Elasticsearch request failed after {self.max_retries} attempts: {e}")
                    raise
                wait_time = 2 ** attempt
                logger.warning(f"Request failed, retrying in {wait_time}s: {e}")
                await asyncio.sleep(wait_time)
            except Exception as e:
                logger.error(f"Unexpected error: {e}")
                raise
    
    async def get_alerts(
        self,
        time_range: str = "24h",
        severity: Optional[List[str]] = None,
        status: str = "open",
        limit: int = 50,
        **filters
    ) -> List[Dict[str, Any]]:
        """Implementation of AlertProvider.get_alerts"""
        # Build time range
        end_time = datetime.utcnow()
        if time_range.endswith("h"):
            hours = int(time_range[:-1])
            start_time = end_time - timedelta(hours=hours)
        elif time_range.endswith("d"):
            days = int(time_range[:-1])
            start_time = end_time - timedelta(days=days)
        else:
            start_time = end_time - timedelta(hours=24)
        
        # Build query
        query = {
            "size": limit,
            "query": {
                "bool": {
                    "filter": [
                        {
                            "range": {
                                "@timestamp": {
                                    "gte": start_time.isoformat(),
                                    "lte": end_time.isoformat()
                                }
                            }
                        },
                        {
                            "terms": {
                                "kibana.alert.workflow_status": [status]
                            }
                        }
                    ]
                }
            },
            "sort": [{"@timestamp": "desc"}]
        }
        
        if severity:
            query["query"]["bool"]["filter"].append({
                "terms": {"kibana.alert.severity": severity}
            })
        
        if filters.get("min_risk_score"):
            query["query"]["bool"]["filter"].append({
                "range": {
                    "kibana.alert.risk_score": {"gte": filters["min_risk_score"]}
                }
            })
        
        result = await self._request("POST", ".siem-signals-*/_search", data=query)
        
        alerts = []
        for hit in result.get("hits", {}).get("hits", []):
            alert = Alert.from_elasticsearch(hit)
            alerts.append(alert.dict())
        
        return alerts
    
    async def get_alert_by_id(self, alert_id: str) -> Dict[str, Any]:
        """Get single alert by ID"""
        result = await self._request("GET", f".siem-signals-*/_doc/{alert_id}")
        alert = AlertDetail.from_elasticsearch(result)
        return alert.dict()
    
    async def update_alert_status(
        self,
        alert_ids: List[str],
        status: str,
        comment: Optional[str] = None
    ) -> Dict[str, Any]:
        """Update alert workflow status"""
        operations = []
        for alert_id in alert_ids:
            operations.append({
                "update": {"_id": alert_id, "_index": ".siem-signals-*"}
            })
            operations.append({
                "doc": {
                    "kibana.alert.workflow_status": status,
                    "kibana.alert.workflow_tags": ["updated_by_ai"],
                    "kibana.alert.workflow_status_update_timestamp": datetime.utcnow().isoformat()
                },
                "doc_as_upsert": True
            })
        
        # Convert to ndjson format
        ndjson = "\n".join(
            [self._to_ndjson(op) for op in operations]
        ) + "\n"
        
        result = await self._request("POST", "_bulk", data={"operations": operations})
        
        return {
            "total": len(alert_ids),
            "failed": result.get("errors", False),
            "success_count": len(alert_ids) - result.get("errors", 0)
        }
    
    def _to_ndjson(self, obj: dict) -> str:
        """Convert dict to ndjson line"""
        import json
        return json.dumps(obj)
    
    async def add_alert_tag(
        self,
        alert_id: str,
        tag: str,
        metadata: Optional[Dict[str, Any]] = None
    ) -> bool:
        """Add tag to alert"""
        update_data = {
            "doc": {
                "kibana.alert.workflow_tags": [tag],
                "kibana.alert.workflow_metadata": metadata or {}
            }
        }
        await self._request("POST", f".siem-signals-*/_update/{alert_id}", data=update_data)
        return True
    
    async def get_alert_statistics(self, time_range: str = "24h") -> Dict[str, Any]:
        """Get alert statistics"""
        query = {
            "size": 0,
            "aggs": {
                "by_severity": {
                    "terms": {"field": "kibana.alert.severity"}
                },
                "by_rule": {
                    "terms": {
                        "field": "kibana.alert.rule.name",
                        "size": 20
                    }
                },
                "by_source_ip": {
                    "terms": {
                        "field": "source.ip",
                        "size": 10
                    }
                },
                "total": {
                    "value_count": {"field": "_id"}
                }
            }
        }
        
        result = await self._request("POST", ".siem-signals-*/_search", data=query)
        aggs = result.get("aggregations", {})
        
        return {
            "total": aggs.get("total", {}).get("value", 0),
            "by_severity": {
                bucket["key"]: bucket["doc_count"]
                for bucket in aggs.get("by_severity", {}).get("buckets", [])
            },
            "top_rules": [
                {"rule": bucket["key"], "count": bucket["doc_count"]}
                for bucket in aggs.get("by_rule", {}).get("buckets", [])
            ],
            "top_source_ips": [
                {"ip": bucket["key"], "count": bucket["doc_count"]}
                for bucket in aggs.get("by_source_ip", {}).get("buckets", [])
            ]
        }
    
    async def health_check(self) -> bool:
        """Check Elasticsearch health"""
        try:
            await self._request("GET", "_cluster/health")
            return True
        except Exception:
            return False
    
    async def close(self):
        """Close session"""
        if self._session:
            await self._session.close()
```

### core/services/external_clients.py (Modüler Versiyon)

```python
# core/services/external_clients.py

from typing import Dict, Any, Optional, List
from datetime import datetime
import aiohttp
import asyncio
import logging
from core.interfaces.enrichment_provider import EnrichmentProvider
from core.config.settings import Settings
from core.config.rate_limiter import RateLimiter
from core.services.cache_manager import CacheManager

logger = logging.getLogger(__name__)

class BaseEnrichmentService(EnrichmentProvider):
    """Base class for enrichment services"""
    
    def __init__(self, config: Settings):
        self.config = config
        self.cache = CacheManager(config.CACHE_TTL)
        self.rate_limiter = RateLimiter(config.REQUEST_TIMEOUT)
        self._session: Optional[aiohttp.ClientSession] = None
    
    async def _get_session(self) -> aiohttp.ClientSession:
        if self._session is None or self._session.closed:
            self._session = aiohttp.ClientSession()
        return self._session
    
    async def _make_request(
        self,
        url: str,
        headers: Dict[str, str],
        params: Optional[Dict[str, Any]] = None,
        timeout: int = 15
    ) -> Dict[str, Any]:
        """Make HTTP request with retry logic"""
        session = await self._get_session()
        
        for attempt in range(self.config.MAX_RETRIES):
            try:
                await self.rate_limiter.acquire()
                
                async with session.get(
                    url,
                    headers=headers,
                    params=params,
                    timeout=aiohttp.ClientTimeout(total=timeout)
                ) as resp:
                    if resp.status == 429:  # Rate limit
                        wait_time = 2 ** attempt * 5
                        logger.warning(f"Rate limited, waiting {wait_time}s")
                        await asyncio.sleep(wait_time)
                        continue
                    
                    resp.raise_for_status()
                    return await resp.json()
                    
            except asyncio.TimeoutError:
                if attempt == self.config.MAX_RETRIES - 1:
                    logger.error(f"Timeout after {self.config.MAX_RETRIES} attempts")
                    return {"error": "timeout"}
                await asyncio.sleep(2 ** attempt)
            except Exception as e:
                if attempt == self.config.MAX_RETRIES - 1:
                    logger.error(f"Request failed: {e}")
                    return {"error": str(e)}
                await asyncio.sleep(2 ** attempt)
            finally:
                self.rate_limiter.release()
        
        return {"error": "max_retries_exceeded"}

class AbuseIPDBService(BaseEnrichmentService):
    """AbuseIPDB enrichment service"""
    
    def __init__(self, config: Settings):
        super().__init__(config)
        self.api_key = config.ABUSEIPDB_API_KEY
        self.base_url = "https://api.abuseipdb.com/api/v2"
        self.cache_key_prefix = "abuseipdb"
    
    async def enrich_ip(self, ip: str) -> Dict[str, Any]:
        """Enrich IP with AbuseIPDB"""
        cache_key = f"{self.cache_key_prefix}:{ip}"
        
        # Check cache
        cached = await self.cache.get(cache_key)
        if cached:
            return cached
        
        result = await self._make_request(
            url=f"{self.base_url}/check",
            headers={
                "Key": self.api_key,
                "Accept": "application/json"
            },
            params={
                "ipAddress": ip,
                "maxAgeInDays": 90,
                "verbose": True
            }
        )
        
        if "error" not in result:
            data = result.get("data", {})
            enriched = {
                "ip": ip,
                "provider": "abuseipdb",
                "is_abuse": data.get("abuseConfidenceScore", 0) > 30,
                "confidence_score": data.get("abuseConfidenceScore", 0),
                "categories": data.get("categories", []),
                "country": data.get("countryCode"),
                "isp": data.get("isp"),
                "domain": data.get("domain"),
                "total_reports": data.get("totalReports", 0),
                "last_reported": data.get("lastReportedAt"),
                "is_public": data.get("isPublic", True)
            }
            
            # Cache result
            await self.cache.set(cache_key, enriched)
            return enriched
        
        return {"ip": ip, "provider": "abuseipdb", "error": result.get("error")}
    
    async def enrich_hash(self, file_hash: str) -> Dict[str, Any]:
        """Not supported by AbuseIPDB"""
        return {"error": "hash_enrichment_not_supported", "provider": "abuseipdb"}
    
    async def enrich_domain(self, domain: str) -> Dict[str, Any]:
        """Not supported by AbuseIPDB"""
        return {"error": "domain_enrichment_not_supported", "provider": "abuseipdb"}
    
    async def enrich_url(self, url: str) -> Dict[str, Any]:
        """Not supported by AbuseIPDB"""
        return {"error": "url_enrichment_not_supported", "provider": "abuseipdb"}
    
    async def bulk_enrich(self, iocs: Dict[str, List[str]]) -> Dict[str, Any]:
        """Bulk enrich multiple IOCs"""
        results = {}
        for ioc_type, values in iocs.items():
            if ioc_type == "ips":
                for ip in values[:5]:  # Limit to 5
                    results[f"ip_{ip}"] = await self.enrich_ip(ip)
        return results
    
    async def health_check(self) -> bool:
        """Check if service is available"""
        try:
            await self._make_request(
                url=f"{self.base_url}/check",
                headers={"Key": self.api_key, "Accept": "application/json"},
                params={"ipAddress": "8.8.8.8"}
            )
            return True
        except Exception:
            return False

class VirusTotalService(BaseEnrichmentService):
    """VirusTotal enrichment service"""
    
    def __init__(self, config: Settings):
        super().__init__(config)
        self.api_key = config.VIRUSTOTAL_API_KEY
        self.base_url = "https://www.virustotal.com/api/v3"
        self.cache_key_prefix = "virustotal"
    
    async def enrich_ip(self, ip: str) -> Dict[str, Any]:
        """Enrich IP with VirusTotal"""
        cache_key = f"{self.cache_key_prefix}:ip:{ip}"
        
        cached = await self.cache.get(cache_key)
        if cached:
            return cached
        
        result = await self._make_request(
            url=f"{self.base_url}/ip_addresses/{ip}",
            headers={
                "x-apikey": self.api_key,
                "Accept": "application/json"
            }
        )
        
        if "error" not in result and "data" in result:
            attributes = result["data"].get("attributes", {})
            stats = attributes.get("last_analysis_stats", {})
            
            enriched = {
                "ip": ip,
                "provider": "virustotal",
                "found": True,
                "malicious_count": stats.get("malicious", 0),
                "suspicious_count": stats.get("suspicious", 0),
                "harmless_count": stats.get("harmless", 0),
                "total_scanners": sum(stats.values()),
                "asn": attributes.get("asn"),
                "country": attributes.get("country"),
                "reputation": attributes.get("reputation"),
                "last_analysis_date": attributes.get("last_analysis_date"),
                "is_malicious": stats.get("malicious", 0) > 3
            }
            
            await self.cache.set(cache_key, enriched)
            return enriched
        
        return {"ip": ip, "provider": "virustotal", "found": False, "error": result.get("error")}
    
    async def enrich_hash(self, file_hash: str) -> Dict[str, Any]:
        """Enrich file hash with VirusTotal"""
        cache_key = f"{self.cache_key_prefix}:hash:{file_hash}"
        
        cached = await self.cache.get(cache_key)
        if cached:
            return cached
        
        result = await self._make_request(
            url=f"{self.base_url}/files/{file_hash}",
            headers={
                "x-apikey": self.api_key,
                "Accept": "application/json"
            }
        )
        
        if "error" not in result and "data" in result:
            attributes = result["data"].get("attributes", {})
            stats = attributes.get("last_analysis_stats", {})
            
            enriched = {
                "hash": file_hash,
                "provider": "virustotal",
                "found": True,
                "malicious_count": stats.get("malicious", 0),
                "suspicious_count": stats.get("suspicious", 0),
                "harmless_count": stats.get("harmless", 0),
                "total_scanners": sum(stats.values()),
                "md5": attributes.get("md5"),
                "sha1": attributes.get("sha1"),
                "sha256": attributes.get("sha256"),
                "size": attributes.get("size"),
                "type": attributes.get("type_description"),
                "names": attributes.get("names", []),
                "last_analysis_date": attributes.get("last_analysis_date"),
                "is_malicious": stats.get("malicious", 0) > 3
            }
            
            await self.cache.set(cache_key, enriched)
            return enriched
        
        return {"hash": file_hash, "provider": "virustotal", "found": False, "error": result.get("error")}
    
    async def enrich_domain(self, domain: str) -> Dict[str, Any]:
        """Enrich domain with VirusTotal"""
        cache_key = f"{self.cache_key_prefix}:domain:{domain}"
        
        cached = await self.cache.get(cache_key)
        if cached:
            return cached
        
        result = await self._make_request(
            url=f"{self.base_url}/domains/{domain}",
            headers={
                "x-apikey": self.api_key,
                "Accept": "application/json"
            }
        )
        
        if "error" not in result and "data" in result:
            attributes = result["data"].get("attributes", {})
            stats = attributes.get("last_analysis_stats", {})
            
            enriched = {
                "domain": domain,
                "provider": "virustotal",
                "found": True,
                "malicious_count": stats.get("malicious", 0),
                "suspicious_count": stats.get("suspicious", 0),
                "harmless_count": stats.get("harmless", 0),
                "total_scanners": sum(stats.values()),
                "registrar": attributes.get("registrar"),
                "creation_date": attributes.get("creation_date"),
                "last_analysis_date": attributes.get("last_analysis_date"),
                "is_malicious": stats.get("malicious", 0) > 3
            }
            
            await self.cache.set(cache_key, enriched)
            return enriched
        
        return {"domain": domain, "provider": "virustotal", "found": False, "error": result.get("error")}
    
    async def enrich_url(self, url: str) -> Dict[str, Any]:
        """Enrich URL with VirusTotal"""
        cache_key = f"{self.cache_key_prefix}:url:{url}"
        
        cached = await self.cache.get(cache_key)
        if cached:
            return cached
        
        # URL needs to be encoded
        import base64
        encoded_url = base64.urlsafe_b64encode(url.encode()).decode().strip("=")
        
        result = await self._make_request(
            url=f"{self.base_url}/urls/{encoded_url}",
            headers={
                "x-apikey": self.api_key,
                "Accept": "application/json"
            }
        )
        
        if "error" not in result and "data" in result:
            attributes = result["data"].get("attributes", {})
            stats = attributes.get("last_analysis_stats", {})
            
            enriched = {
                "url": url,
                "provider": "virustotal",
                "found": True,
                "malicious_count": stats.get("malicious", 0),
                "suspicious_count": stats.get("suspicious", 0),
                "harmless_count": stats.get("harmless", 0),
                "total_scanners": sum(stats.values()),
                "last_analysis_date": attributes.get("last_analysis_date"),
                "is_malicious": stats.get("malicious", 0) > 3
            }
            
            await self.cache.set(cache_key, enriched)
            return enriched
        
        return {"url": url, "provider": "virustotal", "found": False, "error": result.get("error")}
    
    async def bulk_enrich(self, iocs: Dict[str, List[str]]) -> Dict[str, Any]:
        """Bulk enrich multiple IOCs"""
        results = {}
        
        for ioc_type, values in iocs.items():
            if ioc_type == "ips":
                for ip in values[:5]:
                    results[f"ip_{ip}"] = await self.enrich_ip(ip)
            elif ioc_type == "hashes":
                for h in values[:3]:
                    results[f"hash_{h}"] = await self.enrich_hash(h)
            elif ioc_type == "domains":
                for domain in values[:3]:
                    results[f"domain_{domain}"] = await self.enrich_domain(domain)
        
        return results
    
    async def health_check(self) -> bool:
        """Check if service is available"""
        try:
            # Try to check a known IP
            await self.enrich_ip("8.8.8.8")
            return True
        except Exception:
            return False

class GreyNoiseService(BaseEnrichmentService):
    """GreyNoise enrichment service"""
    
    def __init__(self, config: Settings):
        super().__init__(config)
        self.api_key = config.GREYNOISE_API_KEY
        self.base_url = "https://api.greynoise.io/v3/community"
        self.cache_key_prefix = "greynoise"
    
    async def enrich_ip(self, ip: str) -> Dict[str, Any]:
        """Enrich IP with GreyNoise"""
        if not self.api_key:
            return {"error": "api_key_not_configured", "provider": "greynoise"}
        
        cache_key = f"{self.cache_key_prefix}:{ip}"
        
        cached = await self.cache.get(cache_key)
        if cached:
            return cached
        
        result = await self._make_request(
            url=f"{self.base_url}/{ip}",
            headers={
                "key": self.api_key,
                "Accept": "application/json"
            }
        )
        
        if "error" not in result:
            enriched = {
                "ip": ip,
                "provider": "greynoise",
                "classification": result.get("classification"),  # benign, malicious, unknown
                "noise": result.get("noise", False),
                "riot": result.get("riot", False),
                "last_seen": result.get("last_seen"),
                "name": result.get("name"),
                "link": result.get("link")
            }
            
            await self.cache.set(cache_key, enriched)
            return enriched
        
        return {"ip": ip, "provider": "greynoise", "error": result.get("error")}
    
    # Other methods implementation...
    async def enrich_hash(self, file_hash: str) -> Dict[str, Any]:
        return {"error": "hash_enrichment_not_supported", "provider": "greynoise"}
    
    async def enrich_domain(self, domain: str) -> Dict[str, Any]:
        return {"error": "domain_enrichment_not_supported", "provider": "greynoise"}
    
    async def enrich_url(self, url: str) -> Dict[str, Any]:
        return {"error": "url_enrichment_not_supported", "provider": "greynoise"}
    
    async def bulk_enrich(self, iocs: Dict[str, List[str]]) -> Dict[str, Any]:
        results = {}
        for ip in iocs.get("ips", [])[:5]:
            results[f"ip_{ip}"] = await self.enrich_ip(ip)
        return results
    
    async def health_check(self) -> bool:
        if not self.api_key:
            return False
        try:
            await self.enrich_ip("8.8.8.8")
            return True
        except Exception:
            return False
```

### core/services/aggregator.py

```python
# core/services/aggregator.py

from typing import Dict, Any, List, Optional
from core.interfaces.enrichment_provider import AggregatorInterface
from core.services.external_clients import (
    AbuseIPDBService,
    VirusTotalService,
    GreyNoiseService
)
from core.config.settings import Settings
import logging

logger = logging.getLogger(__name__)

class EnrichmentAggregator(AggregatorInterface):
    """Aggregator for multiple enrichment sources"""
    
    def __init__(self, config: Settings):
        self.config = config
        self.services = {
            "abuseipdb": AbuseIPDBService(config),
            "virustotal": VirusTotalService(config),
        }
        
        # Optionally add GreyNoise
        if config.GREYNOISE_API_KEY:
            self.services["graynoise"] = GreyNoiseService(config)
    
    async def enrich_alert(self, alert: Dict[str, Any]) -> Dict[str, Any]:
        """Enrich alert with all available sources"""
        # Extract IOCs from alert
        iocs = self._extract_iocs(alert)
        
        # Enrich each IOC
        enrichment_results = {}
        
        # Enrich IPs
        for ip in iocs.get("ips", [])[:5]:
            result = await self._enrich_single_ioc("ip", ip)
            enrichment_results[f"ip_{ip}"] = result
        
        # Enrich hashes
        for hash_val in iocs.get("hashes", [])[:3]:
            result = await self._enrich_single_ioc("hash", hash_val)
            enrichment_results[f"hash_{hash_val}"] = result
        
        # Enrich domains
        for domain in iocs.get("domains", [])[:3]:
            result = await self._enrich_single_ioc("domain", domain)
            enrichment_results[f"domain_{domain}"] = result
        
        # Calculate aggregate risk
        alert["enrichment"] = enrichment_results
        alert["aggregated_risk"] = self.calculate_risk(enrichment_results)
        alert["intel_tags"] = self.extract_tags(enrichment_results)
        
        return alert
    
    async def _enrich_single_ioc(self, ioc_type: str, value: str) -> Dict[str, Any]:
        """Enrich a single IOC with all services"""
        results = {}
        
        for service_name, service in self.services.items():
            try:
                if ioc_type == "ip":
                    result = await service.enrich_ip(value)
                elif ioc_type == "hash":
                    result = await service.enrich_hash(value)
                elif ioc_type == "domain":
                    result = await service.enrich_domain(value)
                else:
                    result = {"error": f"unsupported_ioc_type_{ioc_type}"}
                
                results[service_name] = result
            except Exception as e:
                logger.error(f"Error enriching {ioc_type} {value} with {service_name}: {e}")
                results[service_name] = {"error": str(e)}
        
        return results
    
    def _extract_iocs(self, alert: Dict[str, Any]) -> Dict[str, List[str]]:
        """Extract IOCs from alert"""
        iocs = {
            "ips": [],
            "hashes": [],
            "domains": []
        }
        
        # Extract IPs
        if alert.get("source_ip"):
            iocs["ips"].append(alert["source_ip"])
        if alert.get("destination_ip"):
            iocs["ips"].append(alert["destination_ip"])
        
        # Extract hash
        if alert.get("file_hash"):
            iocs["hashes"].append(alert["file_hash"])
        
        # Extract domain
        if alert.get("domain"):
            iocs["domains"].append(alert["domain"])
        
        # Remove duplicates
        iocs["ips"] = list(set(iocs["ips"]))
        iocs["hashes"] = list(set(iocs["hashes"]))
        iocs["domains"] = list(set(iocs["domains"]))
        
        return iocs
    
    def calculate_risk(self, enrichment_results: Dict[str, Any]) -> int:
        """Calculate aggregate risk score"""
        risk_score = 0
        
        for key, value in enrichment_results.items():
            # Check AbuseIPDB confidence
            if "abuseipdb" in str(key) and isinstance(value, dict):
                confidence = value.get("confidence_score", 0)
                if confidence > 80:
                    risk_score += 30
                elif confidence > 50:
                    risk_score += 15
                elif confidence > 30:
                    risk_score += 5
            
            # Check VirusTotal malicious
            if "virustotal" in str(key) and isinstance(value, dict):
                malicious = value.get("malicious_count", 0)
                if malicious > 10:
                    risk_score += 30
                elif malicious > 5:
                    risk_score += 20
                elif malicious > 2:
                    risk_score += 10
                elif malicious > 0:
                    risk_score += 5
            
            # Check GreyNoise classification
            if "graynoise" in str(key) and isinstance(value, dict):
                classification = value.get("classification")
                if classification == "malicious":
                    risk_score += 20
                elif classification == "unknown":
                    risk_score += 5
        
        return min(risk_score, 100)  # Cap at 100
    
    def extract_tags(self, enrichment_results: Dict[str, Any]) -> List[str]:
        """Extract intelligence tags"""
        tags = set()
        
        for key, value in enrichment_results.items():
            if "abuseipdb" in str(key) and isinstance(value, dict):
                if value.get("confidence_score", 0) > 70:
                    tags.add("abuseipdb-high-confidence")
                if value.get("is_abuse"):
                    tags.add("abuseipdb-malicious")
                if value.get("categories"):
                    tags.add(f"abuse-category-{value['categories'][0]}")
            
            if "virustotal" in str(key) and isinstance(value, dict):
                if value.get("malicious_count", 0) > 5:
                    tags.add("vt-highly-malicious")
                elif value.get("malicious_count", 0) > 0:
                    tags.add("vt-malicious")
                if value.get("suspicious_count", 0) > 3:
                    tags.add("vt-suspicious")
            
            if "graynoise" in str(key) and isinstance(value, dict):
                if value.get("classification") == "malicious":
                    tags.add("graynoise-malicious")
                elif value.get("noise"):
                    tags.add("graynoise-background-noise")
                elif value.get("riot"):
                    tags.add("graynoise-common-service")
        
        return list(tags)
```

### core/services/cache_manager.py

```python
# core/services/cache_manager.py

from typing import Optional, Any
from datetime import datetime, timedelta
import asyncio
import json

class CacheManager:
    """Simple in-memory cache manager"""
    
    def __init__(self, default_ttl: int = 300):
        self.default_ttl = default_ttl  # seconds
        self._cache = {}
        self._lock = asyncio.Lock()
    
    async def get(self, key: str) -> Optional[Any]:
        """Get value from cache"""
        async with self._lock:
            if key in self._cache:
                value, expiry = self._cache[key]
                if datetime.utcnow() < expiry:
                    return value
                else:
                    del self._cache[key]
        return None
    
    async def set(self, key: str, value: Any, ttl: Optional[int] = None):
        """Set value in cache with TTL"""
        ttl = ttl or self.default_ttl
        expiry = datetime.utcnow() + timedelta(seconds=ttl)
        
        async with self._lock:
            self._cache[key] = (value, expiry)
    
    async def delete(self, key: str):
        """Delete value from cache"""
        async with self._lock:
            if key in self._cache:
                del self._cache[key]
    
    async def clear(self):
        """Clear all cache"""
        async with self._lock:
            self._cache.clear()
    
    async def get_or_set(self, key: str, factory, ttl: Optional[int] = None):
        """Get from cache or set using factory function"""
        value = await self.get(key)
        if value is not None:
            return value
        
        value = await factory()
        await self.set(key, value, ttl)
        return value
```

---

## 2. MCP Adapter (Bağımsız Sunucu)

### mcp_adapter/server.py

```python
# mcp_adapter/server.py

from mcp import Server, Tool, Context
from typing import Dict, Any, List
import asyncio
import logging

from core.services.elasticsearch_client import ElasticsearchClient
from core.services.aggregator import EnrichmentAggregator
from core.config.settings import Settings
from mcp_adapter.handlers.alert_handlers import AlertHandlers
from mcp_adapter.handlers.case_handlers import CaseHandlers
from mcp_adapter.handlers.enrichment_handlers import EnrichmentHandlers
from mcp_adapter.tool_definitions import TOOL_DEFINITIONS

logger = logging.getLogger(__name__)

class MCPSecurityServer:
    """MCP Server implementation using core modules"""
    
    def __init__(self):
        self.config = Settings()
        self.server = Server("soc-l1-agent")
        
        # Initialize core services
        self.elastic = ElasticsearchClient(self.config)
        self.aggregator = EnrichmentAggregator(self.config)
        
        # Initialize handlers
        self.alert_handlers = AlertHandlers(self.elastic, self.aggregator)
        self.case_handlers = CaseHandlers(self.elastic)
        self.enrichment_handlers = EnrichmentHandlers(self.aggregator)
        
        # Register tools
        self._register_tools()
    
    def _register_tools(self):
        """Register all MCP tools"""
        
        # Alert management tools
        @self.server.tool("list_alerts")
        async def list_alerts(
            time_range: str = "24h",
            severity: List[str] = ["critical", "high"],
            status: str = "open",
            limit: int = 50
        ) -> List[Dict[str, Any]]:
            """Get alerts from Elasticsearch Security"""
            return await self.alert_handlers.list_alerts(
                time_range=time_range,
                severity=severity,
                status=status,
                limit=limit
            )
        
        @self.server.tool("get_alert_details")
        async def get_alert_details(alert_id: str) -> Dict[str, Any]:
            """Get full alert payload with context and enrichment"""
            return await self.alert_handlers.get_alert_details(alert_id)
        
        @self.server.tool("update_alert_status")
        async def update_alert_status(
            alert_ids: List[str],
            new_status: str,
            comment: str = None
        ) -> Dict[str, Any]:
            """Update workflow status of alerts"""
            return await self.alert_handlers.update_alert_status(
                alert_ids=alert_ids,
                new_status=new_status,
                comment=comment
            )
        
        @self.server.tool("mark_false_positive")
        async def mark_false_positive(
            alert_id: str,
            reason: str
        ) -> bool:
            """Mark alert as false positive"""
            return await self.alert_handlers.mark_false_positive(
                alert_id=alert_id,
                reason=reason
            )
        
        # Case management tools
        @self.server.tool("create_case_from_alert")
        async def create_case_from_alert(
            alert_id: str,
            case_title: str = None,
            priority: str = "high"
        ) -> Dict[str, Any]:
            """Create new case and link alert"""
            return await self.case_handlers.create_case_from_alert(
                alert_id=alert_id,
                case_title=case_title,
                priority=priority
            )
        
        @self.server.tool("add_case_note")
        async def add_case_note(
            case_id: str,
            note: str
        ) -> bool:
            """Add analyst note to case"""
            return await self.case_handlers.add_case_note(
                case_id=case_id,
                note=note
            )
        
        @self.server.tool("get_case_details")
        async def get_case_details(case_id: str) -> Dict[str, Any]:
            """Get case details with all notes and alerts"""
            return await self.case_handlers.get_case_details(case_id)
        
        # Enrichment tools
        @self.server.tool("enrich_with_external_sources")
        async def enrich_with_external_sources(
            ip: str = None,
            hash: str = None,
            domain: str = None,
            url: str = None
        ) -> Dict[str, Any]:
            """Get threat intelligence from external APIs"""
            return await self.enrichment_handlers.enrich_iocs(
                ip=ip,
                hash=hash,
                domain=domain,
                url=url
            )
        
        # Statistics tools
        @self.server.tool("get_alert_statistics")
        async def get_alert_statistics(time_range: str = "24h") -> Dict[str, Any]:
            """Get aggregated stats for decision making"""
            return await self.alert_handlers.get_alert_statistics(time_range)
        
        # Health check
        @self.server.tool("health_check")
        async def health_check() -> Dict[str, bool]:
            """Check system health"""
            return await self.alert_handlers.health_check()
    
    async def run(self):
        """Start MCP server"""
        try:
            logger.info("Starting MCP Security Server...")
            await self.server.start()
        finally:
            await self.elastic.close()
```

### mcp_adapter/handlers/alert_handlers.py

```python
# mcp_adapter/handlers/alert_handlers.py

from typing import List, Dict, Any, Optional
from core.services.elasticsearch_client import ElasticsearchClient
from core.services.aggregator import EnrichmentAggregator
import logging

logger = logging.getLogger(__name__)

class AlertHandlers:
    """MCP handlers for alert operations"""
    
    def __init__(
        self,
        elastic_client: ElasticsearchClient,
        aggregator: EnrichmentAggregator
    ):
        self.elastic = elastic_client
        self.aggregator = aggregator
    
    async def list_alerts(
        self,
        time_range: str,
        severity: List[str],
        status: str,
        limit: int
    ) -> List[Dict[str, Any]]:
        """List alerts with filters"""
        try:
            alerts = await self.elastic.get_alerts(
                time_range=time_range,
                severity=severity,
                status=status,
                limit=limit
            )
            return alerts
        except Exception as e:
            logger.error(f"Error listing alerts: {e}")
            raise
    
    async def get_alert_details(self, alert_id: str) -> Dict[str, Any]:
        """Get full alert details with enrichment"""
        try:
            alert = await self.elastic.get_alert_by_id(alert_id)
            
            # Automatically enrich if risk score is high
            if alert.get("risk_score", 0) > 60:
                alert = await self.aggregator.enrich_alert(alert)
            
            return alert
        except Exception as e:
            logger.error(f"Error getting alert details: {e}")
            raise
    
    async def update_alert_status(
        self,
        alert_ids: List[str],
        new_status: str,
        comment: Optional[str] = None
    ) -> Dict[str, Any]:
        """Update alert status"""
        try:
            result = await self.elastic.update_alert_status(
                alert_ids=alert_ids,
                status=new_status,
                comment=comment
            )
            return result
        except Exception as e:
            logger.error(f"Error updating alert status: {e}")
            raise
    
    async def mark_false_positive(
        self,
        alert_id: str,
        reason: str
    ) -> bool:
        """Mark alert as false positive"""
        try:
            return await self.elastic.add_alert_tag(
                alert_id=alert_id,
                tag="false-positive",
                metadata={"reason": reason}
            )
        except Exception as e:
            logger.error(f"Error marking false positive: {e}")
            raise
    
    async def get_alert_statistics(self, time_range: str) -> Dict[str, Any]:
        """Get alert statistics"""
        try:
            stats = await self.elastic.get_alert_statistics(time_range)
            
            # Identify noisy rules
            noisy_rules = [
                rule["rule"] for rule in stats.get("top_rules", [])
                if rule["count"] > 50
            ]
            
            stats["noisy_rules"] = noisy_rules
            stats["recommendation"] = (
                f"{len(noisy_rules)} rules are generating high volume"
            )
            
            return stats
        except Exception as e:
            logger.error(f"Error getting alert statistics: {e}")
            raise
    
    async def health_check(self) -> Dict[str, bool]:
        """Health check for all services"""
        elastic_ok = await self.elastic.health_check()
        
        return {
            "elasticsearch": elastic_ok,
            "aggregator": True  # Could implement aggregator health check
        }
```

---

## 3. REST API Adapter (Bağımsız Sunucu)

### rest_api/app.py

```python
# rest_api/app.py

from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
import logging

from core.services.elasticsearch_client import ElasticsearchClient
from core.services.aggregator import EnrichmentAggregator
from core.config.settings import Settings
from rest_api.routers import alerts, cases, enrichment
from rest_api.dependencies import get_elastic_client, get_aggregator

logger = logging.getLogger(__name__)

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Lifespan manager for FastAPI"""
    # Startup
    logger.info("Starting REST API Server...")
    app.state.elastic_client = ElasticsearchClient()
    app.state.aggregator = EnrichmentAggregator(Settings())
    
    yield
    
    # Shutdown
    logger.info("Shutting down REST API Server...")
    await app.state.elastic_client.close()

# Create FastAPI app
app = FastAPI(
    title="SOC L1 AI Agent API",
    description="REST API for security operations automation",
    version="1.0.0",
    lifespan=lifespan
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(alerts.router, prefix="/api/v1/alerts", tags=["alerts"])
app.include_router(cases.router, prefix="/api/v1/cases", tags=["cases"])
app.include_router(enrichment.router, prefix="/api/v1/enrichment", tags=["enrichment"])

@app.get("/")
async def root():
    return {
        "name": "SOC L1 AI Agent API",
        "version": "1.0.0",
        "endpoints": {
            "alerts": "/api/v1/alerts",
            "cases": "/api/v1/cases",
            "enrichment": "/api/v1/enrichment"
        }
    }

@app.get("/health")
async def health_check():
    """Health check endpoint"""
    elastic_client = app.state.elastic_client
    elastic_ok = await elastic_client.health_check()
    
    return {
        "status": "healthy" if elastic_ok else "unhealthy",
        "services": {
            "elasticsearch": elastic_ok
        }
    }
```

### rest_api/routers/alerts.py

```python
# rest_api/routers/alerts.py

from fastapi import APIRouter, Depends, HTTPException, Query
from typing import List, Optional
from pydantic import BaseModel

from core.services.elasticsearch_client import ElasticsearchClient
from core.services.aggregator import EnrichmentAggregator
from rest_api.dependencies import get_elastic_client, get_aggregator
from rest_api.schemas.api_schemas import (
    AlertListResponse,
    AlertDetailResponse,
    AlertStatusUpdate,
    AlertStatisticsResponse
)

router = APIRouter()

@router.get("/", response_model=List[AlertListResponse])
async def list_alerts(
    time_range: str = Query("24h", description="Time range (e.g., 24h, 7d)"),
    severity: Optional[List[str]] = Query(None, description="Filter by severity"),
    status: str = Query("open", description="Filter by status"),
    limit: int = Query(50, ge=1, le=200, description="Limit results"),
    elastic_client: ElasticsearchClient = Depends(get_elastic_client)
):
    """List alerts with filters"""
    try:
        alerts = await elastic_client.get_alerts(
            time_range=time_range,
            severity=severity,
            status=status,
            limit=limit
        )
        return alerts
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/{alert_id}", response_model=AlertDetailResponse)
async def get_alert_details(
    alert_id: str,
    enrich: bool = Query(True, description="Enable enrichment"),
    elastic_client: ElasticsearchClient = Depends(get_elastic_client),
    aggregator: EnrichmentAggregator = Depends(get_aggregator)
):
    """Get full alert details with optional enrichment"""
    try:
        alert = await elastic_client.get_alert_by_id(alert_id)
        
        if enrich and alert.get("risk_score", 0) > 60:
            alert = await aggregator.enrich_alert(alert)
        
        return alert
    except Exception as e:
        raise HTTPException(status_code=404, detail=f"Alert not found: {str(e)}")

@router.post("/{alert_id}/status")
async def update_alert_status(
    alert_id: str,
    update: AlertStatusUpdate,
    elastic_client: ElasticsearchClient = Depends(get_elastic_client)
):
    """Update alert workflow status"""
    try:
        result = await elastic_client.update_alert_status(
            alert_ids=[alert_id],
            status=update.status,
            comment=update.comment
        )
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/{alert_id}/tag")
async def add_alert_tag(
    alert_id: str,
    tag: str = Query(..., description="Tag to add"),
    metadata: Optional[dict] = None,
    elastic_client: ElasticsearchClient = Depends(get_elastic_client)
):
    """Add tag to alert"""
    try:
        result = await elastic_client.add_alert_tag(
            alert_id=alert_id,
            tag=tag,
            metadata=metadata
        )
        return {"success": result}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/statistics/", response_model=AlertStatisticsResponse)
async def get_alert_statistics(
    time_range: str = Query("24h", description="Time range"),
    elastic_client: ElasticsearchClient = Depends(get_elastic_client)
):
    """Get alert statistics"""
    try:
        stats = await elastic_client.get_alert_statistics(time_range)
        return stats
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
```

### rest_api/schemas/api_schemas.py

```python
# rest_api/schemas/api_schemas.py

from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from datetime import datetime

class AlertListResponse(BaseModel):
    id: str
    rule_name: str
    severity: str
    risk_score: int
    timestamp: datetime
    source_ip: Optional[str]
    destination_ip: Optional[str]
    workflow_status: str

class AlertDetailResponse(BaseModel):
    id: str
    rule_id: str
    rule_name: str
    severity: str
    risk_score: int
    workflow_status: str
    timestamp: datetime
    source_ip: Optional[str]
    destination_ip: Optional[str]
    source_port: Optional[int]
    destination_port: Optional[int]
    user_name: Optional[str]
    host_name: Optional[str]
    file_hash: Optional[str]
    domain: Optional[str]
    url: Optional[str]
    message: Optional[str]
    full_payload: Dict[str, Any]
    enrichment: Optional[Dict[str, Any]]
    aggregated_risk: Optional[int]
    intel_tags: Optional[List[str]]

class AlertStatusUpdate(BaseModel):
    status: str  # open, acknowledged, closed
    comment: Optional[str] = None

class AlertStatisticsResponse(BaseModel):
    total: int
    by_severity: Dict[str, int]
    top_rules: List[Dict[str, Any]]
    top_source_ips: List[Dict[str, Any]]
    noisy_rules: Optional[List[str]]
    recommendation: Optional[str]

class CaseCreate(BaseModel):
    alert_id: str
    title: Optional[str] = None
    priority: str = "high"

class CaseResponse(BaseModel):
    id: str
    title: str
    description: str
    severity: str
    status: str
    created_at: datetime
    updated_at: datetime
    tags: List[str]
    alert_ids: List[str]

class EnrichmentRequest(BaseModel):
    ip: Optional[str] = None
    hash: Optional[str] = None
    domain: Optional[str] = None
    url: Optional[str] = None

class EnrichmentResponse(BaseModel):
    results: Dict[str, Any]
    risk_score: Optional[int]
    tags: Optional[List[str]]
```

---

## 4. Docker Configuration

### docker/docker-compose.yml

```yaml
version: '3.8'

services:
  # MCP Server
  mcp-server:
    build:
      context: ..
      dockerfile: docker/Dockerfile.mcp
    environment:
      - ELASTICSEARCH_URL=${ELASTICSEARCH_URL}
      - ELASTICSEARCH_API_KEY=${ELASTICSEARCH_API_KEY}
      - ABUSEIPDB_API_KEY=${ABUSEIPDB_API_KEY}
      - VIRUSTOTAL_API_KEY=${VIRUSTOTAL_API_KEY}
      - GREYNOISE_API_KEY=${GREYNOISE_API_KEY}
    ports:
      - "8000:8000"
    networks:
      - soc-network
    restart: unless-stopped

  # REST API Server
  rest-api:
    build:
      context: ..
      dockerfile: docker/Dockerfile.rest
    environment:
      - ELASTICSEARCH_URL=${ELASTICSEARCH_URL}
      - ELASTICSEARCH_API_KEY=${ELASTICSEARCH_API_KEY}
      - ABUSEIPDB_API_KEY=${ABUSEIPDB_API_KEY}
      - VIRUSTOTAL_API_KEY=${VIRUSTOTAL_API_KEY}
      - GREYNOISE_API_KEY=${GREYNOISE_API_KEY}
    ports:
      - "8001:8000"
    networks:
      - soc-network
    restart: unless-stopped

networks:
  soc-network:
    driver: bridge
```

### docker/Dockerfile.mcp

```dockerfile
# docker/Dockerfile.mcp

FROM python:3.10-slim

WORKDIR /app

# Install core dependencies
COPY requirements/core.txt .
COPY requirements/mcp.txt .
RUN pip install --no-cache-dir -r core.txt -r mcp.txt

# Copy source code
COPY core/ ./core/
COPY mcp_adapter/ ./mcp_adapter/
COPY config/ ./config/
COPY .env ./

# Run MCP server
CMD ["python", "-m", "mcp_adapter.server"]
```

### docker/Dockerfile.rest

```dockerfile
# docker/Dockerfile.rest

FROM python:3.10-slim

WORKDIR /app

# Install core and REST API dependencies
COPY requirements/core.txt .
COPY requirements/rest_api.txt .
RUN pip install --no-cache-dir -r core.txt -r rest_api.txt

# Copy source code
COPY core/ ./core/
COPY rest_api/ ./rest_api/
COPY config/ ./config/
COPY .env ./

# Run REST API server
CMD ["uvicorn", "rest_api.app:app", "--host", "0.0.0.0", "--port", "8000"]
```

---

## 5. Setup Scripts

### scripts/setup_mcp.py

```python
# scripts/setup_mcp.py

import asyncio
import logging
from mcp_adapter.server import MCPSecurityServer

logging.basicConfig(level=logging.INFO)

async def main():
    server = MCPSecurityServer()
    await server.run()

if __name__ == "__main__":
    asyncio.run(main())
```

### scripts/setup_rest_api.py

```python
# scripts/setup_rest_api.py

import uvicorn

if __name__ == "__main__":
    uvicorn.run(
        "rest_api.app:app",
        host="0.0.0.0",
        port=8001,
        reload=True,
        log_level="info"
    )
```

---

## 6. Requirements

### requirements/core.txt

```
aiohttp==3.9.0
pydantic==2.4.2
pydantic-settings==2.0.3
python-dotenv==1.0.0
tenacity==8.2.3
cachetools==5.3.1
```

### requirements/mcp.txt

```
mcp==0.1.0
```

### requirements/rest_api.txt

```
fastapi==0.104.1
uvicorn[standard]==0.24.0
python-multipart==0.0.6
```

---

## 7. Kullanım Örnekleri

### MCP Server Kullanımı

```python
# MCP client örneği
from mcp import Client

client = Client("localhost:8000")

# Alert listele
alerts = await client.call_tool("list_alerts", {
    "time_range": "24h",
    "severity": ["critical", "high"],
    "limit": 10
})

# Alert detayı
alert_detail = await client.call_tool("get_alert_details", {
    "alert_id": alerts[0]["id"]
})

# Enrichment
enrichment = await client.call_tool("enrich_with_external_sources", {
    "ip": "8.8.8.8"
})
```

### REST API Kullanımı

```python
# REST API örneği
import requests

# Alert listele
response = requests.get(
    "http://localhost:8001/api/v1/alerts",
    params={
        "time_range": "24h",
        "severity": ["critical", "high"],
        "limit": 10
    }
)
alerts = response.json()

# Alert detayı
alert_detail = requests.get(
    f"http://localhost:8001/api/v1/alerts/{alerts[0]['id']}",
    params={"enrich": True}
).json()

# Enrichment
enrichment = requests.post(
    "http://localhost:8001/api/v1/enrichment",
    json={"ip": "8.8.8.8"}
).json()
```