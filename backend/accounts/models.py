"""User account. Identity comes from SSO UI (CAS); the profile (handle, bio, angkatan) is filled in by the user."""

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone

from core.academic import period_label, semester_label, semester_number, semester_range


class UserManager(BaseUserManager):
    """Students are created by the SSO login (no password). Staff for /admin come from `createsuperuser`
    or from promoting an SSO account with `manage.py make_admin <username>`."""

    use_in_migrations = True

    def create_user(self, username: str, name: str = "", password: str | None = None, **extra):
        if not username:
            raise ValueError("Username wajib diisi.")
        user = self.model(username=username, name=name or username, **extra)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()  # SSO-only account
        user.save(using=self._db)
        return user

    def create_superuser(self, username: str, name: str = "", password: str | None = None, **extra):
        extra.update(is_staff=True, is_superuser=True, is_active=True)
        return self.create_user(username, name, password, **extra)


class User(AbstractBaseUser, PermissionsMixin):
    #: SSO UI username / NPM — the stable identity
    username = models.CharField(max_length=64, unique=True)
    name = models.CharField(max_length=120)
    major = models.CharField(max_length=120, default="")
    created_at = models.DateTimeField(default=timezone.now)

    # ── profil (diisi user lewat halaman Profil) ──
    #: username publik pilihan user (huruf kecil) — BEDA dari `username` (identitas SSO). None = profil belum di-setup.
    handle = models.CharField(max_length=20, unique=True, null=True, blank=True)
    bio = models.CharField(max_length=280, null=True, blank=True)
    angkatan = models.IntegerField(null=True, blank=True)
    #: masa perkuliahan semester ini (Pengaturan → Akademik); kosong = SEMESTER_START/SEMESTER_WEEKS dari env
    semester_start = models.DateField("mulai kuliah", null=True, blank=True)
    semester_end = models.DateField("akhir kuliah", null=True, blank=True)

    # ── Django auth (only staff use a password, to open /admin) ──
    # db_default: the database itself fills these in, so rows inserted without them (e.g. by the old FastAPI
    # backend while a deploy is rolling out) are still valid — "" is not a usable password, so no password login.
    password = models.CharField("password", max_length=128, db_default="")
    is_staff = models.BooleanField("staf (boleh buka admin)", default=False, db_default=False)
    is_active = models.BooleanField("aktif", default=True, db_default=True)
    is_superuser = models.BooleanField(
        "superuser",
        default=False,
        db_default=False,
        help_text="Punya semua izin tanpa perlu diberikan satu per satu.",
    )

    objects = UserManager()

    USERNAME_FIELD = "username"
    REQUIRED_FIELDS = ["name"]

    class Meta:
        db_table = "users"
        verbose_name = "pengguna"
        verbose_name_plural = "pengguna"

    def __str__(self) -> str:
        return f"{self.name} ({self.username})"

    @property
    def profile_done(self) -> bool:
        return self.handle is not None

    # ── semester berjalan, dihitung dari angkatan (lihat core/academic.py) ──
    @property
    def semester(self) -> int | None:
        return semester_number(self.angkatan)

    @property
    def semester_label(self) -> str:
        return semester_label(self.angkatan)

    @property
    def period_label(self) -> str:
        return period_label()

    @property
    def semester_dates(self):
        """(mulai, akhir) kuliah — the user's own dates or the env default."""
        return semester_range(self.semester_start, self.semester_end)
