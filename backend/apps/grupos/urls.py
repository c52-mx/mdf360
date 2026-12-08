from django.urls import path

from . import views, views_ofrendas, views_ofrendas_iglesia

urlpatterns = [
    path("", views.GruposView.as_view(), name="grupos"),
    path("dashboard/", views.DashboardView.as_view(), name="dashboard"),
    path("<int:pk>/", views.GrupoView.as_view(), name="grupo"),
    path("mis-enlaces/", views.MisEnlacesView.as_view(), name="mis-enlaces"),
    path("enlace/<str:token>/", views.EnlacePublicoView.as_view(), name="enlace-publico"),
    path(
        "enlace/<str:token>/solicitar/",
        views.SolicitarIngresoView.as_view(),
        name="enlace-solicitar",
    ),
    path("solicitudes/<str:codigo>/", views.SalaDeEsperaView.as_view(), name="sala-de-espera"),
    path(
        "solicitudes/<int:sid>/aprobar/",
        views.AprobarSolicitudView.as_view(),
        name="solicitud-aprobar",
    ),
    path(
        "solicitudes/<int:sid>/rechazar/",
        views.RechazarSolicitudView.as_view(),
        name="solicitud-rechazar",
    ),
    path("<int:pk>/enlace/", views.EnlaceGrupoView.as_view(), name="grupo-enlace"),
    path("<int:pk>/solicitudes/", views.SolicitudesGrupoView.as_view(), name="grupo-solicitudes"),
    path("<int:pk>/suspender/", views.GrupoSuspenderView.as_view(), name="grupo-suspender"),
    path("<int:pk>/reactivar/", views.GrupoReactivarView.as_view(), name="grupo-reactivar"),
    path("<int:pk>/integrantes/", views.IntegrantesView.as_view(), name="grupo-integrantes"),
    path(
        "<int:pk>/integrantes/<int:miembro_id>/",
        views.IntegranteView.as_view(),
        name="grupo-integrante",
    ),
    path(
        "<int:pk>/integrantes/<int:miembro_id>/restaurar/",
        views.IntegranteRestaurarView.as_view(),
        name="grupo-integrante-restaurar",
    ),
    path("<int:pk>/reuniones/", views.ReunionesView.as_view(), name="grupo-reuniones"),
    path("reuniones/<int:rid>/", views.ReunionView.as_view(), name="reunion"),
    path(
        "reuniones/<int:rid>/ofrendas/",
        views_ofrendas.OfrendasReunionView.as_view(),
        name="reunion-ofrendas",
    ),
    path("ofrendas/hoy/", views_ofrendas.CapturasDeHoyView.as_view(), name="ofrendas-hoy"),
    path(
        "ofrendas/pendientes/",
        views_ofrendas.OfrendasPendientesView.as_view(),
        name="ofrendas-pendientes",
    ),
    path(
        "ofrendas/resumen/",
        views_ofrendas_iglesia.ResumenOfrendasView.as_view(),
        name="ofrendas-resumen",
    ),
    path("ofrendas/tipos/", views_ofrendas_iglesia.TiposView.as_view(), name="ofrendas-tipos"),
    path(
        "ofrendas/tipos/<int:tid>/", views_ofrendas_iglesia.TipoView.as_view(), name="ofrendas-tipo"
    ),
    path(
        "ofrendas/iglesia/",
        views_ofrendas_iglesia.OfrendasIglesiaView.as_view(),
        name="ofrendas-iglesia",
    ),
    path(
        "ofrendas/iglesia/<int:oid>/",
        views_ofrendas_iglesia.OfrendaIglesiaView.as_view(),
        name="ofrenda-iglesia",
    ),
    path(
        "ofrendas/iglesia/<int:oid>/aval/",
        views_ofrendas_iglesia.AvalIglesiaView.as_view(),
        name="ofrenda-iglesia-aval",
    ),
    path("ofrendas/<int:oid>/", views_ofrendas.OfrendaView.as_view(), name="ofrenda"),
    path("ofrendas/<int:oid>/aval/", views_ofrendas.AvalView.as_view(), name="ofrenda-aval"),
    path(
        "ofrendas/<int:oid>/recepcion/",
        views_ofrendas.RecepcionView.as_view(),
        name="ofrenda-recepcion",
    ),
    path("estudios/", views.EstudiosView.as_view(), name="estudios"),
    path(
        "estudios/<int:pk>/archivo/<str:tipo>/",
        views.EstudioArchivoView.as_view(),
        name="estudio-archivo",
    ),
]
