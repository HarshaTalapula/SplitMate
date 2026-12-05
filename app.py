from __future__ import annotations

import os
from flask import Flask, Response, jsonify, render_template, request

from splitmate.calculations import (
    build_readable_summary,
    build_summary_filename,
    calculate_group_summary,
    serialize_group,
)
from splitmate.money import CURRENCY_LIST
from splitmate.storage import AppError, SplitMateStore


def create_app(db_path: str | None = None) -> Flask:
    app = Flask(__name__, template_folder="templates", static_folder="static")

    resolved_db = db_path or os.environ.get(
        "SPLITMATE_DB",
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "splitmate.db"),
    )
    store = SplitMateStore(resolved_db)

    @app.errorhandler(AppError)
    def handle_app_error(err: AppError):
        return jsonify({"error": str(err)}), err.status_code

    @app.get("/")
    def index():
        return render_template("index.html")

    @app.get("/api/state")
    def get_state():
        groups = [serialize_group(g) for g in store.list_groups()]
        currencies = [
            {
                "code": c.code,
                "symbol": c.symbol,
                "name": c.name,
                "decimals": c.decimals,
                "example": c.example,
            }
            for c in CURRENCY_LIST
        ]
        return jsonify({"groups": groups, "currencies": currencies})

    @app.post("/api/groups")
    def create_group():
        data = request.get_json(silent=True) or {}
        group = store.create_group(
            name=data.get("name", ""),
            emoji=data.get("emoji", "🏠"),
            currency=data.get("currency", "USD"),
            participant_names=data.get("participant_names") or [],
        )
        return jsonify({"group": serialize_group(group)}), 201

    @app.post("/api/groups/sample")
    def create_sample_group():
        group = store.create_sample_group()
        return jsonify({"group": serialize_group(group)}), 201

    @app.put("/api/groups/<group_id>")
    def update_group(group_id: str):
        data = request.get_json(silent=True) or {}
        group = store.update_group(
            group_id=group_id,
            name=data.get("name", ""),
            emoji=data.get("emoji", "🏠"),
            currency=data.get("currency", "USD"),
        )
        return jsonify({"group": serialize_group(group)})

    @app.delete("/api/groups/<group_id>")
    def delete_group(group_id: str):
        store.delete_group(group_id)
        return jsonify({"ok": True})

    @app.post("/api/groups/<group_id>/participants")
    def add_participant(group_id: str):
        data = request.get_json(silent=True) or {}
        group, participant = store.add_participant(
            group_id=group_id,
            name=data.get("name", ""),
        )
        return (
            jsonify(
                {
                    "group": serialize_group(group),
                    "participant": {
                        "id": participant.id,
                        "name": participant.name,
                        "color_index": participant.color_index,
                    },
                }
            ),
            201,
        )

    @app.patch("/api/groups/<group_id>/participants/<participant_id>")
    def rename_participant(group_id: str, participant_id: str):
        data = request.get_json(silent=True) or {}
        group = store.rename_participant(
            group_id=group_id,
            participant_id=participant_id,
            new_name=data.get("name", ""),
        )
        return jsonify({"group": serialize_group(group)})

    @app.delete("/api/groups/<group_id>/participants/<participant_id>")
    def remove_participant(group_id: str, participant_id: str):
        group = store.remove_participant(group_id, participant_id)
        return jsonify({"group": serialize_group(group)})

    @app.post("/api/groups/<group_id>/expenses")
    def add_expense(group_id: str):
        data = request.get_json(silent=True) or {}
        group = store.add_expense(
            group_id=group_id,
            description=data.get("description", ""),
            amount_raw=data.get("amount", ""),
            date_str=data.get("date", ""),
            paid_by_id=data.get("paid_by_id", ""),
            split_mode=data.get("split_mode", "equal"),
            participant_ids=data.get("participant_ids") or [],
            custom_shares_raw=data.get("custom_shares") or {},
        )
        return jsonify({"group": serialize_group(group)}), 201

    @app.put("/api/groups/<group_id>/expenses/<expense_id>")
    def update_expense(group_id: str, expense_id: str):
        data = request.get_json(silent=True) or {}
        group = store.update_expense(
            group_id=group_id,
            expense_id=expense_id,
            description=data.get("description", ""),
            amount_raw=data.get("amount", ""),
            date_str=data.get("date", ""),
            paid_by_id=data.get("paid_by_id", ""),
            split_mode=data.get("split_mode", "equal"),
            participant_ids=data.get("participant_ids") or [],
            custom_shares_raw=data.get("custom_shares") or {},
        )
        return jsonify({"group": serialize_group(group)})

    @app.delete("/api/groups/<group_id>/expenses/<expense_id>")
    def delete_expense(group_id: str, expense_id: str):
        group = store.delete_expense(group_id, expense_id)
        return jsonify({"group": serialize_group(group)})

    @app.post("/api/groups/<group_id>/settlements")
    def record_settlement(group_id: str):
        data = request.get_json(silent=True) or {}
        group = store.record_settlement(
            group_id=group_id,
            from_id=data.get("from_id", ""),
            to_id=data.get("to_id", ""),
            amount_raw=data.get("amount", ""),
            date_str=data.get("date"),
        )
        return jsonify({"group": serialize_group(group)}), 201

    @app.delete("/api/groups/<group_id>/settlements/<settlement_id>")
    def delete_settlement(group_id: str, settlement_id: str):
        group = store.delete_settlement(group_id, settlement_id)
        return jsonify({"group": serialize_group(group)})

    @app.get("/api/groups/<group_id>/summary/download")
    def download_summary(group_id: str):
        group = store.get_group(group_id)
        summary = calculate_group_summary(group)
        content = build_readable_summary(group, summary)
        filename = build_summary_filename(group.name)
        return Response(
            content,
            mimetype="text/plain; charset=utf-8",
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"',
            },
        )

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="127.0.0.1", port=port, debug=False)
