import os
import tempfile
import unittest

# Configure an isolated temporary SQLite database before importing app modules
_TEMP_DIR = tempfile.TemporaryDirectory()
os.environ["DATABASE_URL"] = f"sqlite:///{os.path.join(_TEMP_DIR.name, 'test.db')}"
os.environ["SPENDLY_AUTH_SECRET"] = "test-secret-for-unit-tests-only"

from fastapi.testclient import TestClient  # noqa: E402

from app.database import engine  # noqa: E402
from app.main import app  # noqa: E402


class SpendlyApiTestCase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls):
        cls.client.close()
        engine.dispose()
        _TEMP_DIR.cleanup()

    def _signup_and_headers(self, name: str, email: str, password: str = "secret123"):
        resp = self.client.post(
            "/api/auth/signup",
            json={"name": name, "email": email, "password": password},
        )
        self.assertEqual(resp.status_code, 201, resp.text)
        token = resp.json()["token"]
        return {"Authorization": f"Bearer {token}"}

    def test_01_health_and_security_headers(self):
        resp = self.client.get("/api/health")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["status"], "ok")
        self.assertEqual(resp.headers.get("x-content-type-options"), "nosniff")
        self.assertEqual(resp.headers.get("x-frame-options"), "DENY")

    def test_02_unauthenticated_endpoints_blocked(self):
        for path in [
            "/api/transactions",
            "/api/budgets",
            "/api/subscriptions",
            "/api/goals",
            "/api/auth/me",
        ]:
            res = self.client.get(path)
            self.assertEqual(res.status_code, 401, f"Expected 401 for {path}")

    def test_03_auth_user_isolation_and_crud(self):
        headers_a = self._signup_and_headers("Alice", "alice@test.local")
        headers_b = self._signup_and_headers("Bob", "bob@test.local")

        # Alice adds a transaction
        create_res = self.client.post(
            "/api/transactions",
            headers=headers_a,
            json={
                "title": "Zomato Lunch",
                "amount": 450.5,
                "type": "expense",
                "category": "Food",
                "date": "2026-12-12",
                "paymentMethod": "UPI",
                "description": "Lunch",
            },
        )
        self.assertEqual(create_res.status_code, 201)
        tx_id = create_res.json()["id"]

        # Bob cannot see or delete Alice's transaction
        bob_list = self.client.get("/api/transactions", headers=headers_b)
        self.assertEqual(bob_list.status_code, 200)
        self.assertEqual(len(bob_list.json()), 0)

        bob_del = self.client.delete(f"/api/transactions/{tx_id}", headers=headers_b)
        self.assertEqual(bob_del.status_code, 404)

        # Invalid negative amount rejected
        bad_tx = self.client.post(
            "/api/transactions",
            headers=headers_a,
            json={
                "title": "Negative",
                "amount": -100,
                "type": "expense",
                "category": "Food",
                "date": "2026-12-12",
                "paymentMethod": "UPI",
            },
        )
        self.assertEqual(bad_tx.status_code, 422)

    def test_04_budgets_subscriptions_goals_and_ai(self):
        headers = self._signup_and_headers("Carol", "carol@test.local")

        # Bulk transactions
        bulk_res = self.client.post(
            "/api/transactions/bulk",
            headers=headers,
            json={
                "transactions": [
                    {
                        "title": "Salary",
                        "amount": 30000,
                        "type": "income",
                        "category": "Salary",
                        "date": "2026-12-01",
                        "paymentMethod": "Bank Transfer",
                    },
                    {
                        "title": "Dinner",
                        "amount": 1800,
                        "type": "expense",
                        "category": "Food",
                        "date": "2026-12-10",
                        "paymentMethod": "UPI",
                    },
                ]
            },
        )
        self.assertEqual(bulk_res.status_code, 201)

        # Budget + duplicate conflict check
        b1 = self.client.post(
            "/api/budgets",
            headers=headers,
            json={"category": "Food", "budgetAmount": 4000, "month": 12, "year": 2026},
        )
        self.assertEqual(b1.status_code, 201)
        b_dup = self.client.post(
            "/api/budgets",
            headers=headers,
            json={"category": "Food", "budgetAmount": 5000, "month": 12, "year": 2026},
        )
        self.assertEqual(b_dup.status_code, 409)

        # Subscription
        s1 = self.client.post(
            "/api/subscriptions",
            headers=headers,
            json={
                "name": "Spotify",
                "amount": 119,
                "billingCycle": "Monthly",
                "nextPaymentDate": "2026-12-20",
                "category": "Entertainment",
                "status": "active",
            },
        )
        self.assertEqual(s1.status_code, 201)

        # Savings Goal
        g1 = self.client.post(
            "/api/goals",
            headers=headers,
            json={
                "goalName": "Emergency Fund",
                "targetAmount": 50000,
                "savedAmount": 10000,
                "targetDate": "2027-06-01",
            },
        )
        self.assertEqual(g1.status_code, 201)

        # AI Assistant grounded answer
        ai_res = self.client.post(
            "/api/ai/chat",
            headers=headers,
            json={"message": "How much did I spend on food?", "month": "2026-12", "history": []},
        )
        self.assertEqual(ai_res.status_code, 200)
        body = ai_res.json()
        self.assertIn("1,800", body["reply"])
        self.assertIn("not a certified financial advisor", body["disclaimer"])

    def test_05_account_aggregator_consent_and_dedup_sync(self):
        headers = self._signup_and_headers("Dev", "dev@test.local")

        # 1. List supported Indian banks
        banks_res = self.client.get("/api/bank-sync/banks", headers=headers)
        self.assertEqual(banks_res.status_code, 200)
        self.assertTrue(any("HDFC" in b["bankName"] for b in banks_res.json()["banks"]))

        # 2. Initiate AA consent -> PENDING
        consent_res = self.client.post(
            "/api/bank-sync/consents",
            headers=headers,
            json={
                "bankName": "HDFC Bank",
                "fipId": "HDFC-FIP",
                "aaHandle": "9876543210@finvu",
                "durationMonths": 6,
            },
        )
        self.assertEqual(consent_res.status_code, 201)
        conn_id = consent_res.json()["id"]
        self.assertEqual(consent_res.json()["consentStatus"], "PENDING")

        # Sync before approval must fail with 400
        pre_sync = self.client.post(f"/api/bank-sync/connections/{conn_id}/sync", headers=headers)
        self.assertEqual(pre_sync.status_code, 400)

        # 3. Approve consent -> ACTIVE
        approve_res = self.client.post(
            f"/api/bank-sync/consents/{conn_id}/approve",
            headers=headers,
        )
        self.assertEqual(approve_res.status_code, 200)
        self.assertEqual(approve_res.json()["consentStatus"], "ACTIVE")

        # 4. Sync 1st time adds transactions; 2nd time skips duplicates
        sync1 = self.client.post(
            f"/api/bank-sync/connections/{conn_id}/sync",
            headers=headers,
        )
        self.assertEqual(sync1.status_code, 200)
        self.assertGreater(sync1.json()["addedCount"], 0)

        sync2 = self.client.post(
            f"/api/bank-sync/connections/{conn_id}/sync",
            headers=headers,
        )
        self.assertEqual(sync2.status_code, 200)
        self.assertEqual(sync2.json()["addedCount"], 0)
        self.assertGreater(sync2.json()["skippedDuplicates"], 0)

        # 5. Pause & Revoke
        pause_res = self.client.post(
            f"/api/bank-sync/connections/{conn_id}/toggle",
            headers=headers,
        )
        self.assertEqual(pause_res.status_code, 200)
        self.assertEqual(pause_res.json()["consentStatus"], "PAUSED")

        rev_res = self.client.delete(
            f"/api/bank-sync/connections/{conn_id}",
            headers=headers,
        )
        self.assertEqual(rev_res.status_code, 204)

        # 6. Webhook updates status cleanly
        c2 = self.client.post(
            "/api/bank-sync/consents",
            headers=headers,
            json={
                "bankName": "ICICI Bank",
                "fipId": "ICICI-FIP",
                "aaHandle": "testuser@onemoney",
                "durationMonths": 3,
            },
        )
        self.assertEqual(c2.status_code, 201)
        hook = self.client.post(
            "/api/bank-sync/webhook",
            json={"consentId": c2.json()["consentId"], "status": "ACTIVE"},
        )
        self.assertEqual(hook.status_code, 200)
        self.assertTrue(hook.json()["updated"])


if __name__ == "__main__":
    unittest.main()
