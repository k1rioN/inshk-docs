from django.urls import path

from . import views

urlpatterns = [
    path("registry/participants/", views.ParticipantListView.as_view(), name="participants"),
    path("registry/participants/<int:pk>/", views.ParticipantDetailView.as_view(), name="participant"),
    path("registry/imports/", views.ImportListView.as_view(), name="imports"),
    path("registry/imports/<int:pk>/", views.ImportDetailView.as_view(), name="import"),
    path("registry/imports/<int:pk>/apply/", views.ImportApplyView.as_view(), name="import-apply"),
    path("registry/imports/<int:pk>/cancel/", views.ImportCancelView.as_view(), name="import-cancel"),
    path("registry/identifiers/issue/", views.IssueView.as_view(), name="ids-issue"),
    path("registry/identifiers/lookup/", views.LookupView.as_view(), name="ids-lookup"),
    path("registry/results/", views.ResultsView.as_view(), name="results"),
    path("registry/results/xlsx/", views.ResultsXlsxView.as_view(), name="results-xlsx"),
    path("registry/events/", views.EventListView.as_view(), name="registry-events"),
    path("registry/events/<int:pk>/certs/", views.CertsSourceView.as_view(), name="certs-source"),
    path("registry/documents/", views.DocumentListView.as_view(), name="documents"),
]
