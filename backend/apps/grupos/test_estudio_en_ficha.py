"""El estudio de la semana está en la ficha del grupo: es para lo que se reúne."""

from django.utils import timezone

from .models import EstudioSemanal, GrupoMiembro
from .services import lunes_de
from .test_ofrendas import api_de, cuenta, m  # noqa: F401


def test_todo_cargo_del_grupo_ve_el_estudio_en_la_ficha(m):  # noqa: F811
    EstudioSemanal.objects.create(semana=lunes_de(timezone.localdate()), titulo="La vid")
    url = f"/api/grupos/{m['grupo'].pk}/"
    for rol, numero in (("asistente", "55 0000 0201"), ("anfitrion", "55 0000 0202")):
        persona = cuenta(numero, rol, "miembro")
        GrupoMiembro.objects.create(grupo=m["grupo"], persona=persona.persona, rol=rol)
        m[rol] = persona
    for quien in ("lider", "secre", "tesorero", "asistente", "anfitrion", "pastor"):
        ficha = api_de(m[quien]).get(url).json()
        assert ficha["puede_ver_estudio"] is True, quien
        assert ficha["estudio"]["titulo"] == "La vid", quien
