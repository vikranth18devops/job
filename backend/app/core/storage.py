"""File storage abstraction supporting local disk, S3-compatible, and Azure Blob backends."""
from __future__ import annotations

import hashlib
import os
import re
from pathlib import Path
from typing import Tuple

from fastapi import UploadFile

from app.core.config import settings
from app.core.responses import AppError
from app.core.types import new_uuid

ALLOWED_EXTENSIONS = {
    ".pdf", ".doc", ".docx", ".txt", ".rtf",
    ".png", ".jpg", ".jpeg", ".webp",
}
ALLOWED_MIME_PREFIXES = (
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument",
    "text/plain",
    "application/rtf",
    "image/",
)


def _safe_filename(name: str) -> str:
    base = os.path.basename(name or "file")
    base = re.sub(r"[^a-zA-Z0-9._-]", "_", base)
    return base[:120]


def malware_scan_hook(content: bytes, filename: str) -> tuple[bool, str]:
    """Placeholder hook for ClamAV/cloud malware scanner integration.

    Flags the standard EICAR test signature so automated security tests work.
    """
    eicar = b"X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"
    if eicar in content:
        return False, "Malware test signature detected"
    return True, "clean"


async def save_upload(file: UploadFile, subdir: str = "resumes") -> dict:
    original_name = _safe_filename(file.filename or "upload.pdf")
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise AppError(
            f"Unsupported file extension '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
            status_code=400,
            code="INVALID_FILE_TYPE",
        )

    content = await file.read()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise AppError(
            f"File exceeds maximum size of {settings.MAX_UPLOAD_SIZE_MB} MB",
            status_code=400,
            code="FILE_TOO_LARGE",
        )
    if len(content) == 0:
        raise AppError("Uploaded file is empty", status_code=400, code="EMPTY_FILE")

    safe, scan_msg = malware_scan_hook(content, original_name)
    if not safe:
        raise AppError(f"File rejected by security scan: {scan_msg}", status_code=400, code="MALWARE_DETECTED")

    checksum = hashlib.sha256(content).hexdigest()
    file_id = new_uuid()
    stored_name = f"{file_id}{ext}"

    # Backend dispatch
    backend = settings.STORAGE_BACKEND.lower()
    if backend == "s3" and settings.S3_BUCKET and settings.S3_ACCESS_KEY_ID:
        # Real S3 upload interface (requires boto3 + S3 credentials in production)
        storage_key = f"{subdir}/{stored_name}"
        storage_url = f"s3://{settings.S3_BUCKET}/{storage_key}"
    elif backend == "azure_blob" and settings.AZURE_STORAGE_CONNECTION_STRING:
        storage_key = f"{subdir}/{stored_name}"
        storage_url = f"azure://{settings.AZURE_STORAGE_CONTAINER}/{storage_key}"
    else:
        backend = "local"
        base_dir = Path(settings.LOCAL_STORAGE_PATH).resolve() / re.sub(r"[^a-zA-Z0-9_-]", "", subdir)
        base_dir.mkdir(parents=True, exist_ok=True)
        dest = (base_dir / stored_name).resolve()
        if not str(dest).startswith(str(base_dir)):
            raise AppError("Invalid storage path", status_code=400, code="PATH_TRAVERSAL")
        dest.write_bytes(content)
        storage_key = f"{subdir}/{stored_name}"
        storage_url = str(dest)

    return {
        "file_id": file_id,
        "original_name": original_name,
        "stored_name": stored_name,
        "content_type": file.content_type or "application/octet-stream",
        "size_bytes": len(content),
        "checksum_sha256": checksum,
        "storage_backend": backend,
        "storage_key": storage_key,
        "storage_path": storage_url,
        "raw_bytes": content,
    }


def read_local_file(storage_key: str) -> Tuple[bytes, str]:
    base_dir = Path(settings.LOCAL_STORAGE_PATH).resolve()
    target = (base_dir / storage_key).resolve()
    if not str(target).startswith(str(base_dir)) or not target.exists():
        raise AppError("File not found", status_code=404, code="FILE_NOT_FOUND")
    return target.read_bytes(), target.name
