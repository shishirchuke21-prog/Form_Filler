from django.shortcuts import render
import json
from django.http import JsonResponse
from django.http import HttpResponseRedirect
from django.views.decorators.http import require_POST
from docling.document_converter import DocumentConverter
from django.views.decorators.csrf import csrf_exempt
from .extractor import extract_uploaded_file
from .api_calling import build_profile, fill_form, Profile
from .web_agent import fill_website
# from .pdf_filler import 
@csrf_exempt
def upload_pdf(request):
    if request.method != "POST":
        return JsonResponse({"error": "Use POST"}, status=405)

    source_file = request.FILES.getlist("source")

    if not source_file:
        return JsonResponse({"error": "Please upload a source file"}, status=400)

    text_file = {}
    for f in source_file:
                text_file[f.name]= extract_uploaded_file(f)

    profile = build_profile(text_file) 
    # passing extracted info openai api

       
       

     

    return JsonResponse({
       "file_count":len(source_file),
       "profile": profile.model_dump(),
    })

@csrf_exempt
def fill_form_view(request):
      if request.method != "POST":
              return JsonResponse({"error": "Use POST"}, status=405)
      
      source_file = request.FILES.getlist("source")
      form_files = request.Files.getlist("form")
      
      if not source_file:
              return JsonResponse({"error": "Please upload a source file"}, status=400)
      if not form_files:
              return JsonResponse({"error": "Please upload atleast form file"}, status=400)
      
      text_file = {}
      for f in source_file:
                      text_file[f.name]= extract_uploaded_file(f)
      
      profile = build_profile(text_file) 

      filled_form={}
      for form in form_files:
              form_text = extract_uploaded_file(form)
              filled = fill_form(profile,form_text)
              filled_form[form.name] = filled.model_dump()

      return JsonResponse({
              "profile":profile.model_dump(),
              "filled_form": filled_form,
              
      })

@csrf_exempt


@csrf_exempt
def agent_view(request):
    if request.method != "POST":
        return JsonResponse({"error": "Use POST"}, status=405)
    # Browsers stop other websites from sending us JSON, so this check
    # keeps strangers' pages from starting the agent.
    if request.content_type != "application/json":
        return JsonResponse({"error": "Send JSON"}, status=415)

    try:
        data = json.loads(request.body)
        url = data["url"]
        profile = Profile.model_validate(data["profile"])
    except (ValueError, KeyError, TypeError):
        return JsonResponse({"error": "Please send a url and a profile"}, status=400)

    if not str(url).startswith(("http://", "https://")):
        return JsonResponse({"error": "The link must start with http:// or https://"}, status=400)

    try:
        result = fill_website(url, profile)
    except Exception as error:
        print("Agent error:", error)
        return JsonResponse({"error": "The agent could not finish. See the Django terminal."}, status=500)

    return JsonResponse(result)
