"""URL map: the JSON API for the Next.js front-end, plus Django's admin panel."""

from django.contrib import admin
from django.http import HttpResponseRedirect
from django.urls import path

from .api import api

admin.site.site_header = "Trackademia — Admin"
admin.site.site_title = "Trackademia Admin"
admin.site.index_title = "Kelola data"

urlpatterns = [
    path("api/", api.urls),
    path("admin/", admin.site.urls),
    # the backend has no pages of its own — send visitors to the API docs
    path("", lambda request: HttpResponseRedirect("/api/docs")),
]
