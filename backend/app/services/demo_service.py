"""Demo mode: a separate account full of realistic data, for product videos.

Every real user can have one demo account (`User.demo_owner_id`). While demo mode
is on, the app sends `X-Demo-Mode: 1` and `get_current_user` swaps in that account,
so every endpoint, filter and export works on demo data without knowing about it,
and nothing done in demo mode can reach the real account.

The data depends only on the calendar month, so a retake shows the same numbers.
"""
from __future__ import annotations

import calendar
import random
import secrets
import uuid
from datetime import datetime, timedelta
from decimal import Decimal

from sqlalchemy import delete, insert, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_pin
from app.core.timeutils import add_months, as_utc, month_start, now_local
from app.models.budget import Budget
from app.models.category import Category
from app.models.expense import Expense
from app.models.loan import Loan, LoanPayment
from app.models.user import User

DEMO_NAME = "Hamza Malik"
# What the app shows. The stored email is unique per account and can't get mail.
DEMO_EMAIL = "hamza@spendjot.com"
DEMO_PHONE = "+923001234567"

# Matches how far back the app's month pickers go, plus the current month.
MONTHS_BACK = 24

# Rows per INSERT. Postgres allows 32,767 values in one statement; a row uses nine.
INSERT_CHUNK = 400

# Same bills every month: (day, hour, slug, name, amount, note)
FIXED = [
    (1, 9, "subscription", "Spotify", 349, None),
    (3, 19, "gym", "Gym membership", 6500, None),
    (5, 11, "utility", "Internet bill", 3850, "50 Mbps package"),
    (6, 21, "subscription", "iCloud storage", 290, None),
    (9, 20, "subscription", "Netflix", 1100, None),
    (12, 12, "utility", "Mobile package", 1500, None),
]

# Electricity peaks with the summer AC, gas with winter heaters (January first).
ELECTRICITY = [7200, 6800, 8100, 11400, 16800, 21500, 22900, 21200, 17600, 12300, 8400, 7500]
GAS = [4900, 4300, 2600, 1500, 1100, 950, 900, 900, 1000, 1300, 2400, 4200]

# Everyday spending:
# slug: (fewest, most per month, [(name, low, high, earliest hour, latest hour, note)])
EVERYDAY: dict[str, tuple[int, int, list[tuple[str, int, int, int, int, str | None]]]] = {
    "food": (10, 14, [
        ("Lunch with team", 950, 1900, 13, 14, None),
        ("Chai and paratha", 320, 650, 8, 10, None),
        ("Biryani", 480, 900, 13, 15, None),
        ("Dinner with family", 4200, 7800, 20, 22, "Weekend dinner"),
        ("Coffee", 650, 1100, 16, 19, None),
        ("Burgers", 1400, 2600, 19, 22, None),
        ("Pizza night", 2300, 3900, 20, 22, None),
        ("Breakfast", 600, 1300, 9, 11, None),
        ("BBQ with friends", 2800, 4900, 20, 22, None),
    ]),
    "travel": (7, 10, [
        ("Petrol", 3000, 5000, 9, 20, None),
        ("Petrol", 3000, 5000, 9, 20, None),
        ("Ride to office", 450, 950, 8, 10, None),
        ("Ride home", 480, 980, 18, 21, None),
        ("Parking", 100, 300, 11, 20, None),
        ("Motorway toll", 550, 1100, 10, 19, None),
    ]),
    "medical": (1, 2, [
        ("Pharmacy", 650, 2400, 11, 21, None),
        ("Doctor visit", 2500, 3500, 17, 20, "Follow-up"),
        ("Dentist", 4000, 7500, 16, 19, None),
    ]),
    "entertainment": (1, 2, [
        ("Cinema tickets", 1800, 3200, 18, 21, None),
        ("Bowling", 2000, 3600, 18, 21, None),
        ("PlayStation game", 3500, 6900, 20, 22, None),
    ]),
    "maintenance": (1, 1, [
        ("Oil change", 5200, 6900, 11, 17, "Next one in 5,000 km"),
        ("Car wash", 900, 1500, 11, 18, None),
        ("Tyre repair", 700, 1600, 10, 18, None),
        ("Car service", 9500, 14500, 11, 16, None),
    ]),
    "pets": (1, 2, [
        ("Cat food", 2200, 3800, 12, 20, None),
        ("Vet visit", 2000, 4200, 16, 19, None),
    ]),
    "lifestyle": (1, 2, [
        ("Haircut", 1200, 2000, 15, 20, None),
        ("New shoes", 6500, 11500, 15, 21, None),
        ("Shirt", 3200, 5400, 15, 21, None),
        ("Skincare", 1800, 3600, 14, 20, None),
    ]),
    "misc": (1, 3, [
        ("Birthday gift", 2500, 6000, 15, 20, "For Sana"),
        ("Stationery", 350, 1200, 11, 19, None),
        ("Books", 1400, 3200, 13, 20, None),
        ("Donation", 2000, 5000, 11, 18, None),
    ]),
    "shisha": (0, 1, [("Shisha with friends", 1500, 2600, 20, 22, None)]),
}

