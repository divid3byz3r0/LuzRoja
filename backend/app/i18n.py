from flask import request


def request_lang() -> str:
    best = request.accept_languages.best_match(["en", "es"])
    return "es" if best == "es" else "en"
