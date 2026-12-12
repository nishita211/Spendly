from collections import defaultdict
from datetime import date, datetime, timedelta
import json
import os
import re
from typing import Any, Dict, List, Optional
import urllib.error
import urllib.request

from sqlalchemy.orm import Session

from .. import crud

DISCLAIMER_TEXT = (
    "Note: Spendly AI gives general educational insights based only on your "
    "recorded Spendly data. It is not a certified financial advisor and does "
    "not guarantee investment returns."
)


def _fmt_inr(amount: float) -> str:
    rounded = round(float(amount), 2)
    abs_val = abs(rounded)
    if abs_val.is_integer():
        formatted = f"{int(abs_val):,}"
    else:
        formatted = f"{abs_val:,.2f}"
    return f"-₹{formatted}" if rounded < 0 else f"₹{formatted}"


def _previous_month_key(month_key: str) -> Optional[str]:
    if not month_key or month_key == "ALL" or len(month_key) != 7:
        return None
    year, month = map(int, month_key.split("-"))
    if month == 1:
        return f"{year - 1}-12"
    return f"{year}-{month - 1:02d}"


def _month_label(month_key: str) -> str:
    if not month_key or month_key == "ALL":
        return "all recorded months"
    try:
        dt = datetime.strptime(month_key, "%Y-%m")
        return dt.strftime("%B %Y")
    except ValueError:
        return month_key


def build_financial_context(
    db: Session,
    user_id: str,
    selected_month: Optional[str] = None,
) -> Dict[str, Any]:
    all_tx = crud.get_transactions(db, user_id=user_id)
    all_budgets = crud.get_budgets(db, user_id=user_id)
    all_subs = crud.get_subscriptions(db, user_id=user_id)
    all_goals = crud.get_goals(db, user_id=user_id)

    today = date.today()
    effective_month = selected_month or today.strftime("%Y-%m")

    if effective_month == "ALL":
        active_tx = all_tx
    else:
        active_tx = [t for t in all_tx if (t.date or "").startswith(effective_month)]

    income_total = round(
        sum(float(t.amount) for t in active_tx if t.type == "income"), 2
    )
    expense_total = round(
        sum(float(t.amount) for t in active_tx if t.type == "expense"), 2
    )
    balance = round(income_total - expense_total, 2)
    savings_rate = (
        round((balance / income_total) * 100, 1) if income_total > 0 else 0.0
    )

    cat_totals: Dict[str, float] = defaultdict(float)
    merchant_totals: Dict[str, float] = defaultdict(float)
    payment_totals: Dict[str, float] = defaultdict(float)

    for t in active_tx:
        if t.type != "expense":
            continue
        amt = float(t.amount)
        cat_totals[t.category] += amt
        merchant_totals[t.title] += amt
        payment_totals[t.payment_method] += amt

    sorted_cats = sorted(cat_totals.items(), key=lambda x: x[1], reverse=True)
    sorted_merchants = sorted(
        merchant_totals.items(), key=lambda x: x[1], reverse=True
    )

    # Last 7 days calculation (relative to today)
    seven_days_ago = (today - timedelta(days=7)).strftime("%Y-%m-%d")
    today_iso = today.strftime("%Y-%m-%d")
    last_week_tx = [
        t
        for t in all_tx
        if t.type == "expense" and seven_days_ago <= (t.date or "") <= today_iso
    ]
    last_week_total = round(sum(float(t.amount) for t in last_week_tx), 2)

    # Previous month comparison
    prev_month_key = _previous_month_key(effective_month)
    prev_expense_total = 0.0
    prev_income_total = 0.0
    if prev_month_key:
        prev_tx = [t for t in all_tx if (t.date or "").startswith(prev_month_key)]
        prev_expense_total = round(
            sum(float(t.amount) for t in prev_tx if t.type == "expense"), 2
        )
        prev_income_total = round(
            sum(float(t.amount) for t in prev_tx if t.type == "income"), 2
        )

    # Budget statuses for effective month
    budget_alerts = []
    if effective_month != "ALL":
        by_year, by_month = map(int, effective_month.split("-"))
        for b in all_budgets:
            if b.year == by_year and b.month == by_month:
                spent = (
                    expense_total
                    if b.category == "Overall Monthly"
                    else round(cat_totals.get(b.category, 0.0), 2)
                )
                pct = (
                    round((spent / b.budget_amount) * 100)
                    if b.budget_amount > 0
                    else 0
                )
                budget_alerts.append(
                    {
                        "category": b.category,
                        "budget": round(b.budget_amount, 2),
                        "spent": spent,
                        "percent": pct,
                    }
                )

    active_subs = [s for s in all_subs if s.status == "active"]
    monthly_sub_total = 0.0
    for s in active_subs:
        if s.billing_cycle == "Yearly":
            monthly_sub_total += s.amount / 12.0
        elif s.billing_cycle == "Quarterly":
            monthly_sub_total += s.amount / 3.0
        elif s.billing_cycle == "Weekly":
            monthly_sub_total += (s.amount * 52.0) / 12.0
        else:
            monthly_sub_total += s.amount

    return {
        "period_key": effective_month,
        "period_label": _month_label(effective_month),
        "total_transactions_all_time": len(all_tx),
        "active_transaction_count": len(active_tx),
        "income": income_total,
        "expenses": expense_total,
        "savings": balance,
        "savings_rate": savings_rate,
        "categories": [
            {
                "name": name,
                "amount": round(val, 2),
                "percent": round((val / expense_total) * 100)
                if expense_total > 0
                else 0,
            }
            for name, val in sorted_cats
        ],
        "top_merchants": [
            {"title": title, "amount": round(val, 2)}
            for title, val in sorted_merchants[:5]
        ],
        "last_7_days": {
            "from": seven_days_ago,
            "to": today_iso,
            "count": len(last_week_tx),
            "total": last_week_total,
        },
        "previous_month": {
            "key": prev_month_key,
            "label": _month_label(prev_month_key) if prev_month_key else None,
            "income": prev_income_total,
            "expenses": prev_expense_total,
        },
        "budgets": budget_alerts,
        "subscriptions": {
            "active_count": len(active_subs),
            "monthly_equivalent": round(monthly_sub_total, 2),
            "names": [s.name for s in active_subs[:6]],
        },
        "goals": [
            {
                "name": g.goal_name,
                "saved": round(g.saved_amount, 2),
                "target": round(g.target_amount, 2),
            }
            for g in all_goals[:5]
        ],
    }