# Once a year, in these months: (day, hour, slug, name, amount, note)
YEARLY: dict[int, list[tuple[int, int, str, str, int, str | None]]] = {
    3: [(16, 17, "lifestyle", "Family shopping", 24500, "New clothes for everyone")],
    7: [
        (11, 8, "travel", "Hunza trip", 42000, "Hotel and transport"),
        (13, 20, "food", "Dinner in Karimabad", 6800, None),
    ],
    10: [(18, 16, "misc", "Office chair", 28500, None)],
    12: [
        (19, 18, "lifestyle", "Winter jacket", 14500, None),
        (24, 9, "travel", "Flight to Karachi", 23800, "Cousin's wedding"),
    ],
}

BUDGETS: dict[str | None, int] = {
    None: 185000,
    "food": 35000,
    "grocery": 45000,
    "utility": 30000,
    "travel": 60000,
    "entertainment": 8000,
}


def _month_expenses(start: datetime) -> list[tuple[datetime, str, str, int, str | None]]:
    """One month of (when, slug, name, amount, note), always the same for that month."""
    rng = random.Random(f"{start.year}-{start.month}")
    days = calendar.monthrange(start.year, start.month)[1]
    rows: list[tuple[datetime, str, str, int, str | None]] = []

    def add(day: int, hour: int, slug: str, name: str, amount: int, note: str | None) -> None:
        when = start.replace(day=min(day, days), hour=hour, minute=rng.randint(0, 59))
        rows.append((when, slug, name, amount, note))

    for item in FIXED:
        add(*item)
    for item in YEARLY.get(start.month, []):
        add(*item)

    i = start.month - 1
    add(15, 12, "utility", "Electricity bill", int(ELECTRICITY[i] * rng.uniform(0.92, 1.08)), None)
    add(18, 12, "utility", "Gas bill", int(GAS[i] * rng.uniform(0.9, 1.1)), None)

    # A big shop each week, with small top-ups in between.
    for week_day in (2, 9, 16, 23):
        add(
            week_day + rng.randint(0, 2), rng.randint(17, 21), "grocery",
            "Weekly groceries", rng.randint(590, 890) * 10, None,
        )
    for _ in range(rng.randint(3, 5)):
        name, low, high = rng.choice(
            [("Milk and bread", 420, 780), ("Fruit", 600, 1500), ("Vegetables", 500, 1200)]
        )
        add(
            rng.randint(1, days), rng.randint(10, 21), "grocery",
            name, rng.randrange(low, high, 10), None,
        )

    for slug, (fewest, most, options) in EVERYDAY.items():
        for _ in range(rng.randint(fewest, most)):
            name, low, high, earliest, latest, note = rng.choice(options)
            add(
                rng.randint(1, days), rng.randint(earliest, latest), slug,
                name, rng.randrange(low, high, 10), note,
            )
    return rows


