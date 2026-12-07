"""Jenis pertemuan bawaan "Tutorial" diganti "Kuis" (beserta jadwal yang memakainya)."""

from django.db import migrations


def tutorial_to_kuis(apps, schema_editor):
    ClassType = apps.get_model("catalog", "ClassType")
    ClassSession = apps.get_model("schedule", "ClassSession")
    for t in ClassType.objects.filter(name="Tutorial", is_default=True):
        if ClassType.objects.filter(user_id=t.user_id, name__iexact="Kuis").exists():
            continue  # the student already made a "Kuis" of their own: leave both alone
        t.name = "Kuis"
        t.save(update_fields=["name"])
        ClassSession.objects.filter(user_id=t.user_id, type="Tutorial").update(type="Kuis")


def kuis_to_tutorial(apps, schema_editor):
    ClassType = apps.get_model("catalog", "ClassType")
    ClassSession = apps.get_model("schedule", "ClassSession")
    for t in ClassType.objects.filter(name="Kuis", is_default=True):
        t.name = "Tutorial"
        t.save(update_fields=["name"])
        ClassSession.objects.filter(user_id=t.user_id, type="Kuis").update(type="Tutorial")


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0003_matkul_dihapus"),
        ("schedule", "0004_kegiatan_sekali"),
    ]

    operations = [migrations.RunPython(tutorial_to_kuis, kuis_to_tutorial)]
