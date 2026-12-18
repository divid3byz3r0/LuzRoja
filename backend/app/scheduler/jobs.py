import logging
import time

from apscheduler.schedulers.blocking import BlockingScheduler

from app import create_app
from app.ads.service import demote_expired_premium_ads

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("scheduler")


def run_expiry_job() -> None:
    app = create_app()
    with app.app_context():
        count = demote_expired_premium_ads()
        if count:
            logger.info("Demoted %s expired premium ads", count)


def main() -> None:
    scheduler = BlockingScheduler(timezone="UTC")
    scheduler.add_job(run_expiry_job, "interval", minutes=15, id="demote-expired-premium", max_instances=1, coalesce=True)
    logger.info("Scheduler started (premium expiry demotion every 15 minutes)")
    run_expiry_job()
    scheduler.start()


if __name__ == "__main__":
    main()