def _loans(user_id: uuid.UUID) -> list[Loan]:
    today = now_local().date()

    def ago(days: int):
        return today - timedelta(days=days)

    def loan(
        direction: str, person: str, amount: int, lent: int, due: int | None,
        payments: tuple[tuple[int, int], ...] = (), note: str | None = None,
    ) -> Loan:
        """Days are counted back from today, so a negative `due` is still ahead."""
        return Loan(
            user_id=user_id,
            direction=direction,
            person=person,
            amount=Decimal(amount),
            loan_date=ago(lent),
            due_date=None if due is None else ago(due),
            note=note,
            payments=[LoanPayment(amount=Decimal(a), paid_on=ago(d)) for a, d in payments],
        )

    return [
        loan("lent", "Bilal Ahmed", 25000, 41, -12, ((10000, 16),), "For his bike repair"),
        loan("lent", "Usman Tariq", 8000, 26, 3),
        loan("lent", "Sana Iqbal", 12500, 9, -21, note="Conference ticket"),
        loan("lent", "Danish Raza", 15000, 92, 50, ((5000, 70), (10000, 52))),
        loan("borrowed", "Ahsan Malik", 40000, 63, -25, ((15000, 33), (10000, 5)), "Laptop"),
        loan("borrowed", "Zain Abbas", 6000, 48, 30, ((6000, 31),)),
    ]


async def _fill(db: AsyncSession, demo: User) -> None:
    slug_to_id = {
        slug: id_ for id_, slug in (await db.execute(select(Category.id, Category.slug))).all()
    }
    now = now_local()
    first = month_start(now)

    rows = [
        {
            "user_id": demo.id,
            "category_id": slug_to_id[slug],
            "name": name,
            "amount": Decimal(amount),
            "description": note,
            "spent_at": as_utc(when),
        }
        for back in range(MONTHS_BACK, -1, -1)
        for when, slug, name, amount, note in _month_expenses(add_months(first, -back))
        if when <= now and slug in slug_to_id
    ]
    # Many rows per statement: one statement per row took over 15 seconds on the
    # hosted database.
    for i in range(0, len(rows), INSERT_CHUNK):
        await db.execute(insert(Expense).values(rows[i : i + INSERT_CHUNK]))

    for slug, amount in BUDGETS.items():
        if slug is None or slug in slug_to_id:
            db.add(
                Budget(
                    user_id=demo.id,
                    category_id=slug_to_id[slug] if slug else None,
                    amount=Decimal(amount),
                )
            )
    db.add_all(_loans(demo.id))
    await db.flush()


async def _find(db: AsyncSession, owner: User) -> User | None:
    return await db.scalar(select(User).where(User.demo_owner_id == owner.id))


async def reset_demo(db: AsyncSession, owner: User) -> User:
    """Give `owner` a demo account with a fresh, up-to-date set of data."""
    demo = await _find(db, owner)
    if demo is None:
        demo = User(
            email=f"demo-{owner.id}@demo.invalid",
            # Nobody signs in to a demo account directly.
            pin_hash=hash_pin(secrets.token_hex(16)),
            demo_owner_id=owner.id,
        )
        db.add(demo)
        await db.flush()
    else:
        loan_ids = select(Loan.id).where(Loan.user_id == demo.id)
        await db.execute(delete(LoanPayment).where(LoanPayment.loan_id.in_(loan_ids)))
        for model in (Loan, Budget, Expense):
            await db.execute(delete(model).where(model.user_id == demo.id))

    demo.display_name = DEMO_NAME
    demo.theme = owner.theme
    demo.currency = owner.currency
    await _fill(db, demo)
    return demo


async def get_demo(db: AsyncSession, owner: User) -> User:
    return await _find(db, owner) or await reset_demo(db, owner)
