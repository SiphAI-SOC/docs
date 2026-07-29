## MCP Sunucu Mimarisi (Pseudo-Code)

```
MCP Server
├── main.py (entry point)
├── mcp_server/
│   ├── __init__.py
│   ├── server.py (MCP protocol handler)
│   ├── tools/ (MCP tool definitions)
│   │   ├── elasticsearch/
│   │   │   ├── alerts.py
│   │   │   ├── cases.py
│   │   │   ├── enrichment.py
│   │   │   └── health.py
│   │   └── external/
│   │       ├── abuseipdb.py
│   │       ├── virustotal.py
│   │       └── graynoise.py (opsiyonel)
│   ├── services/ (business logic)
│   │   ├── elasticsearch_client.py
│   │   ├── external_clients.py
│   │   └── aggregator.py (sonuçları birleştirir)
│   └── models/ (Pydantic schemas)
│       ├── alert.py
│       ├── case.py
│       └── enrichment.py
└── config/
    ├── settings.py (API keys, URLs, timeouts)
    └── rate_limiter.py
```

---

## 1. MCP Server Core (server.py)

```python
# mcp_server/server.py

import asyncio
from mcp import Server, Tool, Context
from typing import Dict, Any

class MCPSecurityServer:
    def __init__(self):
        self.server = Server("soc-l1-agent")
        self.elastic = ElasticsearchService()
        self.abuseipdb = AbuseIPDBService()
        self.virustotal = VirusTotalService()
        self.aggregator = EnrichmentAggregator()
        
        self._register_tools()
    
    def _register_tools(self):
        # ALERT MANAGEMENT TOOLS
        @self.server.tool("list_alerts")
        async def list_alerts(
            time_range: str = "24h",
            severity: list[str] = ["critical", "high"],
            status: str = "open",
            limit: int = 50
        ) -> list[Alert]:
            """Get alerts from Elasticsearch Security"""
            return await self.elastic.get_alerts(
                time_range=time_range,
                severity=severity,
                status=status,
                limit=limit
            )
        
        @self.server.tool("get_alert_details")
        async def get_alert_details(alert_id: str) -> AlertDetail:
            """Get full alert payload with context"""
            alert = await self.elastic.get_alert_by_id(alert_id)
            
            # Automatically enrich if suspicious
            if alert.risk_score > 60:
                alert = await self.aggregator.enrich_alert(alert)
            
            return alert
        
        @self.server.tool("update_alert_status")
        async def update_alert_status(
            alert_ids: list[str],
            new_status: str,  # "acknowledged", "closed"
            comment: str = None
        ) -> BulkUpdateResult:
            """Update workflow status of alerts"""
            return await self.elastic.bulk_update_status(
                alert_ids=alert_ids,
                status=new_status,
                comment=comment
            )
        
        @self.server.tool("mark_false_positive")
        async def mark_false_positive(
            alert_id: str,
            reason: str
        ) -> bool:
            """Mark alert as false positive"""
            return await self.elastic.add_tag(
                alert_id=alert_id,
                tag="false-positive",
                metadata={"reason": reason}
            )
        
        # CASE MANAGEMENT TOOLS
        @self.server.tool("create_case_from_alert")
        async def create_case_from_alert(
            alert_id: str,
            case_title: str = None,
            priority: str = "high"
        ) -> Case:
            """Create new case and link alert"""
            alert = await self.elastic.get_alert_by_id(alert_id)
            return await self.elastic.create_case(
                alert=alert,
                title=case_title or f"Alert {alert_id}",
                priority=priority
            )
        
        @self.server.tool("add_case_note")
        async def add_case_note(
            case_id: str,
            note: str
        ) -> bool:
            """Add analyst note to case"""
            return await self.elastic.add_note(case_id, note)
        
        # ENRICHMENT TOOLS
        @self.server.tool("enrich_with_external_sources")
        async def enrich_with_external_sources(
            ip: str = None,
            hash: str = None,
            domain: str = None
        ) -> EnrichmentResult:
            """Get threat intelligence from external APIs"""
            tasks = []
            result = {}
            
            if ip:
                tasks.append(("abuseipdb", self.abuseipdb.check_ip(ip)))
                tasks.append(("virustotal", self.virustotal.check_ip(ip)))
                tasks.append(("graynoise", self.graynoise.check_ip(ip)))
            
            if hash:
                tasks.append(("virustotal_hash", self.virustotal.check_hash(hash)))
            
            if domain:
                tasks.append(("virustotal_domain", self.virustotal.check_domain(domain)))
            
            # Parallel execution with timeout
            for name, task in tasks:
                try:
                    result[name] = await asyncio.wait_for(task, timeout=10.0)
                except asyncio.TimeoutError:
                    result[name] = {"error": "timeout"}
                except Exception as e:
                    result[name] = {"error": str(e)}
            
            return EnrichmentResult(**result)
        
        # AGGREGATION TOOLS
        @self.server.tool("get_alert_statistics")
        async def get_alert_statistics(time_range: str = "24h") -> Dict[str, Any]:
            """Get aggregated stats for decision making"""
            stats = await self.elastic.get_aggregations(time_range)
            
            # Identify noisy rules (more than 50 alerts in 24h)
            noisy_rules = [
                rule for rule, count in stats["by_rule"].items()
                if count > 50
            ]
            
            return {
                "total_alerts": stats["total"],
                "by_severity": stats["by_severity"],
                "top_rules": stats["top_rules"][:5],
                "noisy_rules": noisy_rules,
                "recommendation": f"{len(noisy_rules)} rules are generating high volume"
            }
        
        # HEALTH CHECK
        @self.server.tool("health_check")
        async def health_check() -> Dict[str, bool]:
            """Check system health"""
            elastic_ok = await self.elastic.ping()
            return {
                "elasticsearch": elastic_ok,
                "abuseipdb": self.abuseipdb.is_available(),
                "virustotal": self.virustotal.is_available()
            }
    
    async def run(self):
        """Start MCP server"""
        await self.server.start()
```

