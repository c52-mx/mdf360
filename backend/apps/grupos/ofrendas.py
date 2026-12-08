"""Ofrendas del grupo: conteo con dos firmas y recuento al recibirlas en la iglesia (M3-04).

El flujo:
1. En el grupo, quien cuenta (de fábrica el Tesorero) captura la cifra, y esa captura vale como
   su firma. Una segunda persona (Líder, Respaldo o Secretario) la firma con su PIN. Si su conteo
   no coincide no puede firmar: primero se corrige la captura.
2. El sobre se entrega en la iglesia. No se registra aparte: el recuento demuestra que llegó.
3. Quien recibe (permiso «ofrendas.recibir»: de fábrica Secretaría y Pastor) vuelve a contar y
   confirma con su PIN. Su cifra es la que queda en finanzas; si falta o sobra, queda la
   observación y se avisa al Líder, al Tesorero y al Secretario del grupo.

Quién puede ver, capturar o firmar en el grupo lo decide el rol que la persona tiene ahí (se
configura en la pantalla de roles). El Anciano no ve finanzas.

Reglas que no se configuran, para proteger el dinero:
- Quien capturó no firma su propia captura; quien capturó o firmó no la recibe.
- Corregir exige motivo y vuelve a pedir la segunda firma.
- Una ofrenda ya recibida no se corrige desde el grupo: solo quien recibe puede volver a contarla.
- Firmar y recibir siempre piden el PIN; todo queda en el historial y en la bitácora.
"""

from datetime import timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from apps.accounts import equipos
from apps.accounts.permissions import tiene_permiso
from apps.core import audit, config
from apps.notificaciones import push

from .access import AMBITO, permisos_en
from .models import GrupoMiembro, Ofrenda, OfrendaMovimiento, Reunion, TipoOfrenda

# Días que una diferencia sigue señalada en el grupo y en la lista de quien recibe
DIAS_DE_AVISO = 30
ROLES_QUE_SE_ENTERAN = ("lider", "tesorero", "secretario")
Estado = Ofrenda.EstadoGrupo
RECIBIDAS = (Estado.RECIBIDA, Estado.DIFERENCIA)


# ---------- permisos ----------
def _grupo_tiene(grupo, permiso: str) -> bool:
    """Hay en el grupo alguien activo cuyo rol incluye ese permiso."""
    return GrupoMiembro.objects.filter(
        grupo=grupo, rol__in=equipos.con_permiso(AMBITO, permiso), activo=True
    ).exists()


PERMISOS_DE_OFRENDAS = (
    "ofrendas_ver",
    "ofrendas_capturar",
    "ofrendas_capturar_suplente",
    "ofrendas_avalar",
    "ofrendas_avalar_suplente",
)


def tiene_acceso(user) -> bool:
    """¿Puede entrar al módulo de Ofrendas? Quien administra los grupos, ve todas las ofrendas o
    tiene en algún grupo un rol con permisos de ofrendas. Un Asistente o Servidor no."""
    permisos_globales = (
        "ofrendas.ver_todas",
        "ofrendas.recibir",
        "grupos.gestionar",
        "ofrendas.iglesia_capturar",
        "ofrendas.iglesia_avalar",
        "ofrendas.catalogo",
    )
    if any(tiene_permiso(user, p) for p in permisos_globales):
        return True
    persona = getattr(user, "persona", None)
    if persona is None:
        return False
    roles = set().union(*(equipos.con_permiso(AMBITO, p) for p in PERMISOS_DE_OFRENDAS))
    return GrupoMiembro.objects.filter(persona=persona, activo=True, rol__in=roles).exists()


def captura_suplente(user, reunion: Reunion) -> bool:
    """Captura quien tiene la suplencia cuando nadie en el grupo tiene el permiso de capturar."""
    permisos = permisos_en(user, reunion.grupo)
    return (
        "ofrendas_capturar_suplente" in permisos
        and "ofrendas_capturar" not in permisos
        and not _grupo_tiene(reunion.grupo, "ofrendas_capturar")
    )


def puede_capturar_ofrenda(user, reunion: Reunion) -> bool:
    if tiene_permiso(user, "grupos.gestionar"):
        return True
    if reunion.fecha != timezone.localdate():
        return False
    return "ofrendas_capturar" in permisos_en(user, reunion.grupo) or captura_suplente(
        user, reunion
    )