def _answer_locally(question: str, ctx: Dict[str, Any]) -> str:
    q = question.strip().lower()
    period = ctx["period_label"]
    cats = ctx["categories"]
    income = ctx["income"]
    expenses = ctx["expenses"]
    savings = ctx["savings"]

    if ctx["total_transactions_all_time"] == 0:
        return (
            "You haven't recorded any transactions yet. Add your income and "
            "expenses (or upload a CSV statement) so I can analyze your real "
            "spending patterns and give personalized insights."
        )

    # Check if user asked about a specific category
    for cat_item in cats:
        cat_name = cat_item["name"]
        if re.search(rf"\b{re.escape(cat_name.lower())}\b", q):
            return (
                f"In {period}, you spent **{_fmt_inr(cat_item['amount'])}** on "
                f"**{cat_name}**, which is **{cat_item['percent']}%** of your "
                f"total expenses ({_fmt_inr(expenses)}).\n\n"
                f"Tip: Setting a category budget under **Budgets** for {cat_name} "
                "helps keep this category on track automatically."
            )

    # Explicit check if they asked about a known category with 0 spend
    for known_cat in [
        "food",
        "shopping",
        "transport",
        "entertainment",
        "education",
        "healthcare",
        "bills",
    ]:
        if re.search(rf"\b{known_cat}\b", q):
            return (
                f"You have **₹0** recorded under **{known_cat.title()}** in "
                f"{period}."
            )

    # Last week / 7 days
    if "last week" in q or "7 days" in q or "past week" in q:
        lw = ctx["last_7_days"]
        return (
            f"Over the last 7 days ({lw['from']} to {lw['to']}), you spent "
            f"**{_fmt_inr(lw['total'])}** across **{lw['count']}** expense "
            "transactions."
        )

    # Compare with last month
    if "compare" in q or "last month" in q or "previous month" in q:
        prev = ctx["previous_month"]
        if not prev["key"]:
            return (
                "Select a specific month in the top-right Month Selector so I "
                "can compare it directly with the previous month."
            )
        if prev["expenses"] == 0 and prev["income"] == 0:
            return (
                f"You have **{_fmt_inr(expenses)}** in expenses for {period}, "
                f"but no recorded transactions in {prev['label']} to compare against yet."
            )
        diff = round(expenses - prev["expenses"], 2)
        if diff > 0:
            trend = f"**{_fmt_inr(diff)} higher** than"
        elif diff < 0:
            trend = f"**{_fmt_inr(abs(diff))} lower** than"
        else:
            trend = "**the same as**"
        return (
            f"Comparison ({period} vs {prev['label']}):\n"
            f"- {period} expenses: **{_fmt_inr(expenses)}**\n"
            f"- {prev['label']} expenses: **{_fmt_inr(prev['expenses'])}**\n"
            f"- Change: Your spending is {trend} {prev['label']}."
        )

    # Biggest category / where spent most
    if (
        "most" in q
        or "biggest" in q
        or "highest" in q
        or "top category" in q
        or "where did i spend" in q
    ):
        if not cats:
            return f"You have ₹0 in expenses recorded for {period}."
        top = cats[0]
        merchant_line = ""
        if ctx["top_merchants"]:
            m = ctx["top_merchants"][0]
            merchant_line = (
                f"\n- Highest single merchant/title: **{m['title']}** "
                f"({_fmt_inr(m['amount'])})."
            )
        return (
            f"Your biggest expense category in {period} is **{top['name']}** at "
            f"**{_fmt_inr(top['amount'])}** (**{top['percent']}%** of total spending)."
            f"{merchant_line}"
        )

    # How much saved
    if "how much" in q and ("save" in q or "saved" in q):
        if income == 0:
            return (
                f"In {period}, you have ₹0 income recorded and **{_fmt_inr(expenses)}** "
                f"in expenses, so your net balance is **{_fmt_inr(savings)}**."
            )
        status = (
            f"You saved **{_fmt_inr(savings)}** (**{ctx['savings_rate']}%** of your "
            f"{_fmt_inr(income)} income)"
            if savings >= 0
            else f"Your expenses exceeded your income by **{_fmt_inr(abs(savings))}**"
        )
        return f"In {period}: {status}."

    # Save target / reduce expenses
    if "reduce" in q or "cut" in q or "save" in q or "spending too much" in q:
        discretionary = [
            c
            for c in cats
            if c["name"] in ("Food", "Shopping", "Entertainment", "Other")
        ]
        suggestions = []
        target_match = re.search(r"(\d[\d,]*)", q)
        target_amt = (
            int(target_match.group(1).replace(",", "")) if target_match else 2000
        )

        if discretionary:
            for c in discretionary[:2]:
                cut_15 = round(c["amount"] * 0.15, 2)
                suggestions.append(
                    f"- Trim **{c['name']}** ({_fmt_inr(c['amount'])}) by ~15% → saves about **{_fmt_inr(cut_15)}**"
                )
        subs = ctx["subscriptions"]
        if subs["active_count"] > 0:
            suggestions.append(
                f"- Audit your **{subs['active_count']} active subscriptions** "
                f"({_fmt_inr(subs['monthly_equivalent'])}/month total)"
            )

        overspent_note = ""
        if income > 0 and expenses > income:
            overspent_note = (
                f"Right now in {period}, your expenses ({_fmt_inr(expenses)}) "
                f"exceed your income ({_fmt_inr(income)}). "
            )
        elif income > 0:
            overspent_note = (
                f"In {period}, your savings rate is **{ctx['savings_rate']}%** "
                f"({_fmt_inr(savings)} saved). "
            )

        lines = "\n".join(suggestions) if suggestions else "- Track discretionary purchases under Budgets."
        return (
            f"{overspent_note}To save around **{_fmt_inr(target_amt)}** next month, "
            f"focus on your flexible spending areas:\n{lines}\n\n"
            "*General rule of thumb (educational): many people aim for the 50/30/20 "
            "guideline (50% needs, 30% wants, 20% savings).*"
        )

    # Default comprehensive summary
    top_str = (
        f"Your top category is **{cats[0]['name']}** ({_fmt_inr(cats[0]['amount'])}, "
        f"{cats[0]['percent']}%)."
        if cats
        else "No expenses recorded yet."
    )
    budget_line = ""
    if ctx["budgets"]:
        alerts = [b for b in ctx["budgets"] if b["percent"] >= 80]
        if alerts:
            budget_line = (
                f"\n- Budget Watch: **{alerts[0]['category']}** is at "
                f"**{alerts[0]['percent']}%** used."
            )

    return (
        f"Here is your financial summary for **{period}**:\n"
        f"- Total Income: **{_fmt_inr(income)}**\n"
        f"- Total Expenses: **{_fmt_inr(expenses)}**\n"
        f"- Net Savings / Balance: **{_fmt_inr(savings)}** ({ctx['savings_rate']}% savings rate)\n"
        f"- {top_str}"
        f"{budget_line}"
    )