---

## 2. Elasticsearch Service (elasticsearch_client.py)

```python
# mcp_server/services/elasticsearch_client.py

import aiohttp
import asyncio
from datetime import datetime, timedelta
from typing import List, Dict, Any

class ElasticsearchService:
    def __init__(self, config):
        self.host = config.ELASTICSEARCH_URL
        self.api_key = config.ELASTICSEARCH_API_KEY
        self.session = None
        self.max_retries = 3
    
    async def _request(self, method: str, path: str, data: dict = None):
        """Generic Elasticsearch request with retry logic"""
        url = f"{self.host}/{path}"
        headers = {
            "Authorization": f"ApiKey {self.api_key}",
            "Content-Type": "application/json"
        }
        
        for attempt in range(self.max_retries):
            try:
                async with self.session.request(
                    method, url, json=data, headers=headers, timeout=30
                ) as resp:
                    resp.raise_for_status()
                    return await resp.json()
            except Exception as e:
                if attempt == self.max_retries - 1:
                    raise
                await asyncio.sleep(2 ** attempt)  # exponential backoff
    
    async def get_alerts(self, time_range: str = "24h", **filters) -> List[Alert]:
        """Query alerts from .siem-signals-* indices"""
        # Build time range filter
        end_time = datetime.utcnow()
        if time_range.endswith("h"):
            hours = int(time_range[:-1])
            start_time = end_time - timedelta(hours=hours)
        elif time_range.endswith("d"):
            days = int(time_range[:-1])
            start_time = end_time - timedelta(days=days)
        else:
            start_time = end_time - timedelta(hours=24)
        
        # Build Elasticsearch query DSL
        query = {
            "size": filters.get("limit", 50),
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
                                "kibana.alert.workflow_status": filters.get("status", ["open"])
                            }
                        }
                    ],
                    "should": []
                }
            },
            "sort": [{"@timestamp": "desc"}]
        }
        
        # Add severity filter if provided
        if filters.get("severity"):
            query["query"]["bool"]["filter"].append({
                "terms": {
                    "kibana.alert.severity": filters["severity"]
                }
            })
        
        # Add risk score filter if provided
        if filters.get("min_risk_score"):
            query["query"]["bool"]["filter"].append({
                "range": {
                    "kibana.alert.risk_score": {"gte": filters["min_risk_score"]}
                }
            })
        
        # Execute query
        result = await self._request(
            "POST",
            ".siem-signals-*/_search",
            data=query
        )
        
        # Parse hits
        alerts = []
        for hit in result.get("hits", {}).get("hits", []):
            alerts.append(Alert.from_elasticsearch(hit))
        
        return alerts
    
    async def get_alert_by_id(self, alert_id: str) -> AlertDetail:
        """Get full alert document by ID"""
        result = await self._request(
            "GET",
            f".siem-signals-*/_doc/{alert_id}"
        )
        return AlertDetail.from_elasticsearch(result)
    
    async def bulk_update_status(
        self, 
        alert_ids: List[str], 
        status: str, 
        comment: str = None
    ) -> BulkUpdateResult:
        """Update workflow status for multiple alerts"""
        # Build bulk update payload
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
        
        result = await self._request(
            "POST",
            "_bulk",
            data={"operations": operations}  # Will be serialized to ndjson
        )
        
        return BulkUpdateResult(
            total=len(alert_ids),
            failed=result.get("errors", False)
        )
    
    async def add_tag(self, alert_id: str, tag: str, metadata: dict = None):
        """Add tag to alert (for false positives, suppression etc.)"""
        update_data = {
            "doc": {
                "kibana.alert.workflow_tags": [tag],
                "kibana.alert.workflow_metadata": metadata or {}
            }
        }
        
        await self._request(
            "POST",
            f".siem-signals-*/_update/{alert_id}",
            data=update_data
        )
        return True
    
    async def create_case(self, alert: Alert, title: str, priority: str) -> Case:
        """Create case in Elasticsearch Cases plugin"""
        # First, get the case plugin endpoint
        case_data = {
            "title": title,
            "description": f"Alert triggered by rule: {alert.rule_name}\n"
                          f"Severity: {alert.severity}\n"
                          f"Risk Score: {alert.risk_score}\n"
                          f"Source IP: {alert.source_ip}\n"
                          f"Timestamp: {alert.timestamp}",
            "severity": priority,
            "tags": ["AI-generated", "auto-triage"],
            "connector": None,
            "settings": {"syncAlerts": True}
        }
        
        result = await self._request(
            "POST",
            "api/cases",
            data=case_data
        )
        
        case_id = result.get("id")
        
        # Link the alert to this case
        await self._request(
            "POST",
            f"api/cases/{case_id}/alerts",
            data={"alertIds": [alert.id]}
        )
        
        return Case.from_elasticsearch(result)
    
    async def add_note(self, case_id: str, note: str) -> bool:
        """Add note to case"""
        await self._request(
            "POST",
            f"api/cases/{case_id}/notes",
            data={"note": note}
        )
        return True
    
    async def get_aggregations(self, time_range: str) -> Dict[str, Any]:
        """Get alert statistics and aggregations"""
        # Build aggregation query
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
        
        result = await self._request(
            "POST",
            ".siem-signals-*/_search",
            data=query
        )
        
        return {
            "total": result["aggregations"]["total"]["value"],
            "by_severity": {
                bucket["key"]: bucket["doc_count"]
                for bucket in result["aggregations"]["by_severity"]["buckets"]
            },
            "top_rules": [
                {"rule": bucket["key"], "count": bucket["doc_count"]}
                for bucket in result["aggregations"]["by_rule"]["buckets"]
            ],
            "top_source_ips": [
                {"ip": bucket["key"], "count": bucket["doc_count"]}
                for bucket in result["aggregations"]["by_source_ip"]["buckets"]
            ]
        }
    
    async def ping(self) -> bool:
        """Health check"""
        try:
            await self._request("GET", "_cluster/health")
            return True
        except:
            return False
```