def aval_suplente(user, grupo, capturista_id=None) -> bool:
    """Sin otra persona que pueda firmar en el grupo, firma quien tiene la suplencia o el Pastor.

    No cuentan quien capturó ni quien no tiene cuenta: ninguno de los dos puede firmar."""
    firmantes = GrupoMiembro.objects.filter(
        grupo=grupo,
        activo=True,
        rol__in=equipos.con_permiso(AMBITO, "ofrendas_avalar"),
        persona__usuario__is_active=True,
    )
    if capturista_id is not None:
        firmantes = firmantes.exclude(persona__usuario_id=capturista_id)
    if firmantes.exists():
        return False
    return "ofrendas_avalar_suplente" in permisos_en(user, grupo) or tiene_permiso(
        user, "grupos.gestionar"
    )


def puede_avalar(user, grupo, capturista_id=None) -> bool:
    return "ofrendas_avalar" in permisos_en(user, grupo) or aval_suplente(
        user, grupo, capturista_id
    )


def puede_ver_ofrendas(user, reunion: Reunion) -> bool:
    return puede_ver_finanzas_grupo(user, reunion.grupo, reunion.fecha)


def puede_ver_finanzas_grupo(user, grupo, fecha=None) -> bool:
    if tiene_permiso(user, "ofrendas.ver_todas"):
        return True
    permisos = permisos_en(user, grupo)
    if "ofrendas_ver" in permisos:
        return True
    return "ofrendas_capturar" in permisos and fecha == timezone.localdate()


def puede_corregir(user, ofrenda: Ofrenda) -> bool:
    return puede_capturar_ofrenda(user, ofrenda.reunion)


def capturas_de_hoy(user) -> dict:
    """Reuniones de hoy donde, por su cargo, la persona captura la ofrenda; y sus grupos que aún
    no la abren. El Tesorero no pasa lista, así que captura desde la sección de Ofrendas."""
    persona = getattr(user, "persona", None)
    membresias = (
        GrupoMiembro.objects.filter(
            persona=persona,
            activo=True,
            rol__in=equipos.con_permiso(AMBITO, "ofrendas_capturar"),
        ).select_related("grupo")
        if persona
        else []
    )
    grupos = {m.grupo_id: m.grupo for m in membresias if m.grupo.activo}
    reuniones = list(Reunion.objects.filter(grupo_id__in=list(grupos), fecha=timezone.localdate()))
    abiertas = {r.grupo_id for r in reuniones}
    return {
        "reuniones": [{"reunion_id": r.pk, "grupo": grupos[r.grupo_id].nombre} for r in reuniones],
        "sin_reunion": [g.nombre for pk, g in grupos.items() if pk not in abiertas],
    }


def puede_recibir(user) -> bool:
    return tiene_permiso(user, "ofrendas.recibir")


def diferencias_recientes(qs):
    desde = timezone.localdate() - timedelta(days=DIAS_DE_AVISO)
    return qs.filter(estado=Estado.DIFERENCIA, reunion__fecha__gte=desde)


def diferencias_visibles(user, grupo) -> int | None:
    """Cantidad de ofrendas «Con diferencia» del grupo, solo si el usuario puede ver finanzas."""
    if not puede_ver_finanzas_grupo(user, grupo):
        return None
    return diferencias_recientes(Ofrenda.objects.filter(reunion__grupo=grupo)).count()


# ---------- operaciones ----------
class ElPropioCapturista(Exception):
    pass


class NoCoincide(Exception):
    """La segunda persona contó otra cifra: hay que corregir la captura antes de firmar."""


class YaParticipo(Exception):
    """Quien capturó o firmó en el grupo no puede ser quien la recibe."""


def _monto(valor) -> Decimal:
    try:
        monto = Decimal(str(valor)).quantize(Decimal("0.01"))
    except Exception as exc:
        raise ValidationError("El monto no es válido.") from exc
    maximo = config.obtener_monto("ofrendas.monto_maximo")
    if monto <= 0 or monto > maximo:
        raise ValidationError(f"El monto debe ser mayor que cero y no pasar de {maximo:,.2f}.")
    return monto


def _resolver_tipo(tipo, tipo_ofrenda_id) -> tuple[str, TipoOfrenda | None]:
    """Del catálogo: un tipo elegido (activo y de grupo) o, sin elegir, el regular/especial."""
    if tipo_ofrenda_id is None:
        return tipo, TipoOfrenda.objects.filter(nombre=Ofrenda.Tipo(tipo).label).first()
    elegido = TipoOfrenda.objects.filter(pk=tipo_ofrenda_id, activo=True, para_grupo=True).first()
    if elegido is None:
        raise ValidationError("Ese tipo de ofrenda no está disponible para los grupos.")
    regular = elegido.nombre == Ofrenda.Tipo.REGULAR.label
    return (Ofrenda.Tipo.REGULAR if regular else Ofrenda.Tipo.ESPECIAL), elegido


