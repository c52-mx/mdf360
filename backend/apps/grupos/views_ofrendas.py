from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import Http404
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core import audit

from . import ofrendas as of
from . import ofrendas_iglesia as ig
from .models import Ofrenda, OfrendaIglesia, OfrendaMovimiento, Reunion


def _error(code, detail, http_status=status.HTTP_400_BAD_REQUEST):
    return Response({"code": code, "detail": detail}, status=http_status)


def _denegado():
    return _error("forbidden", "No tienes permiso para esta acción.", status.HTTP_403_FORBIDDEN)


class CapturaSerializer(serializers.Serializer):
    tipo = serializers.ChoiceField(choices=Ofrenda.Tipo.choices, default="regular")
    # Cualquier tipo activo del catálogo marcado para grupos; si falta, vale «tipo»
    tipo_ofrenda = serializers.IntegerField(required=False, allow_null=True, default=None)
    concepto = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    monto = serializers.DecimalField(max_digits=10, decimal_places=2)


class OfrendasReunionView(APIView):
    permission_classes = [IsAuthenticated]

    def _reunion(self, rid):
        return get_object_or_404(Reunion.objects.select_related("grupo"), pk=rid)

    def get(self, request, rid):
        reunion = self._reunion(rid)
        if not of.puede_ver_ofrendas(request.user, reunion):
            raise Http404
        lista = Ofrenda.objects.filter(reunion=reunion).select_related("reunion__grupo")
        audit.log("ofrenda.consultada", actor=request.user, target=reunion, request=request)
        return Response(
            {
                "ofrendas": [of.ofrenda_dict(o) for o in lista],
                "puede_capturar": of.puede_capturar_ofrenda(request.user, reunion),
                "puede_avalar": of.puede_avalar(request.user, reunion.grupo),
            }
        )

    def post(self, request, rid):
        reunion = self._reunion(rid)
        if not of.puede_ver_ofrendas(request.user, reunion):
            raise Http404
        if not of.puede_capturar_ofrenda(request.user, reunion):
            return _denegado()
        data = CapturaSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        try:
            ofrenda = of.capturar(
                reunion, actor=request.user, request=request, **data.validated_data
            )
        except DjangoValidationError as exc:
            return _error("invalid", " ".join(exc.messages))
        return Response(of.ofrenda_dict(ofrenda), status=status.HTTP_201_CREATED)


class CapturasDeHoyView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not of.tiene_acceso(request.user):
            return _denegado()
        return Response(of.capturas_de_hoy(request.user))


class CorreccionSerializer(serializers.Serializer):
    monto = serializers.DecimalField(max_digits=10, decimal_places=2)
    motivo = serializers.CharField(max_length=300)


class OfrendaView(APIView):
    permission_classes = [IsAuthenticated]

    def _ofrenda(self, request, oid):
        ofrenda = get_object_or_404(Ofrenda.objects.select_related("reunion__grupo"), pk=oid)
        if not of.puede_ver_ofrendas(request.user, ofrenda.reunion):
            raise Http404
        return ofrenda

    def get(self, request, oid):
        return Response(of.ofrenda_dict(self._ofrenda(request, oid)))

    def patch(self, request, oid):
        ofrenda = self._ofrenda(request, oid)
        if not of.puede_corregir(request.user, ofrenda):
            return _denegado()
        data = CorreccionSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        try:
            of.corregir(ofrenda, actor=request.user, request=request, **data.validated_data)
        except DjangoValidationError as exc:
            return _error("invalid", " ".join(exc.messages))
        return Response(of.ofrenda_dict(ofrenda))


class AvalSerializer(serializers.Serializer):
    monto_contado = serializers.DecimalField(max_digits=10, decimal_places=2)
    credential = serializers.CharField(max_length=128, trim_whitespace=False)


def _pin_incorrecto(request, ofrenda, credencial):
    """Verifica el PIN con bloqueo por intentos; devuelve la respuesta de error o None."""
    user = request.user
    if user.is_locked():
        return _error(
            "locked",
            "Demasiados intentos. Espera unos minutos.",
            status.HTTP_429_TOO_MANY_REQUESTS,
        )
    if not user.check_password(credencial):
        user.register_failure()
        audit.log("ofrenda.aval_pin_incorrecto", actor=user, target=ofrenda, request=request)
        return _error("invalid_pin", "El PIN no es correcto.")
    user.clear_failures()
    return None