---

## 3. External Services (external_clients.py)

```python
# mcp_server/services/external_clients.py

import aiohttp
import asyncio
from typing import Optional

class RateLimiter:
    """Simple rate limiter for API quotas"""
    def __init__(self, calls_per_minute: int):
        self.calls_per_minute = calls_per_minute
        self.semaphore = asyncio.Semaphore(calls_per_minute)
        self.last_reset = datetime.utcnow()
    
    async def acquire(self):
        now = datetime.utcnow()
        if (now - self.last_reset).seconds >= 60:
            self.semaphore = asyncio.Semaphore(self.calls_per_minute)
            self.last_reset = now
        
        await self.semaphore.acquire()
    
    def release(self):
        self.semaphore.release()

class AbuseIPDBService:
    def __init__(self, config):
        self.api_key = config.ABUSEIPDB_API_KEY
        self.base_url = "https://api.abuseipdb.com/api/v2"
        self.rate_limiter = RateLimiter(60)  # 60 calls per minute
        self.cache = {}  # Simple in-memory cache
    
    async def check_ip(self, ip: str, max_age_minutes: int = 5) -> dict:
        """Check IP against AbuseIPDB"""
        # Check cache first
        cache_key = f"abuse_{ip}"
        if cache_key in self.cache:
            cached, timestamp = self.cache[cache_key]
            if (datetime.utcnow() - timestamp).seconds < max_age_minutes * 60:
                return cached
        
        await self.rate_limiter.acquire()
        
        try:
            async with aiohttp.ClientSession() as session:
                params = {
                    "ipAddress": ip,
                    "maxAgeInDays": 90,
                    "verbose": True
                }
                headers = {
                    "Key": self.api_key,
                    "Accept": "application/json"
                }
                
                async with session.get(
                    f"{self.base_url}/check",
                    params=params,
                    headers=headers,
                    timeout=15
                ) as resp:
                    if resp.status == 429:  # Rate limited
                        await asyncio.sleep(5)
                        return await self.check_ip(ip, max_age_minutes)
                    
                    data = await resp.json()
                    
                    # Parse and normalize response
                    result = {
                        "ip": ip,
                        "is_abuse": data["data"]["abuseConfidenceScore"] > 30,
                        "confidence_score": data["data"]["abuseConfidenceScore"],
                        "categories": data["data"]["categories"],
                        "country": data["data"].get("countryCode"),
                        "isp": data["data"].get("isp"),
                        "domain": data["data"].get("domain"),
                        "total_reports": data["data"]["totalReports"],
                        "last_reported": data["data"].get("lastReportedAt"),
                        "is_public": data["data"].get("isPublic", True)
                    }
                    
                    # Update cache
                    self.cache[cache_key] = (result, datetime.utcnow())
                    
                    return result
                    
        except asyncio.TimeoutError:
            return {"error": "timeout", "ip": ip}
        except Exception as e:
            return {"error": str(e), "ip": ip}
        finally:
            self.rate_limiter.release()

class VirusTotalService:
    def __init__(self, config):
        self.api_key = config.VIRUSTOTAL_API_KEY
        self.base_url = "https://www.virustotal.com/api/v3"
        self.rate_limiter = RateLimiter(4)  # 4 calls per minute for free tier
        self.cache = {}
    
    async def check_ip(self, ip: str) -> dict:
        """Check IP against VirusTotal"""
        cache_key = f"vt_ip_{ip}"
        if cache_key in self.cache:
            cached, timestamp = self.cache[cache_key]
            if (datetime.utcnow() - timestamp).seconds < 300:  # 5 min cache
                return cached
        
        await self.rate_limiter.acquire()
        
        try:
            async with aiohttp.ClientSession() as session:
                headers = {
                    "x-apikey": self.api_key,
                    "Accept": "application/json"
                }
                
                async with session.get(
                    f"{self.base_url}/ip_addresses/{ip}",
                    headers=headers,
                    timeout=15
                ) as resp:
                    if resp.status == 429:
                        await asyncio.sleep(10)
                        return await self.check_ip(ip)
                    
                    if resp.status == 404:
                        return {"ip": ip, "found": False}
                    
                    data = await resp.json()
                    attributes = data["data"]["attributes"]
                    
                    # Parse virus total stats
                    result = {
                        "ip": ip,
                        "found": True,
                        "malicious_count": attributes.get("last_analysis_stats", {}).get("malicious", 0),
                        "suspicious_count": attributes.get("last_analysis_stats", {}).get("suspicious", 0),
                        "total_scanners": sum(attributes.get("last_analysis_stats", {}).values()),
                        "asn": attributes.get("asn"),
                        "country": attributes.get("country"),
                        "reputation": attributes.get("reputation"),
                        "last_analysis_date": attributes.get("last_analysis_date"),
                        "is_malicious": attributes.get("last_analysis_stats", {}).get("malicious", 0) > 3
                    }
                    
                    self.cache[cache_key] = (result, datetime.utcnow())
                    return result
                    
        except Exception as e:
            return {"error": str(e), "ip": ip}
        finally:
            self.rate_limiter.release()
    
    async def check_hash(self, file_hash: str) -> dict:
        """Check file hash against VirusTotal"""
        # Similar implementation as check_ip but for files endpoint
        # ...
        
    async def check_domain(self, domain: str) -> dict:
        """Check domain against VirusTotal"""
        # Similar implementation as check_ip but for domains endpoint
        # ...

class GreyNoiseService:
    def __init__(self, config):
        self.api_key = config.GREYNOISE_API_KEY
        self.base_url = "https://api.greynoise.io/v3/community"
        self.rate_limiter = RateLimiter(30)
        self.cache = {}
    
    async def check_ip(self, ip: str) -> dict:
        """Check if IP is background noise or targeted"""
        cache_key = f"gn_{ip}"
        if cache_key in self.cache:
            cached, timestamp = self.cache[cache_key]
            if (datetime.utcnow() - timestamp).seconds < 3600:  # 1 hour cache
                return cached
        
        await self.rate_limiter.acquire()
        
        try:
            async with aiohttp.ClientSession() as session:
                headers = {
                    "key": self.api_key,
                    "Accept": "application/json"
                }
                
                async with session.get(
                    f"{self.base_url}/{ip}",
                    headers=headers,
                    timeout=10
                ) as resp:
                    if resp.status == 404:
                        return {"ip": ip, "classification": "unknown"}
                    
                    data = await resp.json()
                    
                    result = {
                        "ip": ip,
                        "classification": data.get("classification"),  # "benign", "malicious", "unknown"
                        "noise": data.get("noise", False),
                        "riot": data.get("riot", False),
                        "last_seen": data.get("last_seen"),
                        "name": data.get("name"),
                        "link": data.get("link")
                    }
                    
                    self.cache[cache_key] = (result, datetime.utcnow())
                    return result
                    
        except Exception as e:
            return {"error": str(e), "ip": ip}
        finally:
            self.rate_limiter.release()
```

