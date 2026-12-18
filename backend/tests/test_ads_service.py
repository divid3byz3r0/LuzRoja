from datetime import datetime, timezone

from app.ads import service


class _FakeResult:
    def __init__(self, rows):
        self._rows = rows

    def all(self):
        return self._rows


class _FakeSession:
    def __init__(self, total=0, rows=None):
        self._total = total
        self._rows = rows or []

    def scalar(self, _stmt):
        return self._total

    def execute(self, _stmt):
        return _FakeResult(self._rows)


class _FakeAd:
    def __init__(self):
        self.id = "11111111-1111-1111-1111-111111111111"
        self.model_id = "22222222-2222-2222-2222-222222222222"
        self.title = "Test ad"
        self.description = "Desc"
        self.services = {"massage": True}
        self.tier = "free"
        self.premium_expires_at = None
        self.status = "published"
        self.view_count = 3
        self.created_at = datetime.now(timezone.utc)
        self.updated_at = datetime.now(timezone.utc)


def test_get_ranked_ads_returns_locked_contract(monkeypatch):
    fake = _FakeSession(total=1, rows=[(_FakeAd(), 0)])
    monkeypatch.setattr(service.db, "session", fake)

    result = service.get_ranked_ads(page=2, page_size=10, status="published")

    assert set(result.keys()) == {"items", "total", "page", "pageSize"}
    assert result["total"] == 1
    assert result["page"] == 2
    assert result["pageSize"] == 10
    assert isinstance(result["items"], list)
    assert result["items"][0]["id"] == "11111111-1111-1111-1111-111111111111"
    assert result["items"][0]["tier"] == "free"


def test_get_ranked_ads_normalizes_pagination(monkeypatch):
    fake = _FakeSession(total=0, rows=[])
    monkeypatch.setattr(service.db, "session", fake)

    result = service.get_ranked_ads(page=0, page_size=999)

    assert result["page"] == 1
    assert result["pageSize"] == 100
