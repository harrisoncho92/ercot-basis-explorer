"""ERCOT Public API client (stdlib only).

Auth (developer.ercot.com, "Registration and Authentication"):
  1. Subscription key from apiexplorer.ercot.com -> Products -> Public API -> Subscribe -> Profile -> Primary key
  2. ID token: POST to the B2C ROPC endpoint below with username/password. Valid 1 hour, no refresh.
  3. Every request: headers Ocp-Apim-Subscription-Key + Authorization: Bearer <id_token>.
Limits: 30 requests/minute; US-only access; historic file downloads max 1,000 files per call.
Terms: accounts must not be created by bots; store downloads locally instead of re-downloading.

Credentials come from env vars (or a git-ignored .env in the repo root):
  ERCOT_USERNAME, ERCOT_PASSWORD, ERCOT_SUBSCRIPTION_KEY
"""
from __future__ import annotations

import json
import os
import time
import urllib.parse
import urllib.request
from datetime import date

TOKEN_URL = ("https://ercotb2c.b2clogin.com/ercotb2c.onmicrosoft.com/"
             "B2C_1_PUBAPI-ROPC-FLOW/oauth2/v2.0/token")
CLIENT_ID = "fec253ea-0d06-4272-a5e6-b478baeecd70"
BASE = "https://api.ercot.com/api/public-reports"
SPP_ENDPOINT = "/np6-905-cd/spp_node_zone_hub"
MIN_SECONDS_BETWEEN_CALLS = 2.1  # stay under 30 req/min


def load_dotenv(path: str) -> None:
    if not os.path.exists(path):
        return
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def get_id_token(username: str, password: str) -> str:
    body = urllib.parse.urlencode({
        "username": username, "password": password, "grant_type": "password",
        "scope": f"openid {CLIENT_ID} offline_access", "client_id": CLIENT_ID,
        "response_type": "id_token",
    }).encode()
    req = urllib.request.Request(TOKEN_URL, data=body, method="POST",
                                 headers={"Content-Type": "application/x-www-form-urlencoded"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)["id_token"]


class Client:
    def __init__(self, username: str, password: str, subscription_key: str):
        self._u, self._p, self._key = username, password, subscription_key
        self._token, self._token_at, self._last_call = None, 0.0, 0.0

    @classmethod
    def from_env(cls, dotenv: str | None = None) -> "Client":
        if dotenv:
            load_dotenv(dotenv)
        missing = [k for k in ("ERCOT_USERNAME", "ERCOT_PASSWORD", "ERCOT_SUBSCRIPTION_KEY") if not os.environ.get(k)]
        if missing:
            raise SystemExit(f"missing env vars: {', '.join(missing)} (see README: ERCOT Public API)")
        return cls(os.environ["ERCOT_USERNAME"], os.environ["ERCOT_PASSWORD"], os.environ["ERCOT_SUBSCRIPTION_KEY"])

    def _auth(self) -> str:
        if not self._token or time.time() - self._token_at > 50 * 60:
            self._token, self._token_at = get_id_token(self._u, self._p), time.time()
        return self._token

    def get(self, path: str, params: dict) -> dict:
        wait = MIN_SECONDS_BETWEEN_CALLS - (time.time() - self._last_call)
        if wait > 0:
            time.sleep(wait)
        url = BASE + path + "?" + urllib.parse.urlencode(params)
        for attempt in range(5):
            req = urllib.request.Request(url, headers={
                "Ocp-Apim-Subscription-Key": self._key, "Authorization": f"Bearer {self._auth()}"})
            try:
                self._last_call = time.time()
                with urllib.request.urlopen(req, timeout=120) as r:
                    return json.load(r)
            except urllib.error.HTTPError as e:
                if e.code == 429:
                    time.sleep(30 * (attempt + 1))
                    continue
                if e.code == 401 and attempt == 0:
                    self._token = None
                    continue
                raise
        raise RuntimeError(f"gave up after retries: {url}")


def fetch_spp_pages(client: Client, point: str, start: date, end: date, raw_dir: str,
                    page_size: int = 50000) -> list[str]:
    """Download all pages for one settlement point and save raw JSON (download once, keep locally)."""
    os.makedirs(raw_dir, exist_ok=True)
    saved, page = [], 1
    while True:
        params = {"settlementPoint": point, "deliveryDateFrom": start.isoformat(),
                  "deliveryDateTo": end.isoformat(), "size": page_size, "page": page}
        js = client.get(SPP_ENDPOINT, params)
        fn = os.path.join(raw_dir, f"spp_{point}_{start}_{end}_p{page:04d}.json")
        with open(fn, "w", encoding="utf-8") as f:
            json.dump(js, f)
        saved.append(fn)
        total_pages = int(js.get("_meta", {}).get("totalPages", 1) or 1)
        if page >= total_pages:
            return saved
        page += 1


def api_json_to_csv_text(js: dict) -> str:
    """Convert one API page to the same CSV layout as the MIS files, so ingest.py handles both."""
    names = [f["name"] for f in js["fields"]]
    idx = {n.lower(): i for i, n in enumerate(names)}

    def col(row, key):
        return row[idx[key.lower()]]

    lines = ["DeliveryDate,DeliveryHour,DeliveryInterval,SettlementPointName,SettlementPointType,SettlementPointPrice,DSTFlag"]
    for row in js.get("data", []):
        y, m, d = str(col(row, "deliveryDate"))[:10].split("-")
        dst = col(row, "DSTFlag")
        dst = "Y" if dst in (True, "Y", "y", "true", "True") else "N"
        lines.append(f"{m}/{d}/{y},{col(row, 'deliveryHour')},{col(row, 'deliveryInterval')},"
                     f"{col(row, 'settlementPoint')},{col(row, 'settlementPointType')},"
                     f"{col(row, 'settlementPointPrice')},{dst}")
    return "\n".join(lines) + "\n"
