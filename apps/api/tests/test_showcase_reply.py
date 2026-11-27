"""The teacher-demo reply follows the buyer's words, not a fixed second template."""

from app.services.showcase import asks_for_an_explanation, products_requested, reply_intent, their_words


def test_reply_keeps_only_the_new_words() -> None:
    body = "Ok let's move ahead with the ERP System.\n\nOn Tue, Alex wrote:\n> Would a short call work?"
    assert their_words(body) == "Ok let's move ahead with the ERP System."


def test_gmail_wrapped_header_is_not_part_of_the_question() -> None:
    body = (
        "can you explain more about the product so i can think more\n\n"
        "On Fri, Nov 27, 2026 at 1:07 PM Divyansh Thakur <\n"
        "divyanshthakur0401@gmail.com> wrote:\n\n"
        "> Hello Divyansh"
    )
    assert their_words(body) == "can you explain more about the product so i can think more"
    assert asks_for_an_explanation(their_words(body))


def test_move_ahead_asks_for_a_quotation() -> None:
    assert reply_intent("ok let's move ahead") == "sell"
    assert reply_intent("please send the quote") == "sell"


def test_we_accept_closes() -> None:
    assert reply_intent("ok, we accept") == "close"
    assert reply_intent("I have not accepted") == "connect"


def test_a_question_stays_on_connect() -> None:
    assert reply_intent("Can you tell me more about the product?") == "connect"
    assert reply_intent("not now, next quarter") == "wait"


def test_named_product_is_the_only_line() -> None:
    assert products_requested("let's move ahead with the ERP") == (True, False)
    assert products_requested("both please") == (True, True)
    assert products_requested("let's move ahead") == (False, True)