@transaction.atomic
def capturar(reunion, *, tipo, concepto, monto, actor, request=None, tipo_ofrenda=None) -> Ofrenda:
    monto = _monto(monto)
    concepto = (concepto or "").strip()
    tipo, catalogo = _resolver_tipo(tipo, tipo_ofrenda)
    es_especial_libre = catalogo is None or catalogo.nombre == Ofrenda.Tipo.ESPECIAL.label
    if tipo == Ofrenda.Tipo.ESPECIAL and es_especial_libre and not concepto:
        raise ValidationError("Escribe el concepto de la ofrenda especial.")
    if tipo == Ofrenda.Tipo.REGULAR:
        concepto = ""
    repetida = Ofrenda.objects.filter(
        reunion=reunion, tipo=tipo, concepto=concepto, tipo_ofrenda=catalogo
    ).exists()
    unica = tipo == Ofrenda.Tipo.ESPECIAL or config.obtener("ofrendas.una_regular_por_reunion")
    if repetida and unica:
        raise ValidationError(
            "Ya hay una ofrenda de este tipo en la reunión. Corrígela con motivo."
        )
    suplencia = captura_suplente(actor, reunion)
    ofrenda = Ofrenda.objects.create(
        reunion=reunion, tipo=tipo, concepto=concepto, monto=monto, capturada_por=actor,
        tipo_ofrenda=catalogo,
    )  # fmt: skip
    OfrendaMovimiento.objects.create(
        ofrenda=ofrenda, tipo="captura", monto=monto, usuario=actor,
        motivo="Captura como suplente del Secretario" if suplencia else "",
    )  # fmt: skip
    audit.log(
        "ofrenda.capturada", actor=actor, target=ofrenda, request=request,
        tipo=tipo, monto=str(monto), suplencia=suplencia,
    )  # fmt: skip
    return ofrenda


@transaction.atomic
def corregir(ofrenda: Ofrenda, *, monto, motivo, actor, request=None) -> Ofrenda:
    motivo = (motivo or "").strip()
    if not motivo:
        raise ValidationError("La corrección exige un motivo.")
    nuevo = _monto(monto)
    if ofrenda.estado in RECIBIDAS:
        raise ValidationError("La iglesia ya la recibió: el grupo ya no puede corregirla.")
    anterior = ofrenda.monto
    ofrenda.monto = nuevo
    ofrenda.estado = Estado.PENDIENTE  # requiere una nueva firma
    ofrenda.save(update_fields=["monto", "estado"])
    suplencia = captura_suplente(actor, ofrenda.reunion)
    OfrendaMovimiento.objects.create(
        ofrenda=ofrenda, tipo="correccion", monto_anterior=anterior, monto=nuevo,
        motivo=motivo, usuario=actor,
    )  # fmt: skip
    audit.log(
        "ofrenda.corregida", actor=actor, target=ofrenda, request=request,
        anterior=str(anterior), nuevo=str(nuevo), motivo=motivo, suplencia=suplencia,
    )  # fmt: skip
    return ofrenda


@transaction.atomic
def avalar(ofrenda: Ofrenda, *, monto_contado, actor, request=None) -> Ofrenda:
    """Segunda firma del grupo. El PIN ya fue verificado por quien llama."""
    if ofrenda.capturada_por_id == actor.pk:
        raise ElPropioCapturista
    if ofrenda.estado != Estado.PENDIENTE:
        raise ValidationError("Esta ofrenda ya tiene las dos firmas.")
    contado = _monto(monto_contado)
    if contado != ofrenda.monto:
        raise NoCoincide
    ofrenda.estado = Estado.FIRMADA
    ofrenda.save(update_fields=["estado"])
    suplencia = "ofrendas_avalar" not in permisos_en(actor, ofrenda.reunion.grupo)
    OfrendaMovimiento.objects.create(
        ofrenda=ofrenda, tipo="aval", monto_anterior=ofrenda.monto, monto=contado,
        diferencia=Decimal("0"), usuario=actor,
        motivo="Firma como suplente" if suplencia else "",
    )  # fmt: skip
    audit.log(
        "ofrenda.avalada", actor=actor, target=ofrenda, request=request,
        contado=str(contado), suplencia=suplencia,
    )  # fmt: skip
    return ofrenda