def _call_gemini_if_configured(
    question: str,
    ctx: Dict[str, Any],
    history: List[Dict[str, str]],
) -> Optional[str]:
    provider = os.getenv("AI_PROVIDER", "local").strip().lower()
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if provider != "gemini" or not api_key:
        return None

    model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"
    endpoint = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent?key={api_key}"
    )

    system_instruction = (
        "You are Spendly AI, a helpful personal finance assistant. "
        "ONLY cite numbers, categories, merchants, budgets, subscriptions, and goals "
        "present in the JSON financial context provided. NEVER invent transactions or balances. "
        "Explain clearly in simple language using INR (₹). Clearly distinguish general "
        "educational tips from personalized insights, and never claim to be a certified "
        "financial advisor or guarantee investment returns."
    )

    recent_history = "\n".join(
        f"{m.get('role', 'user').upper()}: {m.get('content', '')}"
        for m in history[-6:]
    )

    prompt = (
        f"{system_instruction}\n\n"
        f"VERIFIED USER DATA (JSON):\n{json.dumps(ctx, ensure_ascii=False)}\n\n"
        f"RECENT CHAT:\n{recent_history}\n\n"
        f"USER QUESTION: {question}"
    )

    body = json.dumps(
        {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"temperature": 0.2, "maxOutputTokens": 450},
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        endpoint,
        data=body,
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        candidates = payload.get("candidates") or []
        if not candidates:
            return None
        parts = candidates[0].get("content", {}).get("parts", [])
        text = "".join(p.get("text", "") for p in parts).strip()
        return text or None
    except (urllib.error.URLError, TimeoutError, ValueError, KeyError):
        return None


def generate_ai_chat_response(
    db: Session,
    user_id: str,
    question: str,
    selected_month: Optional[str] = None,
    history: Optional[List[Dict[str, str]]] = None,
) -> Dict[str, Any]:
    ctx = build_financial_context(db, user_id, selected_month)
    llm_reply = _call_gemini_if_configured(question, ctx, history or [])

    if llm_reply:
        return {
            "reply": llm_reply,
            "provider": "gemini",
            "disclaimer": DISCLAIMER_TEXT,
            "period": ctx["period_label"],
        }

    local_reply = _answer_locally(question, ctx)
    return {
        "reply": local_reply,
        "provider": "local-engine",
        "disclaimer": DISCLAIMER_TEXT,
        "period": ctx["period_label"],
    }
