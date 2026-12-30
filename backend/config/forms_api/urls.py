from django.urls import path
from .views import upload_pdf, fill_form_view, agent_view

urlpatterns=[
    path("upload/",upload_pdf , name="upload_pdf"),
    path("fill/", fill_form_view, name="fill_form"),
    path("agent/", agent_view, name="agent"),
    # path("match-label/", match_label_view, name="match_label"),
]