def _participo(ofrenda: Ofrenda, user) -> bool:
    return (
        ofrenda.capturada_por_id == user.pk
        or ofrenda.movimientos.filter(tipo__in=["aval", "correccion"], usuario=user).exists()
    )


@transaction.atomic
def recibir(ofrenda: Ofrenda, *, monto_contado, actor, observacion="", request=None) -> Ofrenda:
    """Recuento al recibir el sobre en la iglesia. El PIN ya fue verificado por quien llama.

    Si hubo diferencia se puede volver a contar, por si el error fue del recuento.
    """
    if ofrenda.estado not in (Estado.FIRMADA, Estado.DIFERENCIA):
        if ofrenda.estado == Estado.PENDIENTE:
            raise ValidationError("Todavía falta la segunda firma del grupo.")
        raise ValidationError("Esta ofrenda ya está recibida.")
    if _participo(ofrenda, actor):
        raise YaParticipo
    contado = _monto(monto_contado)
    diferencia = contado - ofrenda.monto
    ofrenda.monto_recibido = contado
    ofrenda.estado = Estado.RECIBIDA if diferencia == 0 else Estado.DIFERENCIA
    ofrenda.save(update_fields=["monto_recibido", "estado"])
    nota = [observacion.strip()] if observacion.strip() else []
    if diferencia:
        nota.insert(0, f"{'Sobraron' if diferencia > 0 else 'Faltaron'} ${abs(diferencia):,.2f}")
    OfrendaMovimiento.objects.create(
        ofrenda=ofrenda, tipo="recepcion", monto_anterior=ofrenda.monto, monto=contado,
        diferencia=diferencia, usuario=actor, motivo=". ".join(nota)[:300],
    )  # fmt: skip
    audit.log(
        "ofrenda.recibida" if diferencia == 0 else "ofrenda.diferencia",
        actor=actor, target=ofrenda, request=request,
        capturado=str(ofrenda.monto), contado=str(contado), diferencia=str(diferencia),
    )  # fmt: skip
    if diferencia:
        _avisar_diferencia(ofrenda, diferencia, actor)
    return ofrenda


def _avisar_diferencia(ofrenda: Ofrenda, diferencia: Decimal, actor) -> None:
    """Avisa sin cifras (la notificación se ve con el teléfono bloqueado); el monto está dentro."""
    reunion = ofrenda.reunion
    usuarios = [
        m.persona.usuario
        for m in GrupoMiembro.objects.filter(
            grupo=reunion.grupo, activo=True, rol__in=ROLES_QUE_SE_ENTERAN
        ).select_related("persona__usuario")
        if m.persona.usuario
    ]
    push.notificar(
        titulo="Diferencia en la ofrenda",
        cuerpo=f"{reunion.grupo.nombre}, reunión del {reunion.fecha:%d/%m/%Y}: al recontar "
        f"{'sobró' if diferencia > 0 else 'faltó'} dinero.",
        url=f"/grupos/{reunion.grupo_id}",
        etiqueta=f"ofrenda-{ofrenda.pk}",
        usuarios=usuarios,
        excluir=actor,
    )


def ofrenda_dict(o: Ofrenda, *, detalle: bool = True) -> dict:
    base = {
        "id": o.pk,
        "origen": "grupo",
        "reunion_id": o.reunion_id,
        "fecha": o.reunion.fecha.isoformat(),
        "grupo": o.reunion.grupo.nombre,
        "tipo": o.tipo,
        "tipo_display": o.tipo_ofrenda.nombre if o.tipo_ofrenda else o.get_tipo_display(),
        "concepto": o.concepto,
        "monto": str(o.monto),
        "monto_recibido": None if o.monto_recibido is None else str(o.monto_recibido),
        "estado": o.estado,
        "estado_display": o.get_estado_display(),
        "con_diferencia": o.estado == Estado.DIFERENCIA,
    }
    if detalle:
        base["movimientos"] = [
            {
                "tipo": m.tipo,
                "monto": str(m.monto),
                "diferencia": str(m.diferencia) if m.diferencia is not None else None,
                "motivo": m.motivo,
                "por": m.usuario.nombre if m.usuario else "",
                "fecha": m.creado_en.isoformat(),
            }
            for m in o.movimientos.select_related("usuario")
        ]
    return base
