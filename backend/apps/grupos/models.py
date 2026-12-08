import os
import uuid
from datetime import date, timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.personas.models import Persona


class Grupo(models.Model):
    """Grupo de Conexión (célula) o la reunión general de líderes."""

    class Tipo(models.TextChoices):
        CONEXION = "conexion", "Grupo de Conexión"
        LIDERES = "lideres", "Reunión general de líderes"

    nombre = models.CharField(max_length=150)
    tipo = models.CharField(max_length=20, choices=Tipo.choices, default=Tipo.CONEXION)
    sector = models.CharField("sector (letra)", max_length=1, blank=True)
    casa = models.PositiveSmallIntegerField("número de casa", null=True, blank=True)
    colonia = models.CharField("zona o colonia", max_length=100, blank=True)
    # Un solo día fijo a la semana. Sigue admitiendo nulos solo por los grupos viejos que nunca
    # lo capturaron; la API ya lo exige al crear y no permite borrarlo.
    dia_semana = models.PositiveSmallIntegerField(
        "día de la semana", null=True, blank=True, help_text="0 = lunes … 6 = domingo"
    )
    hora = models.TimeField(null=True, blank=True)
    activo = models.BooleanField(default=True)
    suspendido = models.BooleanField(default=False)
    suspension_motivo = models.TextField("motivo de la suspensión", blank=True)
    suspendido_en = models.DateField(null=True, blank=True)
    # Enlace (y QR) para pedir ingreso; vacío = desactivado. Regenerarlo invalida el anterior.
    enlace_token = models.CharField(max_length=64, unique=True, null=True, blank=True)
    # Campos adicionales definidos en el diseñador de formularios
    datos_extra = models.JSONField(default=dict, blank=True)
    creado_en = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["nombre"]

    def __str__(self):
        return self.nombre

    @property
    def ubicacion(self) -> str:
        """«Sector K, Casa 6» (lo que tenga capturado)."""
        partes = []
        if self.sector:
            partes.append(f"Sector {self.sector}")
        if self.casa:
            partes.append(f"Casa {self.casa}")
        return ", ".join(partes)


class GrupoMiembro(models.Model):
    """Persona dentro de un grupo, con su rol (M3-01). Los invitados son Contactos."""

    class Rol:
        """Claves de los roles base; los roles y sus permisos se configuran en RolEquipo."""

        SUPERVISOR = "supervisor"
        LIDER = "lider"
        RESPALDO = "respaldo"
        SECRETARIO = "secretario"
        ANFITRION = "anfitrion"
        TESORERO = "tesorero"
        SERVIDOR = "servidor"
        ASISTENTE = "asistente"

    grupo = models.ForeignKey(Grupo, on_delete=models.CASCADE, related_name="miembros")
    persona = models.ForeignKey(Persona, on_delete=models.PROTECT, related_name="membresias")
    rol = models.CharField(max_length=40, default=Rol.ASISTENTE)
    activo = models.BooleanField(default=True)
    # True si salió porque la persona se dio de baja o se trasladó: al reactivarla, regresa.
    retirado_por_baja = models.BooleanField(default=False)
    desde = models.DateField(default=timezone.localdate)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["grupo", "persona", "rol"], name="miembro_rol_unico")
        ]
        ordering = ["grupo", "rol", "persona__nombre"]

    def __str__(self):
        return f"{self.persona} · {self.rol} · {self.grupo}"


