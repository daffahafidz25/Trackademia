"""Admin forms for the custom User model (Django's built-in ones are bound to auth.User)."""

from django.contrib.auth.forms import AdminUserCreationForm, UserChangeForm

from .models import User


class UserCreateForm(AdminUserCreationForm):
    """"Tambah pengguna" in the admin: a staff account with a password (students come from SSO)."""

    class Meta:
        model = User
        fields = ("username", "name")


class UserEditForm(UserChangeForm):
    class Meta:
        model = User
        fields = "__all__"
