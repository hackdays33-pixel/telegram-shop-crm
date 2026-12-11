"""Кошики користувачів (у пам'яті процесу; для кількох інстансів — винести в Redis)."""
from collections import defaultdict

carts: dict[int, dict[int, int]] = defaultdict(dict)
promos: dict[int, str] = {}


def add(uid: int, pid: int, qty: int = 1):
    carts[uid][pid] = carts[uid].get(pid, 0) + qty
    if carts[uid][pid] <= 0:
        carts[uid].pop(pid, None)


def clear(uid: int):
    carts.pop(uid, None)
    promos.pop(uid, None)
