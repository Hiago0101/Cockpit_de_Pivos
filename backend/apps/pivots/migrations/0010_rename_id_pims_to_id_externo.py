from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("pivots", "0009_pivotalhao_ciclo_alter_pivotalhao_unique_together"),
    ]

    operations = [
        migrations.RenameField(
            model_name="fazenda",
            old_name="id_pims",
            new_name="id_externo",
        ),
        migrations.RenameField(
            model_name="talhao",
            old_name="id_pims",
            new_name="id_externo",
        ),
        migrations.RenameField(
            model_name="pivotalhao",
            old_name="id_pims",
            new_name="id_externo",
        ),
        migrations.RenameField(
            model_name="pivotalhao",
            old_name="id_pims_fisico",
            new_name="id_externo_fisico",
        ),
    ]

