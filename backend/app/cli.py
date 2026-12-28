"""Flask CLI helpers."""
from __future__ import annotations

import click

from app.extensions import db
from app.models.model import Model


def register_cli(app) -> None:
    @app.cli.command("promote-admin")
    @click.argument("email")
    def promote_admin(email: str) -> None:
        """Grant admin access to the model with the given account email."""
        model = db.session.scalar(db.select(Model).where(Model.email == email.strip().lower()))
        if not model:
            raise click.ClickException(f"No model found with email {email}")
        model.is_admin = True
        model.role = "admin"
        db.session.commit()
        click.echo(f"Promoted {model.email} to admin.")

    @app.cli.command("demote-admin")
    @click.argument("email")
    def demote_admin(email: str) -> None:
        """Remove admin access from the model with the given account email."""
        model = db.session.scalar(db.select(Model).where(Model.email == email.strip().lower()))
        if not model:
            raise click.ClickException(f"No model found with email {email}")
        model.is_admin = False
        if model.role == "admin":
            model.role = "model"
        db.session.commit()
        click.echo(f"Demoted {model.email}.")