---

## 4. Enrichment Aggregator (aggregator.py)

```python
# mcp_server/services/aggregator.py

import asyncio
from typing import Dict, Any

class EnrichmentAggregator:
    """Parallel enrichment of alerts with external sources"""
    
    def __init__(self):
        self.services = {
            "abuseipdb": AbuseIPDBService(config),
            "virustotal": VirusTotalService(config),
            "graynoise": GreyNoiseService(config)
        }
    
    async def enrich_alert(self, alert: Alert) -> AlertDetail:
        """Enrich an alert with all available external sources"""
        
        # Extract IOCs from alert
        iocs = {
            "ips": [],
            "hashes": [],
            "domains": []
        }
        
        # Extract source/destination IPs
        if hasattr(alert, "source_ip"):
            iocs["ips"].append(alert.source_ip)
        if hasattr(alert, "destination_ip"):
            iocs["ips"].append(alert.destination_ip)
        
        # Extract file hashes
        if hasattr(alert, "file_hash"):
            iocs["hashes"].append(alert.file_hash)
        
        # Extract domains
        if hasattr(alert, "domain"):
            iocs["domains"].append(alert.domain)
        
        # Build enrichment tasks
        tasks = []
        
        # Unique IPs (max 5)
        for ip in list(set(iocs["ips"]))[:5]:
            tasks.append(("enrich_ip", ip, self._enrich_ip(ip)))
        
        # Hashes (max 3)
        for hash in list(set(iocs["hashes"]))[:3]:
            tasks.append(("enrich_hash", hash, self._enrich_hash(hash)))
        
        # Domains (max 3)
        for domain in list(set(iocs["domains"]))[:3]:
            tasks.append(("enrich_domain", domain, self._enrich_domain(domain)))
        
        # Execute all tasks in parallel with timeout
        results = {}
        for ioc_type, value, task in tasks:
            try:
                results[f"{ioc_type}_{value}"] = await asyncio.wait_for(
                    task, timeout=12.0
                )
            except asyncio.TimeoutError:
                results[f"{ioc_type}_{value}"] = {"error": "timeout"}
            except Exception as e:
                results[f"{ioc_type}_{value}"] = {"error": str(e)}
        
        # Add enrichment to alert
        alert.enrichment = results
        
        # Calculate aggregate risk
        alert.aggregated_risk = self._calculate_risk(results)
        
        # Add intelligence tags
        alert.intel_tags = self._extract_tags(results)
        
        return alert
    
    async def _enrich_ip(self, ip: str) -> Dict[str, Any]:
        """Parallel enrichment for a single IP"""
        abuse_task = self.services["abuseipdb"].check_ip(ip)
        vt_task = self.services["virustotal"].check_ip(ip)
        gn_task = self.services["graynoise"].check_ip(ip)
        
        abuse, vt, gn = await asyncio.gather(
            abuse_task, vt_task, gn_task,
            return_exceptions=True
        )
        
        return {
            "abuseipdb": abuse if not isinstance(abuse, Exception) else {"error": str(abuse)},
            "virustotal": vt if not isinstance(vt, Exception) else {"error": str(vt)},
            "graynoise": gn if not isinstance(gn, Exception) else {"error": str(gn)}
        }
    
    async def _enrich_hash(self, hash: str) -> Dict[str, Any]:
        """Enrich a file hash"""
        vt_task = self.services["virustotal"].check_hash(hash)
        vt = await vt_task
        return {"virustotal": vt}
    
    async def _enrich_domain(self, domain: str) -> Dict[str, Any]:
        """Enrich a domain"""
        vt_task = self.services["virustotal"].check_domain(domain)
        vt = await vt_task
        return {"virustotal": vt}
    
    def _calculate_risk(self, results: dict) -> int:
        """Calculate aggregated risk score based on enrichments"""
        risk_score = 0
        
        for key, value in results.items():
            # Check AbuseIPDB confidence
            if "abuseipdb" in key and isinstance(value, dict):
                if value.get("confidence_score", 0) > 80:
                    risk_score += 30
                elif value.get("confidence_score", 0) > 50:
                    risk_score += 15
            
            # Check VirusTotal malicious
            if "virustotal" in key and isinstance(value, dict):
                if value.get("malicious_count", 0) > 5:
                    risk_score += 25
                elif value.get("malicious_count", 0) > 2:
                    risk_score += 10
            
            # Check GreyNoise classification
            if "graynoise" in key and isinstance(value, dict):
                if value.get("classification") == "malicious":
                    risk_score += 20
                elif value.get("classification") == "unknown":
                    risk_score += 5
        
        return min(risk_score, 100)  # Cap at 100
    
    def _extract_tags(self, results: dict) -> List[str]:
        """Extract intelligence tags from enrichment"""
        tags = set()
        
        for key, value in results.items():
            if "abuseipdb" in key and isinstance(value, dict):
                if value.get("confidence_score", 0) > 70:
                    tags.add("abuseipdb-high-confidence")
                if value.get("categories"):
                    tags.add(f"abuse-category-{value['categories'][0]}")
            
            if "virustotal" in key and isinstance(value, dict):
                if value.get("malicious_count", 0) > 3:
                    tags.add("vt-malicious")
                if value.get("suspicious_count", 0) > 3:
                    tags.add("vt-suspicious")
            
            if "graynoise" in key and isinstance(value, dict):
                if value.get("classification") == "malicious":
                    tags.add("graynoise-malicious")
                elif value.get("noise"):
                    tags.add("graynoise-background-noise")
        
        return list(tags)
```

