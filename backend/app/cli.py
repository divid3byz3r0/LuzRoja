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

    @app.cli.command("delete-account")
    @click.argument("email")
    @click.option("--confirm-email", required=True, help="Must exactly match the target account email.")
    @click.option("--reference", default=None, help="Optional deletion request/reference note.")
    @click.option("--admin-email", default=None, help="Admin email to record in the audit log.")
    def delete_account_cli(email: str, confirm_email: str, reference: str | None, admin_email: str | None) -> None:
        """Anonymize/delete a model account and purge media/verification documents."""
        from app.accounts.deletion import anonymize_account

        target = db.session.scalar(db.select(Model).where(Model.email == email.strip().lower()))
        if not target:
            raise click.ClickException(f"No model found with email {email}")
        if target.is_admin or target.role == "admin":
            raise click.ClickException("Demote admin accounts before deleting them.")
        if target.email.strip().lower() != confirm_email.strip().lower():
            raise click.ClickException("--confirm-email must exactly match the target account email.")
        admin_id = None
        if admin_email:
            admin = db.session.scalar(db.select(Model).where(Model.email == admin_email.strip().lower()))
            if not admin or not (admin.is_admin or admin.role == "admin"):
                raise click.ClickException("--admin-email must match an existing admin account.")
            admin_id = admin.id
        result = anonymize_account(target, admin_id=admin_id, request_reference=reference)
        click.echo(
            f"Account {result['model_id']} deleted/anonymized: "
            f"ads={result['ads_deleted']} media={result['media_deleted']} "
            f"verification_docs={result['verification_documents_purged']} "
            f"firebase_deleted={result['firebase_user_deleted']}"
        )

    @app.cli.command("telegram-test")
    def telegram_test() -> None:
        """Send a test alert to configured Telegram admin chats."""
        from app.notifications.telegram import send_test_message

        result = send_test_message()
        if not result["configured"]:
            raise click.ClickException("TELEGRAM_BOT_TOKEN and TELEGRAM_ADMIN_CHAT_IDS must be configured.")
        if result["failed"]:
            raise click.ClickException(
                f"Sent to {result['sent']} chat(s), failed {result['failed']}. Check the token/chat ids and backend logs."
            )
        click.echo(f"Telegram test message sent to {result['sent']} chat(s).")

    @app.cli.command("telegram-chat-ids")
    def telegram_chat_ids() -> None:
        """Show recent chat ids seen by the bot (message the bot/group first)."""
        from app.notifications.telegram import fetch_recent_chat_ids

        try:
            rows = fetch_recent_chat_ids()
        except RuntimeError as exc:
            raise click.ClickException(str(exc)) from exc
        if not rows:
            click.echo("No recent updates. Send a message to the bot (or in the admin group), then run again.")
            return
        for row in rows:
            click.echo(f"{row['chat_id']}  {row['type']}  {row['title']}")
