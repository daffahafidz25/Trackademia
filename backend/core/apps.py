from django.apps import AppConfig


class CoreConfig(AppConfig):
    """Shared helpers (schemas, time, academic calendar, current-user auth). No models of its own."""

    name = "core"
    verbose_name = "Inti"