---

## 5. Data Models (models/)

```python
# mcp_server/models/alert.py

from pydantic import BaseModel
from datetime import datetime
from typing import List, Optional, Dict, Any

class Alert(BaseModel):
    id: str
    rule_id: str
    rule_name: str
    severity: str  # critical, high, medium, low
    risk_score: int
    workflow_status: str  # open, acknowledged, closed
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
    
    @classmethod
    def from_elasticsearch(cls, hit: dict):
        source = hit["_source"]
        return cls(
            id=hit["_id"],
            rule_id=source.get("kibana.alert.rule.rule_id"),
            rule_name=source.get("kibana.alert.rule.name"),
            severity=source.get("kibana.alert.severity"),
            risk_score=source.get("kibana.alert.risk_score", 0),
            workflow_status=source.get("kibana.alert.workflow_status", "open"),
            timestamp=source.get("@timestamp"),
            source_ip=source.get("source", {}).get("ip"),
            destination_ip=source.get("destination", {}).get("ip"),
            source_port=source.get("source", {}).get("port"),
            destination_port=source.get("destination", {}).get("port"),
            user_name=source.get("user", {}).get("name"),
            host_name=source.get("host", {}).get("name"),
            file_hash=source.get("file", {}).get("hash", {}).get("sha256"),
            domain=source.get("domain", {}).get("name"),
            url=source.get("url", {}).get("full"),
            message=source.get("message")
        )

class AlertDetail(Alert):
    full_payload: Dict[str, Any]
    related_events: List[Dict[str, Any]]
    enrichment: Optional[Dict[str, Any]]
    aggregated_risk: Optional[int]
    intel_tags: Optional[List[str]]
    
    @classmethod
    def from_elasticsearch(cls, result: dict):
        source = result["_source"]
        base = Alert.from_elasticsearch(result)
        return cls(
            **base.dict(),
            full_payload=source,
            related_events=[]  # Would need separate query
        )

class BulkUpdateResult(BaseModel):
    total: int
    failed: bool
    failed_count: Optional[int]
    success_count: Optional[int]
```

