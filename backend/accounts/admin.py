"""Admin: pengguna (mahasiswa dari SSO UI dan staf)."""

from django.contrib import admin, messages
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin
from django.db.models import Count, QuerySet
from django.http import HttpRequest

from .forms import UserCreateForm, UserEditForm
from .models import User
from .onboarding import delete_user


@admin.register(User)
class UserAdmin(DjangoUserAdmin):
    form = UserEditForm
    add_form = UserCreateForm
    list_display = ("username", "name", "handle", "angkatan", "semester_label", "task_count", "file_count", "is_staff", "created_at")
    list_filter = ("is_staff", "is_superuser", "is_active", "angkatan")
    search_fields = ("username", "name", "handle")
    ordering = ("-created_at",)
    readonly_fields = ("created_at", "last_login", "semester_label", "period_label")
    fieldsets = (
        ("Identitas SSO UI", {"fields": ("username", "name", "major")}),
        ("Profil", {"fields": ("handle", "bio", "angkatan", "semester_label", "period_label")}),
        ("Akses admin", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions", "password"), "classes": ("collapse",)}),
        ("Waktu", {"fields": ("created_at", "last_login")}),
    )
    add_fieldsets = ((None, {"classes": ("wide",), "fields": ("username", "name", "password1", "password2")}),)
    actions = ("make_staff", "revoke_staff")

    # Deleting an account removes all of its data. Its matkul are PROTECTed against the account's own files/jadwal/
    # tugas, which Django would otherwise list as "cannot delete"; delete_user() removes those rows first.
    def get_deleted_objects(self, objs, request):
        deleted, counts, perms_needed, _protected = super().get_deleted_objects(objs, request)
        return deleted, counts, perms_needed, []

    def delete_model(self, request: HttpRequest, obj: User) -> None:
        delete_user(obj)

    def delete_queryset(self, request: HttpRequest, queryset: QuerySet[User]) -> None:
        for user in queryset:
            delete_user(user)

    def get_queryset(self, request: HttpRequest) -> QuerySet[User]:
        return super().get_queryset(request).annotate(n_tasks=Count("tasks", distinct=True), n_files=Count("files", distinct=True))

    @admin.display(description="Semester")
    def semester_label(self, obj: User) -> str:
        return obj.semester_label

    @admin.display(description="Periode")
    def period_label(self, obj: User) -> str:
        return obj.period_label

    @admin.display(description="Tugas", ordering="n_tasks")
    def task_count(self, obj: User) -> int:
        return obj.n_tasks

    @admin.display(description="File", ordering="n_files")
    def file_count(self, obj: User) -> int:
        return obj.n_files

    @admin.action(description="Jadikan staf (boleh buka admin)")
    def make_staff(self, request: HttpRequest, queryset: QuerySet[User]) -> None:
        n = queryset.update(is_staff=True)
        self.message_user(request, f"{n} pengguna sekarang staf.", messages.SUCCESS)

    @admin.action(description="Cabut akses staf")
    def revoke_staff(self, request: HttpRequest, queryset: QuerySet[User]) -> None:
        n = queryset.exclude(id=request.user.id).update(is_staff=False, is_superuser=False)
        self.message_user(request, f"Akses staf {n} pengguna dicabut (akunmu sendiri tidak diubah).", messages.SUCCESS)