class SolicitudIngreso(models.Model):
    """Persona que pidió entrar a un grupo por su enlace o QR y espera la aprobación del líder."""

    class Estado(models.TextChoices):
        PENDIENTE = "pendiente", "Pendiente"
        APROBADA = "aprobada", "Aprobada"
        RECHAZADA = "rechazada", "Rechazada"

    grupo = models.ForeignKey(Grupo, on_delete=models.CASCADE, related_name="solicitudes")
    nombre = models.CharField(max_length=100)
    whatsapp = models.CharField(max_length=20)
    acepta_datos = models.BooleanField(default=False)
    estado = models.CharField(max_length=12, choices=Estado.choices, default=Estado.PENDIENTE)
    # Secreto que la persona usa para consultar su propia solicitud (sala de espera).
    codigo = models.CharField(max_length=64, unique=True)
    creada_en = models.DateTimeField(auto_now_add=True)
    resuelta_en = models.DateTimeField(null=True, blank=True)
    resuelta_por = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        ordering = ["creada_en"]
        verbose_name_plural = "solicitudes de ingreso"
        constraints = [
            models.UniqueConstraint(
                fields=["grupo", "whatsapp"],
                condition=models.Q(estado="pendiente"),
                name="solicitud_pendiente_unica",
            )
        ]

    def __str__(self):
        return f"{self.nombre} → {self.grupo} ({self.estado})"


def _archivo_estudio(instance, filename):
    ext = os.path.splitext(filename)[1].lower()
    return f"estudios/{instance.semana.isoformat()}/{uuid.uuid4().hex}{ext}"


def lunes_de(dia: date) -> date:
    return dia - timedelta(days=dia.weekday())


class EstudioSemanal(models.Model):
    """Estudio de la semana (M3-02): PDF para adultos, PDF para niños y audio de la lectura."""

    semana = models.DateField(unique=True, help_text="Lunes de la semana a la que corresponde")
    titulo = models.CharField(max_length=200)
    pdf_adultos = models.FileField(upload_to=_archivo_estudio, blank=True)
    pdf_ninos = models.FileField(upload_to=_archivo_estudio, blank=True)
    audio = models.FileField(upload_to=_archivo_estudio, blank=True)
    subido_por = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    creado_en = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-semana"]
        verbose_name = "estudio semanal"
        verbose_name_plural = "estudios semanales"

    def __str__(self):
        return f"{self.semana} · {self.titulo}"


class Reunion(models.Model):
    grupo = models.ForeignKey(Grupo, on_delete=models.CASCADE, related_name="reuniones")
    fecha = models.DateField(default=timezone.localdate)
    notas = models.TextField(blank=True)
    # La reunión es un evento fijo a la semana; si se abrió otro día, queda registrado
    fuera_de_dia = models.BooleanField("fuera del día del grupo", default=False)
    creada_por = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    creada_en = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-fecha"]
        constraints = [models.UniqueConstraint(fields=["grupo", "fecha"], name="reunion_unica")]
        verbose_name_plural = "reuniones"

    def __str__(self):
        return f"{self.grupo} · {self.fecha}"


class Asistencia(models.Model):
    reunion = models.ForeignKey(Reunion, on_delete=models.CASCADE, related_name="asistencias")
    persona = models.ForeignKey(Persona, on_delete=models.PROTECT, related_name="asistencias")
    presente = models.BooleanField(default=False)
    registrada_por = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    actualizada_en = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["reunion", "persona"], name="asistencia_unica")
        ]

    def __str__(self):
        return f"{self.persona} · {'presente' if self.presente else 'ausente'}"


class TipoOfrenda(models.Model):
    """Catálogo único de tipos de ofrenda. Cada tipo dice dónde se puede usar: en los grupos, en la
    iglesia o en ambos."""

    nombre = models.CharField(max_length=80, unique=True)
    para_grupo = models.BooleanField("se usa en los grupos", default=False)
    para_iglesia = models.BooleanField("se usa en la iglesia", default=False)
    activo = models.BooleanField(default=True)

    class Meta:
        ordering = ["nombre"]

    def __str__(self):
        return self.nombre


