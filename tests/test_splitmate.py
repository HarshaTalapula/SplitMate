from __future__ import annotations

from datetime import datetime
from decimal import Decimal
import tempfile
import unittest
import os

from app import create_app
from splitmate.calculations import (
    build_readable_summary,
    calculate_group_summary,
    compute_settlements,
)
from splitmate.money import (
    MoneyValidationError,
    format_money,
    parse_decimal_amount,
    split_equally,
    validate_custom_shares,
)
from splitmate.storage import SplitMateStore


class MoneyTests(unittest.TestCase):
    def test_decimal_parsing_exact_and_comma_support(self) -> None:
        self.assertEqual(parse_decimal_amount("19.99", "USD"), Decimal("19.99"))
        self.assertEqual(parse_decimal_amount("1,234.5", "USD"), Decimal("1234.50"))
        self.assertEqual(parse_decimal_amount(".75", "EUR"), Decimal("0.75"))
        self.assertEqual(parse_decimal_amount("2500", "JPY"), Decimal("2500"))

    def test_invalid_amounts_rejected(self) -> None:
        for bad in ("", "-10.00", "0", "12.345", "12.", "abc"):
            with self.assertRaises(MoneyValidationError):
                parse_decimal_amount(bad, "USD")

        with self.assertRaises(MoneyValidationError):
            parse_decimal_amount("10.5", "JPY")

        self.assertEqual(
            parse_decimal_amount("0", "USD", allow_zero=True), Decimal("0.00")
        )

    def test_formatting(self) -> None:
        self.assertEqual(format_money(Decimal("19.99"), "USD"), "$19.99")
        self.assertEqual(format_money(Decimal("-5.00"), "EUR"), "-€5.00")
        self.assertEqual(format_money(Decimal("2500"), "JPY"), "¥2,500")

    def test_equal_split_distributes_remainder_fairly(self) -> None:
        s0 = split_equally(Decimal("10.00"), ["a", "b", "c"], "USD", rotation_seed=0)
        self.assertEqual(
            s0, {"a": Decimal("3.34"), "b": Decimal("3.33"), "c": Decimal("3.33")}
        )
        self.assertEqual(sum(s0.values()), Decimal("10.00"))

        s1 = split_equally(Decimal("10.00"), ["a", "b", "c"], "USD", rotation_seed=1)
        self.assertEqual(
            s1, {"a": Decimal("3.33"), "b": Decimal("3.34"), "c": Decimal("3.33")}
        )
        self.assertEqual(sum(s1.values()), Decimal("10.00"))

    def test_custom_share_validation(self) -> None:
        ok = validate_custom_shares(
            Decimal("50.00"),
            {"a": "30.00", "b": "20"},
            ["a", "b"],
            "USD",
        )
        self.assertEqual(ok, {"a": Decimal("30.00"), "b": Decimal("20.00")})

        with self.assertRaises(MoneyValidationError):
            validate_custom_shares(
                Decimal("50.00"),
                {"a": "20.00", "b": "20.00"},
                ["a", "b"],
                "USD",
            )


class CalculationsAndApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.tmp_dir.name, "test.db")
        self.app = create_app(db_path=self.db_path)
        self.client = self.app.test_client()

    def tearDown(self) -> None:
        self.tmp_dir.cleanup()

    def test_store_balances_settlements_and_participant_guard(self) -> None:
        store = SplitMateStore(os.path.join(self.tmp_dir.name, "store.db"))
        group = store.create_group("Road Trip", "🚗", "USD", ["Vamshi", "Maya", "Ashish"])
        ids = {p.name: p.id for p in group.participants}

        group = store.add_expense(
            group.id,
            description="Gas & tolls",
            amount_raw="100.00",
            date_str="2026-12-01",
            paid_by_id=ids["Vamshi"],
            split_mode="equal",
            participant_ids=[ids["Vamshi"], ids["Maya"], ids["Ashish"]],
        )
        group = store.add_expense(
            group.id,
            description="Snacks",
            amount_raw="25.00",
            date_str="2026-12-02",
            paid_by_id=ids["Maya"],
            split_mode="custom",
            participant_ids=[ids["Vamshi"], ids["Maya"]],
            custom_shares_raw={ids["Vamshi"]: "10.00", ids["Maya"]: "15.00"},
        )

        summary = calculate_group_summary(group)
        self.assertEqual(summary.total_expenses, Decimal("125.00"))
        self.assertEqual(
            sum(b.net for b in summary.balances), Decimal("0.00")
        )

        by_name = {b.name: b for b in summary.balances}
        self.assertEqual(by_name["Vamshi"].net, Decimal("56.66"))
        self.assertEqual(by_name["Maya"].net, Decimal("-23.33"))
        self.assertEqual(by_name["Ashish"].net, Decimal("-33.33"))

        # Verify suggested payments clear every balance to zero
        sim = {b.participant_id: b.net for b in summary.balances}
        for sp in summary.suggested_payments:
            sim[sp.from_id] += sp.amount
            sim[sp.to_id] -= sp.amount
        for net in sim.values():
            self.assertEqual(net, Decimal("0.00"))

        # Removing Ashish fails with ConflictError because Ashish is in an expense
        with self.assertRaises(Exception):
            store.remove_participant(group.id, ids["Ashish"])

        # Summary text matches exact balances
        text = build_readable_summary(
            group, summary, generated_at=datetime(2026, 12, 5, 10, 0)
        )
        self.assertIn("Total shared spending: $125.00 across 2 expenses", text)
        self.assertIn("Vamshi: Gets back $56.66", text)
        self.assertIn("Ashish: Owes $33.33", text)
        self.assertIn("Ashish pays Vamshi $33.33", text)

    def test_flask_end_to_end_api_and_download(self) -> None:
        # Landing HTML page serves cleanly
        page = self.client.get("/")
        self.assertEqual(page.status_code, 200)
        self.assertIn(b"SplitMate", page.data)

        # Create group
        res = self.client.post(
            "/api/groups",
            json={
                "name": "Rent",
                "emoji": "🏠",
                "currency": "USD",
                "participant_names": ["Vamshi", "Ashish"],
            },
        )
        self.assertEqual(res.status_code, 201)
        group = res.get_json()["group"]
        gid = group["id"]

        # Add participant and rename Ashish -> Ashish
        res = self.client.post(f"/api/groups/{gid}/participants", json={"name": "Priya"})
        self.assertEqual(res.status_code, 201)
        group = res.get_json()["group"]
        by_name = {p["name"]: p["id"] for p in group["participants"]}

        res = self.client.patch(
            f"/api/groups/{gid}/participants/{by_name['Ashish']}",
            json={"name": "Ashish"},
        )
        self.assertEqual(res.status_code, 200)
        group = res.get_json()["group"]
        by_name = {p["name"]: p["id"] for p in group["participants"]}

        # Add equal split expense ($10.00 across 3)
        res = self.client.post(
            f"/api/groups/{gid}/expenses",
            json={
                "description": "Groceries",
                "amount": "10.00",
                "date": "2026-12-05",
                "paid_by_id": by_name["Vamshi"],
                "split_mode": "equal",
                "participant_ids": [by_name["Vamshi"], by_name["Ashish"], by_name["Priya"]],
            },
        )
        self.assertEqual(res.status_code, 201)
        group = res.get_json()["group"]
        exp_id = group["expenses"][0]["id"]
        self.assertEqual(group["summary"]["total_expenses_formatted"], "$10.00")

        # Removing an involved participant returns 409
        conflict = self.client.delete(
            f"/api/groups/{gid}/participants/{by_name['Priya']}"
        )
        self.assertEqual(conflict.status_code, 409)

        # Edit expense to $12.00
        res = self.client.put(
            f"/api/groups/{gid}/expenses/{exp_id}",
            json={
                "description": "Groceries",
                "amount": "12.00",
                "date": "2026-12-05",
                "paid_by_id": by_name["Vamshi"],
                "split_mode": "equal",
                "participant_ids": [by_name["Vamshi"], by_name["Ashish"], by_name["Priya"]],
            },
        )
        self.assertEqual(res.status_code, 200)
        group = res.get_json()["group"]
        self.assertEqual(group["summary"]["total_expenses_formatted"], "$12.00")
        self.assertEqual(len(group["summary"]["suggested_payments"]), 2)

        # Download summary and verify it matches JSON summary
        dl = self.client.get(f"/api/groups/{gid}/summary/download")
        self.assertEqual(dl.status_code, 200)
        self.assertIn("attachment;", dl.headers.get("Content-Disposition", ""))
        body = dl.data.decode("utf-8")
        self.assertIn("Total shared spending: $12.00 across 1 expense", body)
        self.assertIn("Vamshi: Gets back $8.00", body)
        self.assertIn("Ashish pays Vamshi $4.00", body)
        self.assertIn("Priya pays Vamshi $4.00", body)

        # Record both settlement payments -> settled
        for sp in group["summary"]["suggested_payments"]:
            s_res = self.client.post(
                f"/api/groups/{gid}/settlements",
                json={
                    "from_id": sp["from_id"],
                    "to_id": sp["to_id"],
                    "amount": sp["amount"],
                    "date": "2026-12-05",
                },
            )
            self.assertEqual(s_res.status_code, 201)
            group = s_res.get_json()["group"]

        self.assertTrue(group["summary"]["is_settled"])
        self.assertEqual(group["summary"]["suggested_payments"], [])

        # Delete expense -> recalculates cleanly
        del_res = self.client.delete(f"/api/groups/{gid}/expenses/{exp_id}")
        self.assertEqual(del_res.status_code, 200)
        self.assertEqual(
            del_res.get_json()["group"]["summary"]["total_expenses_formatted"],
            "$0.00",
        )


if __name__ == "__main__":
    unittest.main()
