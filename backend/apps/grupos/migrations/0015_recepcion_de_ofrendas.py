from django.db import migrations, models


def conservar_el_recuento(apps, schema_editor):
    """En las que ya tenían diferencia, la cifra contada pasa a ser la que queda en finanzas."""
    Ofrenda = apps.get_model("grupos", "Ofrenda")
    for ofrenda in Ofrenda.objects.filter(estado="diferencia"):
        aval = ofrenda.movimientos.filter(tipo="aval").order_by("creado_en", "id").last()
        if aval is not None:
            ofrenda.monto_recibido = aval.monto
            ofrenda.save(update_fields=["monto_recibido"])


class Migration(migrations.Migration):
    dependencies = [("grupos", "0014_sembrar_enlaces")]

    operations = [
        migrations.AddField(
            model_name="ofrenda",
            name="monto_recibido",
            field=models.DecimalField(blank=True, decimal_places=2, max_digits=10, null=True),
        ),
        migrations.AlterField(
            model_name="ofrenda",
            name="estado",
            field=models.CharField(
                choices=[
                    ("pendiente", "Falta la segunda firma"),
                    ("firmada", "Por recibir"),
                    ("avalada", "Recibida"),
                    ("diferencia", "Con diferencia"),
                ],
                default="pendiente",
                max_length=20,
            ),
        ),
        *(
            migrations.AlterField(
                model_name=modelo,
                name="tipo",
                field=models.CharField(
                    choices=[
                        ("captura", "Captura"),
                        ("correccion", "Corrección"),
                        ("aval", "Aval"),
                        ("recepcion", "Recepción en la iglesia"),
                    ],
                    max_length=20,
                ),
            )
            for modelo in ("ofrendamovimiento", "ofrendaiglesiamovimiento")
        ),
        migrations.RunPython(conservar_el_recuento, migrations.RunPython.noop),
    ]
