from django.urls import path

from . import grid, misc, requests

urlpatterns = [
    # Для школ — без входа.
    path("public/request-form/", requests.PublicRequestFormOptionsView.as_view(), name="public-request-form"),
    path("public/requests/", requests.PublicRequestCreateView.as_view(), name="public-request-create"),
    path("public/requests/<int:pk>/", requests.PublicRequestDoneView.as_view(), name="public-request-done"),
    # Рабочее место: администратор и оператор.
    path("planner/overview/", grid.OverviewView.as_view(), name="planner-overview"),
    path("planner/request-form/", requests.RequestFormOptionsView.as_view(), name="planner-request-form"),
    path("planner/requests/", requests.RequestListView.as_view(), name="planner-requests"),
    path("planner/requests/<int:pk>/", requests.RequestDetailView.as_view(), name="planner-request"),
    path("planner/requests/<int:pk>/accept/", requests.RequestAcceptView.as_view(), name="planner-request-accept"),
    path("planner/requests/<int:pk>/reject/", requests.RequestRejectView.as_view(), name="planner-request-reject"),
    path("planner/requests/<int:pk>/distribute/", requests.RequestDistributeView.as_view(), name="planner-request-distribute"),
    path("planner/requests/<int:pk>/lessons/", requests.RequestAddLessonView.as_view(), name="planner-request-add-lesson"),
    path("planner/distribute/", requests.DistributeAllView.as_view(), name="planner-distribute"),
    path("planner/lessons/<int:pk>/", requests.LessonView.as_view(), name="planner-lesson"),
    path("planner/lessons/<int:pk>/unplace/", requests.LessonUnplaceView.as_view(), name="planner-lesson-unplace"),
    path("planner/lessons/<int:pk>/toggle-repeat/", requests.LessonToggleRepeatView.as_view(), name="planner-lesson-repeat"),
    path("planner/lessons/<int:pk>/place/", grid.LessonPlaceView.as_view(), name="planner-lesson-place"),
    path("planner/lessons/<int:pk>/teacher/", grid.LessonTeacherView.as_view(), name="planner-lesson-teacher"),
    path("planner/grid/", grid.GridView.as_view(), name="planner-grid"),
    path("planner/windows/", grid.WindowView.as_view(), name="planner-window"),
    path("planner/settings/", misc.ScheduleSettingsView.as_view(), name="planner-settings"),
    path("planner/reports/<str:kind>/", misc.ReportView.as_view(), name="planner-report"),
    path("planner/reports/<str:kind>/xlsx/", misc.ReportXlsxView.as_view(), name="planner-report-xlsx"),
    path("planner/catalog/", misc.CatalogIndexView.as_view(), name="planner-catalog"),
    path("planner/catalog/<str:kind>/", misc.CatalogListView.as_view(), name="planner-catalog-list"),
    path("planner/catalog/<str:kind>/new/", misc.CatalogNewView.as_view(), name="planner-catalog-new"),
    path("planner/catalog/<str:kind>/<int:pk>/", misc.CatalogItemView.as_view(), name="planner-catalog-item"),
    path("planner/certs/template.<str:fmt>", misc.CertsTemplateView.as_view(), name="planner-certs-template"),
]
