"""Admin: koneksi Google. Tokens are never shown — not even encrypted."""

from django.contrib import admin

from .models import DriveFolder, GoogleAccount


@admin.register(GoogleAccount)
class GoogleAccountAdmin(admin.ModelAdmin):
    list_display = ("email", "user", "drive", "calendar", "drive_synced_at", "calendar_synced_at", "connected_at")
    search_fields = ("email", "user__username", "user__name")
    list_select_related = ("user",)
    exclude = ("access_token_enc", "refresh_token_enc")
    readonly_fields = ("user", "email", "scopes", "expires_at", "calendar_id", "drive_synced_at", "calendar_synced_at", "connected_at")

    def has_add_permission(self, request) -> bool:
        return False  # a connection is made by the user in the app (Google consent screen), never by hand

    @admin.display(description="Drive", boolean=True)
    def drive(self, obj: GoogleAccount) -> bool:
        return "drive.file" in obj.scopes

    @admin.display(description="Calendar", boolean=True)
    def calendar(self, obj: GoogleAccount) -> bool:
        return "calendar" in obj.scopes


@admin.register(DriveFolder)
class DriveFolderAdmin(admin.ModelAdmin):
    list_display = ("key", "folder_id", "user")
    search_fields = ("key", "user__username", "user__name")
    list_select_related = ("user",)
    readonly_fields = ("user", "key", "folder_id")

    def has_add_permission(self, request) -> bool:
        return False
