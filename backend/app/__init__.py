from flask import Flask
from flask_cors import CORS
from flask_smorest import Api
from werkzeug.middleware.proxy_fix import ProxyFix

from app.config import Config
from app.extensions import db, limiter, migrate


def create_app(config_class: type[Config] = Config) -> Flask:
    app = Flask(__name__)
    app.config.from_object(config_class)

    # Host Nginx is the single trusted reverse proxy in front of the API.
    # This makes request.remote_addr (and per-IP rate limits) use the real client IP.
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1, x_port=1)

    CORS(app, origins=app.config["CORS_ORIGINS"], supports_credentials=False)

    db.init_app(app)
    migrate.init_app(app, db)
    limiter.init_app(app)

    # Import models so Alembic can discover metadata.
    from app import models as _models  # noqa: F401

    api = Api(app)
    from app.auth.routes import blp as auth_blp
    from app.ads.routes import blp as ads_blp
    from app.admin.routes import blp as admin_blp
    from app.comments.routes import blp as comments_blp
    from app.contact.routes import blp as contact_blp
    from app.locations.routes import blp as locations_blp
    from app.media.routes import blp as media_blp
    from app.reports.routes import blp as reports_blp
    from app.verification.routes import blp as verification_blp

    api.register_blueprint(auth_blp, url_prefix="/api/auth")
    api.register_blueprint(ads_blp, url_prefix="/api/ads")
    api.register_blueprint(admin_blp, url_prefix="/api/admin")
    api.register_blueprint(comments_blp, url_prefix="/api/comments")
    api.register_blueprint(media_blp, url_prefix="/api/media")
    api.register_blueprint(locations_blp, url_prefix="/api/locations")
    api.register_blueprint(verification_blp, url_prefix="/api/verification")
    api.register_blueprint(reports_blp, url_prefix="/api/reports")
    api.register_blueprint(contact_blp, url_prefix="/api/contact")

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    from app.cli import register_cli

    register_cli(app)

    return app
