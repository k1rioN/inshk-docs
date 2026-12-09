from django.contrib import admin

from .models import Entry


@admin.register(Entry)
class EntryAdmin(admin.ModelAdmin):
    list_display = ("created_at", "username", "action", "summary", "pdn")
    list_filter = ("pdn", "action")
    search_fields = ("username", "summary", "object_id")

    # Журнал не правится руками — только читается.
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