class Ofrenda(models.Model):
    class Tipo(models.TextChoices):
        REGULAR = "regular", "Ofrenda regular"
        ESPECIAL = "especial", "Ofrenda especial"

    class Estado(models.TextChoices):
        PENDIENTE = "pendiente", "Pendiente de aval"
        AVALADA = "avalada", "Avalada"
        DIFERENCIA = "diferencia", "Con diferencia"

    class EstadoGrupo(models.TextChoices):
        """En los grupos hay un paso más: la iglesia recuenta al recibir el sobre. «Recibida»
        conserva el valor «avalada» para sumar junto con las de la iglesia."""

        PENDIENTE = "pendiente", "Falta la segunda firma"
        FIRMADA = "firmada", "Por recibir"
        RECIBIDA = "avalada", "Recibida"
        DIFERENCIA = "diferencia", "Con diferencia"

    reunion = models.ForeignKey(Reunion, on_delete=models.PROTECT, related_name="ofrendas")
    tipo = models.CharField(max_length=20, choices=Tipo.choices, default=Tipo.REGULAR)
    concepto = models.CharField(max_length=150, blank=True)
    monto = models.DecimalField("monto capturado", max_digits=10, decimal_places=2)
    # Lo que contó quien la recibió en la iglesia: es la cifra que queda en finanzas
    monto_recibido = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    estado = models.CharField(
        max_length=20, choices=EstadoGrupo.choices, default=EstadoGrupo.PENDIENTE
    )
    tipo_ofrenda = models.ForeignKey(
        TipoOfrenda, null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    capturada_por = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    creada_en = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-reunion__fecha", "-creada_en"]
        # La unicidad por tipo y concepto es configurable (ofrendas.una_regular_por_reunion)

    def __str__(self):
        return f"{self.reunion} · {self.get_tipo_display()} · {self.monto}"

    @property
    def monto_final(self):
        return self.monto if self.monto_recibido is None else self.monto_recibido


class OfrendaMovimiento(models.Model):
    """Historial de captura, corrección, segunda firma (aval) y recepción. Solo se agregan
    filas."""

    class Tipo(models.TextChoices):
        CAPTURA = "captura", "Captura"
        CORRECCION = "correccion", "Corrección"
        AVAL = "aval", "Aval"
        RECEPCION = "recepcion", "Recepción en la iglesia"

    ofrenda = models.ForeignKey(Ofrenda, on_delete=models.CASCADE, related_name="movimientos")
    tipo = models.CharField(max_length=20, choices=Tipo.choices)
    monto_anterior = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    monto = models.DecimalField(max_digits=10, decimal_places=2)
    diferencia = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    motivo = models.CharField(max_length=300, blank=True)
    usuario = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    creado_en = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["creado_en", "id"]

    def __str__(self):
        return f"{self.ofrenda_id} · {self.get_tipo_display()} · {self.monto}"


class OfrendaIglesia(models.Model):
    """Ofrenda que se recibe en la iglesia (no en un grupo). Pasa por el mismo aval que las de
    grupo."""

    fecha = models.DateField()
    tipo = models.ForeignKey(TipoOfrenda, on_delete=models.PROTECT, related_name="+")
    nota = models.CharField(max_length=150, blank=True)
    monto = models.DecimalField("monto capturado", max_digits=10, decimal_places=2)
    estado = models.CharField(
        max_length=20, choices=Ofrenda.Estado.choices, default=Ofrenda.Estado.PENDIENTE
    )
    capturada_por = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    creada_en = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-fecha", "-creada_en"]

    def __str__(self):
        return f"Iglesia · {self.fecha} · {self.tipo} · {self.monto}"


class OfrendaIglesiaMovimiento(models.Model):
    """Historial de captura, corrección y aval de una ofrenda de la iglesia."""

    ofrenda = models.ForeignKey(
        OfrendaIglesia, on_delete=models.CASCADE, related_name="movimientos"
    )
    tipo = models.CharField(max_length=20, choices=OfrendaMovimiento.Tipo.choices)
    monto_anterior = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    monto = models.DecimalField(max_digits=10, decimal_places=2)
    diferencia = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    motivo = models.CharField(max_length=300, blank=True)
    usuario = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    creado_en = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["creado_en", "id"]

    def __str__(self):
        return f"{self.ofrenda_id} · {self.get_tipo_display()} · {self.monto}"
