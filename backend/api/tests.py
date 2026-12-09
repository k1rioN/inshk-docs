from django.contrib.auth.models import Group, User
from django.test import TestCase
from django.test.client import Client

from .roles import OPERATOR, ROLE_TITLES


class AuthApiTests(TestCase):
    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)
        self.user = User.objects.create_user("op", password="s3cret-pass-42", first_name="Анна", last_name="Петрова")
        self.user.groups.add(Group.objects.get(name=ROLE_TITLES[OPERATOR]))

    def _csrf(self):
        self.client.get("/api/v1/auth/csrf/")
        return self.client.cookies["csrftoken"].value

    def test_health_is_public(self):
        self.assertEqual(self.client.get("/api/v1/health/").json(), {"status": "ok"})

    def test_me_requires_auth(self):
        self.assertEqual(self.client.get("/api/v1/auth/me/").status_code, 403)

    def test_login_requires_csrf(self):
        r = self.client.post("/api/v1/auth/login/", {"username": "op", "password": "s3cret-pass-42"}, content_type="application/json")
        self.assertEqual(r.status_code, 403)

    def test_login_me_logout(self):
        token = self._csrf()
        r = self.client.post(
            "/api/v1/auth/login/",
            {"username": "op", "password": "s3cret-pass-42"},
            content_type="application/json",
            HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["roles"], [OPERATOR])
        self.assertEqual(r.json()["full_name"], "Анна Петрова")

        me = self.client.get("/api/v1/auth/me/")
        self.assertEqual(me.json()["username"], "op")

        # После login Django ротирует CSRF-токен — берём новый из cookie.
        token = self.client.cookies["csrftoken"].value
        self.assertEqual(self.client.post("/api/v1/auth/logout/", HTTP_X_CSRFTOKEN=token).status_code, 204)
        self.assertEqual(self.client.get("/api/v1/auth/me/").status_code, 403)

    def test_wrong_password(self):
        token = self._csrf()
        r = self.client.post(
            "/api/v1/auth/login/",
            {"username": "op", "password": "nope"},
            content_type="application/json",
            HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(r.status_code, 400)
        self.assertIn("detail", r.json())

    def test_schema_is_generated(self):
        r = self.client.get("/api/v1/schema/")
        self.assertEqual(r.status_code, 200)
        self.assertIn(b"/api/v1/auth/me/", r.content)
