"""`python manage.py storage_report` — how much My File stores, where, and what is out of sync.

Finds two kinds of leftovers: rows whose bytes are gone ("hilang") and files on disk that no row points to
("yatim"). With --cleanup the orphan disk files are deleted (rows are never touched — delete those in the admin).
"""

from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db.models import Count, Sum

from myfile import storage
from myfile.models import FileBlob, FileItem


class Command(BaseCommand):
    help = "Laporan penyimpanan My File (+ --cleanup untuk menghapus file yatim di disk)."

    def add_arguments(self, parser):
        parser.add_argument("--cleanup", action="store_true", help="hapus file di UPLOAD_DIR yang tidak dipakai baris mana pun")

    def handle(self, *args, cleanup: bool, **options):
        real = FileItem.objects.exclude(storage_path__isnull=True).exclude(storage_path="")
        totals = FileItem.objects.aggregate(n=Count("id"), kb=Sum("size_kb"))
        self.stdout.write(f"Mode penyimpanan : {settings.FILE_STORAGE}")
        self.stdout.write(f"Semua file       : {totals['n']} ({(totals['kb'] or 0) / 1024:.1f} MB tercatat)")
        self.stdout.write(f"  dengan isi     : {real.count()}")
        self.stdout.write(f"  di database    : {FileBlob.objects.count()}")
        self.stdout.write(f"  di disk        : {storage.size_on_disk() / 1024 / 1024:.1f} MB di {settings.UPLOAD_DIR}")

        missing = [f for f in real if not storage.has_bytes(f)]
        for f in missing:
            self.stdout.write(self.style.WARNING(f"  hilang: {f} ({f.user}) — isi tidak ditemukan"))

        root = Path(settings.UPLOAD_DIR)
        used = {Path(p).resolve() for p in real.values_list("storage_path", flat=True) if not p.startswith(storage.DB_PREFIX)}
        orphans = [p for p in root.rglob("*") if p.is_file() and p.resolve() not in used] if root.exists() else []
        for p in orphans:
            self.stdout.write(self.style.WARNING(f"  yatim : {p}"))
        if cleanup and orphans:
            for p in orphans:
                p.unlink(missing_ok=True)
            self.stdout.write(self.style.SUCCESS(f"{len(orphans)} file yatim dihapus."))
        elif not missing and not orphans:
            self.stdout.write(self.style.SUCCESS("Semua rapi: setiap file punya isi dan tidak ada file yatim."))
