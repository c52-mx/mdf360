from django.db import migrations

# Flujo real de las ofrendas de grupo: cuenta el Tesorero, firman Líder, Respaldo o Secretario y
# Secretaría (o el Pastor) vuelve a contar al recibir. Además, todo cargo del grupo ve su estudio.
EQUIPO = {
    "lider": ["ofrendas_avalar"],
    "respaldo": ["ofrendas_avalar"],
    "secretario": ["ofrendas_ver", "ofrendas_avalar"],
    "anfitrion": ["ver", "estudio"],
    "tesorero": ["ver", "estudio", "ofrendas_capturar"],
}
# El Tesorero ya no firma: su captura es su firma
QUITAR = {"tesorero": ["ofrendas_avalar"]}


def agregar(apps, schema_editor):
    Rol = apps.get_model("accounts", "Rol")
    for rol in Rol.objects.filter(clave__in=["pastor", "secretaria"]):
        rol.permisos = sorted({*rol.permisos, "ofrendas.recibir"})
        rol.save(update_fields=["permisos"])
    RolEquipo = apps.get_model("accounts", "RolEquipo")
    for clave, permisos in EQUIPO.items():
        for rol in RolEquipo.objects.filter(ambito="grupo", clave=clave):
            rol.permisos = sorted({*rol.permisos, *permisos} - set(QUITAR.get(clave, [])))
            rol.save(update_fields=["permisos"])


class Migration(migrations.Migration):
    dependencies = [("accounts", "0017_moderar_el_muro")]
    operations = [migrations.RunPython(agregar, migrations.RunPython.noop)]
