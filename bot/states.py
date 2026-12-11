from aiogram.fsm.state import State, StatesGroup


class Checkout(StatesGroup):
    name = State()
    phone = State()
    city = State()
    branch = State()
    payment = State()
    confirm = State()


class PromoInput(StatesGroup):
    code = State()


class AdminTTN(StatesGroup):
    ttn = State()
