"""`python manage.py make_admin <username>` — give an SSO UI account access to /admin.

Students log in with SSO UI, so they have no password. Promoting the account lets it open the admin panel through
the same SSO login (the session is shared when the front-end proxies /admin). Use --superuser for full rights and
--revoke to take access away again.
"""

from django.core.management.base import BaseCommand, CommandError

from accounts.models import User


class Command(BaseCommand):
    help = "Jadikan akun SSO UI sebagai staf admin (atau cabut aksesnya)."

    def add_arguments(self, parser):
        parser.add_argument("username", help="username SSO UI, mis. budi.santoso")
        parser.add_argument("--superuser", action="store_true", help="beri semua izin (bisa mengubah dan menghapus semua data)")
        parser.add_argument("--revoke", action="store_true", help="cabut akses admin")

    def handle(self, *args, username: str, superuser: bool, revoke: bool, **options):
        user = User.objects.filter(username=username).first()
        if user is None:
            raise CommandError(f"Akun “{username}” belum ada. Login sekali lewat SSO UI dulu supaya akunnya dibuat.")
        if revoke:
            user.is_staff = user.is_superuser = False
            user.save(update_fields=["is_staff", "is_superuser"])
            self.stdout.write(self.style.WARNING(f"Akses admin {user} dicabut."))
            return
        user.is_staff = True
        user.is_superuser = user.is_superuser or superuser
        user.save(update_fields=["is_staff", "is_superuser"])
        role = "superuser" if user.is_superuser else "staf (izin diatur di Admin → Pengguna)"
        self.stdout.write(self.style.SUCCESS(f"{user} sekarang {role}. Buka /admin setelah login SSO UI."))
