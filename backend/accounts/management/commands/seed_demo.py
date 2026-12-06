"""`python manage.py seed_demo` — create (or with --reset, recreate) the demo account "Nadia Rahma"."""

from django.core.management.base import BaseCommand
from accounts.models import User
from accounts.onboarding import DEMO_USER, delete_user, demo_user


class Command(BaseCommand):
    help = "Buat akun demo Nadia Rahma beserta data contoh (jadwal, tugas, file)."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="hapus akun demo lama beserta semua datanya, lalu buat ulang")

    def handle(self, *args, reset: bool, **options):
        if reset:
            old = User.objects.filter(username=DEMO_USER["username"]).first()
            if old is not None:
                delete_user(old)
                self.stdout.write(self.style.WARNING("Akun demo lama dihapus beserta semua datanya."))
        user = demo_user()
        counts = {
            "matkul": user.courses.count(),
            "jadwal": user.class_sessions.count(),
            "tugas": user.tasks.count(),
            "file": user.files.count(),
        }
        summary = ", ".join(f"{n} {k}" for k, n in counts.items())
        self.stdout.write(self.style.SUCCESS(f"Akun demo siap: {user} — {summary}."))
