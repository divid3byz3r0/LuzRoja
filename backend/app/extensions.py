from flask import g, has_request_context
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()
migrate = Migrate()


def rate_limit_key() -> str:
    """Use the authenticated model id when available, otherwise the real client IP."""
    if has_request_context():
        model = getattr(g, "current_model", None)
        if model is not None:
            return f"model:{model.id}"
    return get_remote_address()


limiter = Limiter(key_func=rate_limit_key)