```python
# mcp_server/models/case.py

from pydantic import BaseModel
from datetime import datetime
from typing import List, Optional

class Case(BaseModel):
    id: str
    title: str
    description: str
    severity: str  # low, medium, high, critical
    status: str  # open, in-progress, closed
    created_at: datetime
    updated_at: datetime
    tags: List[str]
    alert_ids: List[str]
    notes: List[dict]
    
    @classmethod
    def from_elasticsearch(cls, data: dict):
        return cls(
            id=data["id"],
            title=data["title"],
            description=data["description"],
            severity=data.get("severity", "medium"),
            status=data.get("status", "open"),
            created_at=data.get("created_at"),
            updated_at=data.get("updated_at"),
            tags=data.get("tags", []),
            alert_ids=data.get("alerts", []),
            notes=data.get("notes", [])
        )
```

```python
# mcp_server/models/enrichment.py

from pydantic import BaseModel
from typing import Optional, Dict, Any

class EnrichmentResult(BaseModel):
    source: str
    query: str
    data: Dict[str, Any]
    is_malicious: Optional[bool]
    confidence: Optional[int]
    error: Optional[str]
```

---

## 6. Configuration (config/settings.py)

```python
# config/settings.py

import os
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    # Elasticsearch
    ELASTICSEARCH_URL: str = os.getenv("ELASTICSEARCH_URL", "https://localhost:9200")
    ELASTICSEARCH_API_KEY: str = os.getenv("ELASTICSEARCH_API_KEY")
    
    # AbuseIPDB
    ABUSEIPDB_API_KEY: str = os.getenv("ABUSEIPDB_API_KEY")
    ABUSEIPDB_RATE_LIMIT: int = 60  # calls per minute
    
    # VirusTotal
    VIRUSTOTAL_API_KEY: str = os.getenv("VIRUSTOTAL_API_KEY")
    VIRUSTOTAL_RATE_LIMIT: int = 4  # calls per minute (free tier)
    
    # GreyNoise (optional)
    GREYNOISE_API_KEY: str = os.getenv("GREYNOISE_API_KEY", "")
    
    # General
    REQUEST_TIMEOUT: int = 30
    MAX_RETRIES: int = 3
    CACHE_TTL: int = 300  # 5 minutes
    
    class Config:
        env_file = ".env"

settings = Settings()
```