class AvalView(APIView):
    """Segunda firma del grupo: la cifra que contó otra persona, confirmada con su PIN."""

    permission_classes = [IsAuthenticated]

    def post(self, request, oid):
        ofrenda = get_object_or_404(Ofrenda.objects.select_related("reunion__grupo"), pk=oid)
        grupo = ofrenda.reunion.grupo
        if not of.puede_avalar(request.user, grupo, ofrenda.capturada_por_id):
            raise Http404
        data = AvalSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        if error := _pin_incorrecto(request, ofrenda, data.validated_data["credential"]):
            return error
        try:
            of.avalar(
                ofrenda,
                monto_contado=data.validated_data["monto_contado"],
                actor=request.user,
                request=request,
            )
        except of.ElPropioCapturista:
            return _error(
                "own_capture",
                "No puedes firmar una ofrenda que tú capturaste.",
                status.HTTP_403_FORBIDDEN,
            )
        except of.NoCoincide:
            audit.log(
                "ofrenda.firma_no_coincide", actor=request.user, target=ofrenda, request=request,
                capturado=str(ofrenda.monto),
                contado=str(data.validated_data["monto_contado"]),
            )  # fmt: skip
            return _error(
                "mismatch",
                "Tu conteo no coincide con la cifra capturada. Cuenten de nuevo y, si hace falta, "
                "que se corrija la captura antes de firmar.",
            )
        except DjangoValidationError as exc:
            return _error("invalid", " ".join(exc.messages))
        return Response(of.ofrenda_dict(ofrenda))


class RecepcionSerializer(AvalSerializer):
    observacion = serializers.CharField(
        max_length=200, required=False, allow_blank=True, default=""
    )


class RecepcionView(APIView):
    """Quien recibe el sobre en la iglesia vuelve a contar; su cifra queda en finanzas."""

    permission_classes = [IsAuthenticated]

    def post(self, request, oid):
        ofrenda = get_object_or_404(Ofrenda.objects.select_related("reunion__grupo"), pk=oid)
        if not of.puede_recibir(request.user):
            raise Http404
        data = RecepcionSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        if error := _pin_incorrecto(request, ofrenda, data.validated_data["credential"]):
            return error
        try:
            of.recibir(
                ofrenda,
                monto_contado=data.validated_data["monto_contado"],
                observacion=data.validated_data["observacion"],
                actor=request.user,
                request=request,
            )
        except of.YaParticipo:
            return _error(
                "own_capture",
                "No puedes recibir una ofrenda que tú capturaste o firmaste.",
                status.HTTP_403_FORBIDDEN,
            )
        except DjangoValidationError as exc:
            return _error("invalid", " ".join(exc.messages))
        return Response(of.ofrenda_dict(ofrenda))


class OfrendasPendientesView(APIView):
    """Lo que a la persona le toca hacer, con la acción de cada fila:

    - «firmar»: ofrendas de sus grupos a las que les falta la segunda firma.
    - «recibir»: ofrendas ya firmadas (y diferencias recientes, por si hay que volver a contar).
    - «avalar»: ofrendas de la iglesia.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not of.tiene_acceso(request.user):
            return _denegado()
        base = Ofrenda.objects.select_related("reunion__grupo", "tipo_ofrenda")
        datos = []
        if of.puede_recibir(request.user):
            firmadas_por_mi = OfrendaMovimiento.objects.filter(
                usuario=request.user, tipo__in=["aval", "correccion"]
            ).values("ofrenda_id")
            ajenas = base.exclude(capturada_por=request.user).exclude(pk__in=firmadas_por_mi)
            por_recibir = list(ajenas.filter(estado=of.Estado.FIRMADA))
            por_recibir += list(of.diferencias_recientes(ajenas))
            datos += [
                {**of.ofrenda_dict(o, detalle=False), "accion": "recibir"} for o in por_recibir
            ]
        por_firmar = [
            o
            for o in base.filter(estado=of.Estado.PENDIENTE).exclude(capturada_por=request.user)
            if of.puede_avalar(request.user, o.reunion.grupo, o.capturada_por_id)
        ]
        datos += [{**of.ofrenda_dict(o, detalle=False), "accion": "firmar"} for o in por_firmar]
        if ig.puede_avalar(request.user):
            de_iglesia = OfrendaIglesia.objects.filter(
                estado__in=[Ofrenda.Estado.PENDIENTE, Ofrenda.Estado.DIFERENCIA]
            ).exclude(capturada_por=request.user)
            datos += [
                {**ig.ofrenda_iglesia_dict(o, detalle=False), "accion": "avalar"}
                for o in de_iglesia.select_related("tipo")
            ]
        return Response(datos)
