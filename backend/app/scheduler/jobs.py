import logging
import time

from apscheduler.schedulers.blocking import BlockingScheduler

from app import create_app
from app.ads.service import demote_expired_premium_ads, expire_free_ads
from app.config import Config
from app.notifications.telegram import notify_daily_digest
from app.verification.retention import purge_expired_verification_documents

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("scheduler")


def run_expiry_job() -> None:
    app = create_app()
    with app.app_context():
        demoted = demote_expired_premium_ads()
        if demoted:
            logger.info("Demoted %s expired premium ads", demoted)
        expired = expire_free_ads()
        if expired:
            logger.info("Expired %s free ads", expired)
        try:
            purged = purge_expired_verification_documents()
            if purged:
                logger.info("Purged verification documents for %s requests", purged)
        except Exception:
            logger.exception("Verification document retention purge failed")


def run_daily_digest_job() -> None:
    app = create_app()
    with app.app_context():
        try:
            notify_daily_digest()
        except Exception:
            logger.exception("Daily Telegram digest failed")


def main() -> None:
    scheduler = BlockingScheduler(timezone="UTC")
    scheduler.add_job(run_expiry_job, "interval", minutes=15, id="demote-expired-premium", max_instances=1, coalesce=True)
    digest_hour = max(0, min(23, int(getattr(Config, "TELEGRAM_DIGEST_HOUR_UTC", 14))))
    scheduler.add_job(
        run_daily_digest_job,
        "cron",
        hour=digest_hour,
        minute=0,
        id="telegram-daily-digest",
        max_instances=1,
        coalesce=True,
    )
    logger.info(
        "Scheduler started (premium expiry demotion every 15 minutes; Telegram digest at %02d:00 UTC)",
        digest_hour,
    )
    run_expiry_job()
    scheduler.start()


if __name__ == "__main__":
    main()