---

## 7. Main Entry Point (main.py)

```python
# main.py

import asyncio
import logging
from mcp_server.server import MCPSecurityServer

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

async def main():
    server = MCPSecurityServer()
    
    logger.info("Starting SOC L1 AI Agent MCP Server...")
    
    try:
        await server.run()
    except KeyboardInterrupt:
        logger.info("Shutting down server...")
    except Exception as e:
        logger.error(f"Server error: {e}")
        raise

if __name__ == "__main__":
    asyncio.run(main())
```

---

## 8. MCP Tool Definition Format

MCP sunucusu, her tool'u şu formatta tanımlamalıdır:

```python
# MCP tool definition schema
{
    "name": "list_alerts",
    "description": "Get alerts from Elasticsearch Security with filtering options",
    "parameters": {
        "type": "object",
        "properties": {
            "time_range": {
                "type": "string",
                "description": "Time range: 1h, 12h, 24h, 7d",
                "default": "24h"
            },
            "severity": {
                "type": "array",
                "items": {"type": "string", "enum": ["critical", "high", "medium", "low"]},
                "description": "Filter by severity levels",
                "default": ["critical", "high"]
            },
            "status": {
                "type": "string",
                "enum": ["open", "acknowledged", "closed"],
                "description": "Filter by workflow status",
                "default": "open"
            },
            "limit": {
                "type": "integer",
                "description": "Maximum number of alerts to return",
                "default": 50,
                "minimum": 1,
                "maximum": 200
            }
        }
    },
    "output_schema": {
        "type": "array",
        "items": {
            "type": "object",
            "properties": {
                "id": {"type": "string"},
                "rule_name": {"type": "string"},
                "severity": {"type": "string"},
                "risk_score": {"type": "integer"},
                "timestamp": {"type": "string", "format": "date-time"},
                "source_ip": {"type": "string"}
            }
        }
    }
}
```

---

## Bu Tasarımın Avantajları

1. **Modülerlik**: Her servis (Elasticsearch, AbuseIPDB, VT) ayrı katmanda, kolay test ve bakım
2. **Paralel Çalışma**: Dış API sorguları `asyncio.gather` ile eşzamanlı çalışır, toplam süreyi azaltır
3. **Cache Katmanı**: Aynı IP/hash tekrar sorgulanırsa cache'den döner, API kotasından tasarruf
4. **Rate Limiting**: Her API'nin kotasına göre semaphore ile sınırlama
5. **Retry & Timeout**: 3 deneme, exponential backoff, 30 sn timeout
6. **Hata Yönetimi**: API hataları alert'i düşürmez, sadece o kısım "unavailable" olarak işaretlenir
7. **Risk Aggregation**: Birden çok kaynaktan gelen veriyi tek bir risk skorunda birleştirir
8. **Intel Tags**: Otomatik etiketleme ile hızlı triyaj (ör. "vt-malicious", "abuseipdb-high-confidence")

Bu yapıyla AI Agent, **tek bir MCP çağrısıyla** bir alarmı alıp, tüm dış kaynaklardan zenginleştirip, risk skorunu hesaplayıp, durum güncellemesi yapabilir.