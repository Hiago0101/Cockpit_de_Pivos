from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("pivots", "0012_popular_vigencias_iniciais"),
    ]

    operations = [
        migrations.AddField(
            model_name="talhao",
            name="condicao_irrigacao",
            field=models.CharField(
                blank=True,
                choices=[("SEQUEIRO", "Sequeiro"), ("IRRIGADO", "Irrigado")],
                default="",
                help_text="Condição de irrigação do talhão (Sequeiro ou Irrigado)",
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="talhao",
            name="tipo_irrigacao",
            field=models.CharField(
                blank=True,
                choices=[("PIVO", "Pivô"), ("GOTEJAMENTO", "Gotejamento")],
                default="",
                help_text="Tipo de irrigação do talhão quando irrigado (Pivô ou Gotejamento)",
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="pivotalhao",
            name="condicao_irrigacao",
            field=models.CharField(
                blank=True,
                choices=[("SEQUEIRO", "Sequeiro"), ("IRRIGADO", "Irrigado")],
                default="",
                help_text="Condição de irrigação do talhão (Sequeiro ou Irrigado)",
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name="pivotalhao",
            name="tipo_irrigacao",
            field=models.CharField(
                blank=True,
                choices=[("PIVO", "Pivô"), ("GOTEJAMENTO", "Gotejamento")],
                default="",
                help_text="Tipo de irrigação do talhão quando irrigado (Pivô ou Gotejamento)",
                max_length=20,
            ),
        ),
    ]
