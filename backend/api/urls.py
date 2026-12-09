from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView

from . import admin_views, views

app_name = "api"

urlpatterns = [
    path("health/", views.HealthView.as_view(), name="health"),
    path("auth/csrf/", views.CsrfView.as_view(), name="csrf"),
    path("auth/login/", views.LoginView.as_view(), name="login"),
    path("auth/logout/", views.LogoutView.as_view(), name="logout"),
    path("auth/me/", views.MeView.as_view(), name="me"),
    path("schema/", SpectacularAPIView.as_view(), name="schema"),
    path("users/", admin_views.UserListView.as_view(), name="users"),
    path("users/<int:pk>/", admin_views.UserDetailView.as_view(), name="user"),
    path("audit/", admin_views.AuditListView.as_view(), name="audit"),
    path("", include("api.registry.urls")),
    path("", include("api.planner.urls")),
]
