from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("operations", "0020_parceiro_planooperacional_parceiro"),
    ]

    operations = [
        migrations.RemoveConstraint(
            model_name="cultura",
            name="unique_cultura_id_pims",
        ),
        migrations.RemoveConstraint(
            model_name="variedade",
            name="unique_variedade_id_pims",
        ),
        migrations.RenameField(
            model_name="cultura",
            old_name="id_pims",
            new_name="id_externo",
        ),
        migrations.RenameField(
            model_name="variedade",
            old_name="id_pims",
            new_name="id_externo",
        ),
        migrations.RenameField(
            model_name="safra",
            old_name="id_pims",
            new_name="id_externo",
        ),
        migrations.AddConstraint(
            model_name="cultura",
            constraint=models.UniqueConstraint(
                condition=models.Q(("id_externo", ""), _negated=True),
                fields=("id_externo",),
                name="unique_cultura_id_externo",
            ),
        ),
        migrations.AddConstraint(
            model_name="variedade",
            constraint=models.UniqueConstraint(
                condition=models.Q(("id_externo", ""), _negated=True),
                fields=("id_externo",),
                name="unique_variedade_id_externo",
            ),
        ),
    ]

