from __future__ import annotations

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.core.config import settings

_STATIC_SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    # Every response here is either a JSON API payload or a user-initiated file
    # download - none of it should ever end up in a search index.
    "X-Robots-Tag": "noindex, nofollow",
}


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Adds baseline security response headers to every API response.

    HSTS is intentionally not set here - it belongs at the TLS-terminating
    reverse proxy in production, where the deployment actually controls
    certificates and subdomain scope.
    """

    async def dispatch(self, request: Request, call_next):
        response: Response = await call_next(request)
        for header, value in _STATIC_SECURITY_HEADERS.items():
            response.headers.setdefault(header, value)
        return response


class BodySizeLimitMiddleware(BaseHTTPMiddleware):
    """Rejects requests whose declared Content-Length exceeds a small cap.

    Every endpoint here accepts either no body or a small JSON payload (a URL,
    an id, a short list of ids), so this is a cheap defense against oversized
    or abusive request bodies reaching the JSON parser at all.
    """

    async def dispatch(self, request: Request, call_next):
        content_length = request.headers.get("content-length")
        if content_length is not None:
            try:
                size = int(content_length)
            except ValueError:
                size = None
            if size is not None and size > settings.max_request_body_bytes:
                return JSONResponse(
                    status_code=413,
                    content={
                        "error": {
                            "code": "request_too_large",
                            "message": "This request is larger than allowed.",
                        }
                    },
                )
        return await call_next(request)
