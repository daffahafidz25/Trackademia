"""`python manage.py send_reminders` — create due "H-x" reminders and overdue notices for every user.

The web app already does this whenever someone opens the notification bell; this command lets a scheduler (cron,
Vercel Cron, GitHub Actions) do it for everyone, so the reminders are waiting even for users who were away.
"""

from datetime import UTC, datetime

from django.core.management.base import BaseCommand

from accounts.models import User
from tasks.models import Notification
from tasks.services import generate_reminders


class Command(BaseCommand):
    help = "Buat notifikasi pengingat & keterlambatan tugas untuk semua pengguna."

    def add_arguments(self, parser):
        parser.add_argument("--user", help="hanya untuk satu username")

    def handle(self, *args, user: str | None, **options):
        users = User.objects.filter(is_active=True, tasks__done_at__isnull=True).distinct()
        if user:
            users = users.filter(username=user)
        now = datetime.now(UTC)
        before = Notification.objects.count()
        checked = sum(generate_reminders(u, now) for u in users)
        created = Notification.objects.count() - before
        self.stdout.write(self.style.SUCCESS(f"{checked} tugas terbuka diperiksa dari {users.count()} pengguna — {created} notifikasi baru."))
